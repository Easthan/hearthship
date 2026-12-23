// The TV picture (rules v2), drawn from the game state every frame. Owns the scene, the camera and
// all the views; turns each tick's events into effects (sparks, pops, flashes, camera beats).
//
// Two frames, like the rules: the ship sits still at the scene's middle (SHIP FRAME, everything
// inside it uses P(x, y)), and a `world` group slides under it by the ship's position, so places,
// raiders, flotsam, the Moth and the Devourer's front use P(x, y) in the WORLD FRAME. The camera
// follows the ship with a little lead toward where it's going; the ship never turns.
import * as THREE from "three";
import { SHIP_CENTER, tileCenter } from "../sim/grid.ts";
import { glow } from "../../three/kit";
import type { Crew, GameEvent, GameState } from "../sim/types.ts";
import { P, POWER_HEX, X, Z, clamp, damp, smooth } from "./common";
import { BoxesView } from "./boxes";
import { CargoView } from "./cargo";
import { LandmarksView } from "./landmarks";
import { Culprits, PassingShadow, Wind } from "./swarm";
import { floorTip, happeningNow } from "../sim/happenings.ts";
import { BreakUp, NO_BREAK } from "./breakup";
import { CrewView } from "./crew";
import { DamageView } from "./damage";
import { FerryView } from "./ferry";
import { FrontView } from "./front";
import { Fx } from "./fx";
import { Hud } from "./hud";
import type { Found } from "./hud";
import { MothView } from "./moth";
import { OutsideView, Raider } from "./outside";
import { PlacesView } from "./places";
import { HazardsView } from "./hazards";
import { JourneyView, SINK, WORLD_SINK } from "./journey";
import { PowerView } from "./power";
import { SHIP_BOX, SPOTS, ShipView } from "./ship";
import { SpaceView } from "./space";
import { ThingsView } from "./things";


export interface ViewOpts {
  robot: (c: Crew) => boolean;
  minded: (c: Crew) => boolean;
  joinUrl: () => string;
  online: () => boolean;
 
  again: () => number;
  /** The end: how far along to the next thing to find (saved.ts), and what this run found. */
  found: () => Found;
  /** The ship is on show before a run (hangar.ts): make room for the words round it. */
  showing: () => "pick" | "found" | null;
  shake: boolean;
  /** Helper trails on the floor (default on). */
  helpers?: boolean;
}

/** Little glowing bits that fly from a point outside into the ship (a catch, a haul). */
interface Flyer { s: THREE.Sprite; from: THREE.Vector3; to: () => THREE.Vector3; t: number; dur: number; arc: number }

export class GameView {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 16 / 9, 2, 900);
  /** Effects in the ship frame (inside), and out in the world. */
  fx = new Fx();
  fxWorld = new Fx();
  /** Slides under the ship by its position: everything in the WORLD FRAME lives here. */
  world = new THREE.Group();
  ship = new ShipView();
  things = new ThingsView(this.fx);
  boxes = new BoxesView(this.fx);
  crew = new CrewView();
  power = new PowerView(this.fx);
  outside = new OutsideView();
  places = new PlacesView(this.fxWorld);
  front = new FrontView();
  moth = new MothView(this.fxWorld);
  damage = new DamageView(this.fx);
  ferry = new FerryView();
  hazards = new HazardsView();
  cargo = new CargoView();
  landmarks = new LandmarksView(this.fxWorld);
  journey: JourneyView;
  space: SpaceView;
  hud: Hud;
  breakup: BreakUp;
  private shadow = new PassingShadow();
  private culprits = new Culprits((i) => new Raider(i));
  private wind = new Wind();
  /** The camera leans with the floor when the gravity goes. */
  private roll = 0;
  /** The Devourer's edge for the ink pass (0 = none), and the side it comes from (screen uv). */
  devour = 0.15;
  devourDir = new THREE.Vector2(-1, 0);
  private hemi: THREE.HemisphereLight;
  private key: THREE.DirectionalLight;
  private camTarget = new THREE.Vector3(0, 0, 0.6);
  private camDist = 32;
  /** Where the camera looks, in ship-frame px relative to the ship's middle (the lead). */
  private lead = new THREE.Vector2();
  private push = { focus: new THREE.Vector3(), k: 0, until: 0, amount: 0 };
  /** Clarity: the camera leans in while something aboard needs a hand (a fire, breach or short, a
   *  hungry passenger, the Core wanting its surge) or a threat closes in, and eases back out for
   *  open flight. `k` 0..1 (smoothed), `focus` (scene) is what it leans toward, `hold` keeps it in
   *  a moment after the trouble ends so it doesn't pump in and out. */
  private attn = { k: 0, aboard: 0, threat: 0, trouble: 0, calm: 99, on: false, focus: new THREE.Vector3(), want: new THREE.Vector3() };
  /** The boss fight's framing: where the camera leans toward the Moth (smoothed, ship px offset). */
  private mothLean = new THREE.Vector2();
  /** Seconds flying in this system (the camera's speed limit only applies once settled). */
  private flyT = 0;
  private shakeAmt = 0;
  private swell = 0;
  private time = 0;
  private flash = 0;
  private lastPartShake = 0;
  private dmgAt = new Map<number, { x: number; y: number }>();
  private flyers: Flyer[] = [];
  private flyerPool: THREE.Sprite[] = [];
  private goal = -1;
  private lastPos = { x: 0, y: 0 };
  /** 0..1: someone's carrying a gun in a break (the camera gives its reach some room). */
  private gunCarry = 0;

  constructor(stage: HTMLElement, private o: ViewOpts) {
    const s = this.scene;
    this.space = new SpaceView(s);
    this.journey = new JourneyView(s);
    this.hemi = new THREE.HemisphereLight(0x5a5478, 0x0c0b14, 0.4);
    s.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight(0xb8c4ff, 0.45);
    key.position.set(-12, 18, -6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 3;
    Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 60 });
    key.shadow.bias = -0.0015;
    s.add(key);
    s.add(this.ship.root);
    // Everything inside rides the ship.
    const inside = [this.things.group, this.boxes.group, this.cargo.group, this.crew.group, this.power.group, this.damage.group, this.ferry.group, this.fx.group];
    this.ship.inner.add(...inside);
    for (const g of [this.boxes.group, this.cargo.group, this.crew.group, this.power.group, this.damage.group, this.ferry.group, this.fx.group]) g.userData[NO_BREAK] = true;
    this.breakup = new BreakUp(this.ship.root, this.ship.inner, this.fx);
    this.world.add(this.journey.group, this.landmarks.group, this.places.group, this.hazards.group, this.outside.group, this.moth.root, this.front.mesh, this.fxWorld.group);
    // A module bolting on: sparks run along the seam, a clunk, a little shake.
    this.ship.onBolt = (pts, color) => {
      pts.forEach((p, i) => {
        this.fx.sparks(P(p.x, p.y, 0.5), i % 2 ? 0xffe2a0 : color, 14, 4);
        this.fx.burst({ x: X(p.x), y: 0.5, z: Z(p.y), n: 4, color: 0xd8d4cc, speed: 1.5, size: 0.5, life: 0.8, grow: 1, drag: 2, solid: true });
      });
      const mid = pts[Math.floor(pts.length / 2)];
      if (mid) this.fx.pop(P(mid.x, mid.y, 0.8), 0xffffff, 2.6);
      this.shake(0.14);
      this.swell = Math.max(this.swell, 0.5);
    };
    s.add(this.world, this.shadow.mesh, this.wind.mesh, this.culprits.group);
    this.moth.root.visible = false;
    this.hud = new Hud(stage);
    this.things.handsOf = (crew) => this.crew.head(crew).add(new THREE.Vector3(0, -0.7, 0));
    this.crew.helpers = o.helpers !== false;
    this.crew.boxModel = (id) => this.boxes.carried.get(id) ?? null;
    this.hazards.fx = this.fxWorld;
    this.placeCamera(0, true);
  }

  setScale(px: number) { this.fx.setScale(px); this.fxWorld.setScale(px); }

  // ------------------------------------------------------------------ helpers

  private camPush(focus: THREE.Vector3, amount: number, secs: number) {
    if (this.push.until > this.time && this.push.amount > amount) return;
    this.push.focus.copy(focus); this.push.amount = amount; this.push.until = this.time + secs;
  }
  private shake(a: number) { if (this.o.shake) this.shakeAmt = Math.min(0.5, this.shakeAmt + a); }
  /** A WORLD FRAME point (px) as a scene point. */
  private w(x: number, y: number, h = 0) { return this.world.localToWorld(P(x, y, h)); }

  /** Bits of something caught fly from outside into the hatch, the pad or the Core. */
  private fly(from: THREE.Vector3, to: () => THREE.Vector3, color: number, n = 1, dur = 0.55) {
    for (let i = 0; i < n; i++) {
      let sp = this.flyerPool.pop();
      if (!sp) { sp = glow(color, 0.9, 1); this.scene.add(sp); }
      (sp.material as THREE.SpriteMaterial).color.setHex(color);
      sp.visible = true;
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.6, (Math.random() - 0.5) * 1.2);
      this.flyers.push({ s: sp, from: from.clone().add(jitter), to, t: -i * 0.05, dur: dur + Math.random() * 0.2, arc: 1 + Math.random() * 1.5 });
    }
  }
  private hatchTo(by: number) {
    return () => {
      const h = this.lastState?.things.find((t) => t.kind === "hatch" && (by < 0 ? t.arm !== null : t.user === by)) ?? this.lastState?.things.find((t) => t.kind === "hatch");
      return h ? P(h.x, h.y, 0.9) : P(SPOTS.core.x, SPOTS.core.y, 1);
    };
  }
  private lastState: GameState | null = null;

  // ------------------------------------------------------------------ events -> effects

  onEvents(s: GameState, events: GameEvent[]) {
    const fx = this.fx, fw = this.fxWorld;
    this.lastState = s;
    for (const e of events) {
      switch (e.type) {
        case "bead": fx.pop(P(e.x, e.y, 0.9), POWER_HEX[e.kind], 0.6); break;
        case "partFired": {
          const st = s.surge?.steps.find((x) => x.slot === e.slot);
          const act = st?.active ?? true;
          this.things.firePart(e.slot, act);
          const pw = this.things.partWorld(e.slot) ?? P(SPOTS.core.x, SPOTS.core.y, 0.6);
          if (act) {
            fx.pop(pw, 0xffffff, 2.4);
            fx.sparks(pw.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xb8fbff, 26, 5);
            for (let i = 0; i < 8; i++) fx.burst({ x: pw.x, y: pw.y + i * 0.2, z: pw.z, n: 1, color: 0xb8fbff, speed: 0, size: 0.5, life: 0.35, grow: -1 });
            if (this.time - this.lastPartShake > 0.15) { this.shake(0.06); this.lastPartShake = this.time; }
          } else fx.pop(pw, 0x86b8c0, 0.9);
          break;
        }
        case "surgeLanded": {
          this.ship.flare = 1;
          const d = this.ship.driveWorld();
          fx.pop(d, 0xffffff, 3.2);
          fx.sparks(d.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xb8fbff, 30, 6);
          this.hud.leap(e.total / Math.max(1, s.jump.target));
          if (e.lance && s.moth) {
            const eyes = this.moth.eyesWorld();
            this.power.fireLance(d.clone().add(new THREE.Vector3(0, 0.6, 0)), eyes, e.eyes);
            fw.explosion(this.world.worldToLocal(eyes.clone()), e.eyes ? 1.8 : 1.0);
            fw.sparks(this.world.worldToLocal(eyes.clone()), e.eyes ? 0xffd070 : 0xb8fbff, 30, 7);
            this.moth.hit();
            this.shake(e.eyes ? 0.22 : 0.1);
            if (e.eyes) this.camPush(eyes, 0.8, 1.2);
          }
          break;
        }
        case "bigSurge": {
          // A cheer: the camera punches in on the power line and the light swells.
          if (!s.moth) this.camPush(P(SPOTS.core.x, (SPOTS.core.y + SPOTS.drive.y) / 2), 1, 1.4);
          this.swell = 1;
          this.shake(0.12);
          for (let i = 0; i < 4; i++) fx.sparks(P(SPOTS.core.x, SPOTS.core.y - (i * (SPOTS.core.y - SPOTS.drive.y)) / 4, 1.2), 0xb8fbff, 14, 5);
          break;
        }
        case "gaugeFull": {
          const l = P(SPOTS.lever.x, SPOTS.lever.y, 1.2);
          fx.pop(l, 0xff9a6a, 2.2); fx.sparks(l, 0xffd27a, 24, 5);
          break;
        }
        case "shot": fw.burst({ x: P(e.x, e.y).x, y: 1.0, z: P(e.x, e.y).z, n: 1, color: 0xfff0c0, speed: 0, size: 1.2, life: 0.08 }); break;
        case "enemyShot": fw.burst({ x: P(e.x, e.y).x, y: 0.6, z: P(e.x, e.y).z, n: 1, color: 0xff6a3a, speed: 0, size: 1.4, life: 0.15 }); break;
        case "hit": {
          if (e.source === "moth") break; // (her blows land in their own way: see "mothAttack")
          const p = P(e.x, e.y, 0.8);
          fx.explosion(p, e.source === "bite" ? 1.8 : 0.7);
          this.shake(0.08 + Math.min(0.25, e.damage * 0.03));
          break;
        }
        case "shieldBlock": fx.pop(P(e.x, e.y, 1), 0x7cc8ff, 2); break;
        case "enemyHit": {
          if (e.id === -1) this.moth.hit();
          const rock = s.system?.places.find((p) => p.id === e.id && p.kind === "rock" && Math.hypot(p.x - e.x, p.y - e.y) < p.r + 80);
          if (rock) { this.places.hit(rock.id); fw.burst({ x: P(e.x, e.y).x, y: 0.6, z: P(e.x, e.y).z, n: 10, color: 0x8a7464, speed: 3, size: 0.3, life: 0.8, drag: 1.5, solid: true }); }
          fw.sparks(P(e.x, e.y, 0.6), 0xffd27a, 10, 4);
          break;
        }
        case "kill":
          if (e.kind === "rock") fw.pop(P(e.x, e.y, 0.3), 0xffd27a, 2);
          else if (e.kind === "mite" || e.kind === "flit" || e.kind === "hulk") {
            // A little moth pops: a puff of wing dust in its own color.
            const p = P(e.x, e.y, 0.9), c = e.kind === "mite" ? 0xd8c8f6 : e.kind === "flit" ? 0xf2963c : 0xb070c8, k = e.kind === "hulk" ? 2.4 : e.kind === "flit" ? 1.3 : 1;
            fw.pop(p, 0xffffff, 1.6 * k);
            fw.burst({ x: p.x, y: 0.9, z: p.z, n: Math.round(12 * k), color: c, speed: 4 * k, size: 0.4, life: 0.7, drag: 2.4, solid: true });
            if (e.kind === "hulk") { fw.explosion(p, 1.6); this.shake(0.08); }
          } else fw.explosion(P(e.x, e.y, 0.5), e.kind === "raider" ? 1.3 : 0.8);
          break;
        case "boom": { const p = P(e.x, e.y, 0.7); fw.explosion(p, e.r / 90); fw.pop(p, 0xffc070, e.r / 32); break; }
        case "swarmBite": {
          // One got through: it bursts on the hull there, and the hull rings with it.
          const p = P(e.x, e.y, 1), k = e.kind === "hulk" ? 2 : e.kind === "flit" ? 1.2 : 0.8;
          fx.pop(p, 0xff5a3a, 2.4 * k);
          fx.burst({ x: p.x, y: 1, z: p.z, n: Math.round(12 * k), color: e.kind === "flit" ? 0xf2963c : e.kind === "hulk" ? 0xb070c8 : 0xd8c8f6, speed: 5, size: 0.36, life: 0.8, drag: 2, solid: true });
          break;
        }
        case "waveDone": this.swell = Math.max(this.swell, e.bitten ? 0.3 : 0.9); if (!e.bitten) this.fly(P(SHIP_BOX.cx, SHIP_BOX.y0 - 60, 2), () => P(SPOTS.core.x, SPOTS.core.y, 1.2), 0xffd27a, 8, 0.9); break;
        case "gunUp": {
          const th = s.things.find((x) => x.id === e.thing);
          if (th) { const p = P(th.x, th.y, 1); fx.pop(p, 0xffffff, 3.4); fx.sparks(p, 0xffd27a, 34, 6); this.shake(0.1); }
          break;
        }
        case "happening":
          if (e.kind === "hiccup") { this.ship.zap = 1; this.shake(0.2); } else if (e.kind === "tailwind") this.shake(0.12);
          break;
        case "pirateDown": {
          // A raider down: a big bang, a ring of gold, a little shake.
          const p = P(e.x, e.y, 0.5);
          fw.explosion(p, 1.8);
          fw.burst({ x: p.x, y: 0.8, z: p.z, n: 26, color: 0xffd27a, speed: 7, size: 0.35, life: 0.9, drag: 2 });
          this.shake(0.12);
          break;
        }
        case "latch": fx.sparks(P(e.x, e.y, 0.4), 0xffd27a, 10, 3); this.shake(0.05); break;
        case "dodge": {
          // A near miss: streaks rush past the hull on that side, and a pop of Dodge power.
          const sx = e.x - s.ship.pos.x + SHIP_CENTER.x, sy = e.y - s.ship.pos.y + SHIP_CENTER.y;
          const v = s.ship.vel, l = Math.hypot(v.x, v.y) || 1;
          for (let i = 0; i < (e.close ? 7 : 4); i++) fx.burst({ x: X(sx) + (Math.random() - 0.5) * 1.5, y: 0.6, z: Z(sy) + (Math.random() - 0.5) * 1.5, n: 1, color: e.close ? 0xffffff : 0xcfe8ff, speed: 26, dir: [-v.x / l, 0, -v.y / l], spread: 0.04, size: 0.16, life: 0.35, drag: 0 });
          fx.burst({ x: X(sx), y: 0.5, z: Z(sy), n: 10, color: POWER_HEX.dodge, speed: 3, size: 0.18, life: 0.5 });
          if (e.close) this.shake(0.05);
          break;
        }
        case "fireStarted": case "breachOpened": case "shortStarted":
          fx.sparks(P(e.x, e.y, 0.5), e.type === "shortStarted" ? 0xcfe8ff : 0xffb04a, 18, 4); break;
        case "repaired": {
          const at = this.dmgAt.get(e.id);
          if (at) {
            fx.burst({ x: X(at.x), y: 0.5, z: Z(at.y), n: 12, color: 0xe8e4dc, speed: 1.4, dir: [0, 1, 0], spread: 0.8, size: 0.5, life: 0.9, grow: 0.8, solid: true });
            fx.pop(P(at.x, at.y, 0.6), POWER_HEX.repair, 1.2);
          }
          break;
        }
        case "plated": { const at = this.dmgAt.get(e.id); if (at) fx.sparks(P(at.x, at.y, 0.2), 0xd8dee6, 10, 2); break; }
        case "loaded": fx.sparks(this.crew.head(e.crew), 0xe9b43a, 12, 3); break;
        case "served": case "dropoff": {
          const p = s.passengers.find((x) => x.id === e.passenger);
          if (p) fx.burst({ x: X(p.x), y: 1.3, z: Z(p.y), n: 10, color: 0xff6f9a, speed: 1.6, dir: [0, 1, 0], spread: 0.7, size: 0.22, life: 0.9, gravity: -0.5 });
          break;
        }
        case "board": {
          const p = s.passengers.find((x) => x.id === e.passenger);
          if (p) fx.pop(P(p.x, p.y, 0.8), 0xffe2a0, 1.6);
          break;
        }
        case "grumpy": { const p = s.passengers.find((x) => x.id === e.passenger); if (p) fx.smoke(P(p.x, p.y, 1.4), 4, 0x55505a); break; }
        case "caught": {
          // The piece zips in through the hatch.
          const col = e.kind === "spark" ? 0xfff4b0 : e.kind === "ore" ? 0xffcf5a : e.kind === "loot" ? 0x7cc8ff : 0xe8c890;
          this.fly(this.w(e.x, e.y, 0.4), this.hatchTo(e.by), col, e.scrap > 0 ? 3 : 2);
          fw.sparks(P(e.x, e.y, 0.4), col, 8, 2.5);
          break;
        }
        case "bigHaul": {
          const from = this.w(e.x, e.y, 0.8);
          this.fly(from, () => P(SPOTS.core.x, SPOTS.core.y, 1.2), 0xffd27a, Math.min(14, 4 + e.count), 0.9);
          this.swell = Math.max(this.swell, 0.6);
          break;
        }
        case "placeDone": {
          // A place finished: a burst of gold there, and its scrap streaming into the ship.
          const at = P(e.x, e.y, 0.8);
          fw.burst({ x: at.x, y: 1, z: at.z, n: 40, color: 0xffd27a, speed: 8, size: 0.45, life: 1.2, drag: 1.6 });
          fw.burst({ x: at.x, y: 1, z: at.z, n: 18, color: 0xffffff, speed: 5, size: 0.3, life: 0.8, drag: 2 });
          this.fly(this.w(e.x, e.y, 0.8), () => P(SPOTS.core.x, SPOTS.core.y, 1.2), 0xffd27a, Math.min(12, 3 + e.scrap * 2), 1.0);
          this.swell = Math.max(this.swell, 0.8);
          this.shake(0.06);
          break;
        }
        case "placeActive": {
          const p = s.system?.places.find((x) => x.id === e.place);
          if (p) fw.pop(P(p.x, p.y, 0.8), 0xffe2a0, 3);
          break;
        }
        case "whaleSong": {
          const at = P(e.x, e.y, 1);
          fw.burst({ x: at.x, y: 1.4, z: at.z, n: 24, color: 0x9ffff0, speed: 3, dir: [0, 1, 0], spread: 1, size: 0.6, life: 2, grow: -0.3, drag: 0.6 });
          this.fly(this.w(e.x, e.y, 1), () => P(SPOTS.core.x, SPOTS.core.y, 1.2), 0x9ffff0, 8, 1.4);
          this.swell = Math.max(this.swell, 0.9);
          break;
        }
        case "bump": fw.burst({ x: P(e.x, e.y).x, y: 0.4, z: P(e.x, e.y).z, n: 16, color: 0xc8b8a0, speed: 3, size: 0.5, life: 0.9, grow: 0.6, drag: 2, solid: true }); this.shake(0.15); break;
        case "frontNear": this.shake(0.1); break;
        case "placed": {
          this.things.placed(e.thing, e.crew);
          const c = tileCenter(e.tx, e.ty);
          fx.sparks(P(c.x, c.y, 0.4), 0xffe2a0, 14, 3);
          this.shake(0.03);
          break;
        }
        case "pickedUp": this.things.pickedUp(e.thing, e.crew); break;
        case "boxTaken": fx.pop(this.crew.head(e.crew).add(new THREE.Vector3(0, 0.4, 0)), e.free ? 0xff9ac0 : 0xffd27a, 1.8); fx.sparks(this.crew.head(e.crew), e.free ? 0xff9ac0 : 0xffd27a, 16, 3); break;
        case "repairBought":
          for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; fx.sparks(P(SHIP_BOX.cx + Math.cos(a) * SHIP_BOX.w * 0.45, SHIP_BOX.cy + Math.sin(a) * SHIP_BOX.h * 0.45, 0.6), 0xd8dee6, 6, 2); }
          break;
        case "mothAttack":
          // Her arms close round the nose (the bite, if it comes, lands as a new mark: see update).
          if (e.attack === "grab") { this.shake(0.25); fx.pop(P(SHIP_BOX.nose.x, SHIP_BOX.nose.y, 1), 0xff7ad0, 3); }
          else if (e.x !== undefined && e.y !== undefined) this.blow(e.attack === "gust" ? "scorch" : "claw", e.x, e.y, e.damage ?? (e.countered ? 0 : 3));
          break;
        case "mothPhase": if (s.moth) { this.camPush(this.w(s.moth.x, s.moth.y), 0.9, 1.4); this.shake(0.2); } break;
        case "eyesOpen": if (s.moth) fw.pop(this.world.worldToLocal(this.moth.eyesWorld()), 0xffd070, 2.5); break;
        case "grabFree": this.shake(0.2); fx.pop(P(SHIP_BOX.nose.x, SHIP_BOX.nose.y, 1), 0xff6f9a, 3); break;
        case "bite":
          // The dark lunges and takes a bite out of the stern.
          this.front.bite();
          this.shake(0.5);
          fx.explosion(P(SHIP_BOX.cx, SHIP_BOX.y1 - 40, 0.5), 2.2);
          fx.burst({ x: X(SHIP_BOX.cx), y: 0.6, z: Z(SHIP_BOX.y1), n: 40, color: 0xb07cff, speed: 7, size: 0.4, life: 1.0 });
          this.flash = Math.max(this.flash, 0.3);
          this.devour = Math.max(this.devour, 1.6);
          break;
        case "jump": this.ship.boost = 1; this.camPush(P(SHIP_BOX.nose.x, SHIP_BOX.nose.y), 0.5, 1.0); this.swell = 1; break;
        case "arrive": this.settle(); break;
        case "won": this.camPush(P(SHIP_BOX.cx, SHIP_BOX.cy), 1, 99); break;
        case "moduleOn": this.ship.boltOn(s, e.module); break;
        case "salvage": fx.pop(P(SHIP_BOX.cx, SHIP_BOX.cy, 1.2), 0xffd27a, 2.4); break;
        case "beacon": {
          // The beacon wakes: a ring of light out from it.
          const b = s.system?.beacon;
          if (b) { fw.pop(P(b.x, b.y, 2), 0xffffff, 6); fw.burst({ x: P(b.x, b.y).x, y: 2, z: P(b.x, b.y).z, n: 40, color: this.journey.look.beacon, speed: 9, size: 0.5, life: 1.4, drag: 1.2 }); }
          this.swell = Math.max(this.swell, 0.6);
          break;
        }
        case "stray": fw.pop(P(e.x, e.y, 0.6), 0xff9a6a, 1.6); break;
        case "hazardField": break;
        case "hazardHit": {
          // It hits the hull: a flash and a bang where it struck (on the hull, never through it).
          const sx = clamp(e.x - s.ship.pos.x + SHIP_CENTER.x, SHIP_BOX.x0, SHIP_BOX.x1), sy = clamp(e.y - s.ship.pos.y + SHIP_CENTER.y, SHIP_BOX.y0, SHIP_BOX.y1);
          const col = e.kind === "ice" ? 0xcff2ff : e.kind === "mines" ? 0xff7a3a : 0xc8b8a0;
          fx.explosion(P(sx, sy, 0.8), e.kind === "mines" ? 2.8 : 1.7);
          fx.pop(P(sx, sy, 1.0), 0xffffff, e.kind === "mines" ? 5 : 3.5);
          fx.burst({ x: X(sx), y: 0.8, z: Z(sy), n: 26, color: col, speed: 8, size: 0.6, life: 0.9, drag: 2, solid: e.kind !== "mines" });
          this.shake(e.kind === "mines" ? 0.3 : 0.2);
          this.flash = Math.max(this.flash, e.kind === "mines" ? 0.35 : 0.2);
          break;
        }
        case "hazardDown": {
          const at = P(e.x, e.y, 0.4);
          const col = e.kind === "ice" ? 0xcff2ff : e.kind === "mines" ? 0xffb04a : e.kind === "debris" ? 0xd8d4cc : 0xb8a080;
          if (e.kind === "mines") fw.explosion(at, 1.4); else fw.pop(at, col, 2.2);
          fw.burst({ x: at.x, y: 0.6, z: at.z, n: 22, color: col, speed: 6, size: 0.35, life: 1.0, drag: 1.6, solid: e.kind !== "mines" });
          break;
        }
        case "mineArmed": fw.pop(P(e.x, e.y, 0.8), 0xff3a2a, 2.4); break;
        case "iceCrack": {
          const at = P(e.x, e.y, 0.4);
          fw.burst({ x: at.x, y: 0.6, z: at.z, n: 26, color: 0xe8fbff, speed: 5, size: 0.3, life: 1.1, drag: 1.4 });
          fw.pop(at, 0xffffff, 2.6);
          break;
        }
        case "frontWarn": this.front.warnUp(); this.shake(0.08); break;
        case "lost": this.shake(0.4); break;
        // ---- the journey's own moments
        case "setpiece": {
          // Arriving at the system's signature moment: the camera leans toward it, the light swells.
          const at = this.w(e.x, e.y, 0.5);
          if (e.kind === "derelict") { fw.pop(P(e.x, e.y, 1.5), 0x8affc8, 6); fw.burst({ x: P(e.x, e.y).x, y: 1.2, z: P(e.x, e.y).z, n: 30, color: 0x8affc8, speed: 5, size: 0.5, life: 1.6, drag: 1.2 }); }
          if (e.kind !== "moth") this.camPush(at, 0.5, 1.6);
          this.swell = Math.max(this.swell, 0.5);
          break;
        }
        case "derelictDone": {
          // The wreck emptied: a gold burst there, its scrap streaming in, a cheer.
          const at = P(e.x, e.y, 1);
          fw.burst({ x: at.x, y: 1.2, z: at.z, n: 50, color: 0xffd27a, speed: 9, size: 0.5, life: 1.4, drag: 1.5 });
          fw.burst({ x: at.x, y: 1.2, z: at.z, n: 20, color: 0x8affc8, speed: 5, size: 0.4, life: 1.2, drag: 2 });
          this.fly(this.w(e.x, e.y, 1), () => P(SPOTS.core.x, SPOTS.core.y, 1.2), 0xffd27a, 10, 1.1);
          this.swell = Math.max(this.swell, 0.9);
          this.shake(0.08);
          break;
        }
        case "meteor": fw.pop(P(e.x, e.y, 0.6), 0xff7a2a, 3); break;
        case "patrol": fw.pop(P(e.x, e.y, 0.6), 0xff5a3a, 2.4); fw.sparks(P(e.x, e.y, 0.6), 0xff8a5a, 12, 4); break;
        case "storm": {
          // Into a storm cell: a crackle all round the hull, a cold flash.
          for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; fx.sparks(P(SHIP_BOX.cx + Math.cos(a) * SHIP_BOX.w * 0.45, SHIP_BOX.cy + Math.sin(a) * SHIP_BOX.h * 0.45, 0.6), 0xcfe8ff, 8, 4); }
          this.ship.zap = 1;
          this.shake(0.06);
          break;
        }
        case "drift": fw.burst({ x: P(e.x, e.y).x, y: 0.5, z: P(e.x, e.y).z, n: 8, color: e.kind === "salvage" ? 0xb8d08a : 0xe8c890, speed: 2, size: 0.4, life: 1.2, drag: 1 }); break;
        case "reel": fw.sparks(P(e.x, e.y, 0.4), 0xffe2a0, 10, 3); break;
        case "cargoAboard": {
          // In through the hatch and hooked onto the rail (cargo.ts reels it up off the deck).
          fx.pop(P(e.x, e.y, 0.8), e.kind === "ore" ? 0xffcf5a : e.kind === "loot" ? 0x7cc8ff : 0xb8d08a, 1.8);
          fx.burst({ x: X(e.x), y: 0.3, z: Z(e.y), n: 10, color: 0xd8d4cc, speed: 1.6, size: 0.4, life: 0.7, grow: 1, drag: 2.5, solid: true });
          break;
        }
        case "fed": {
          // A crate lowered off the rail into the Core: a puff out of the chute, a flare orange
          // (fuel) and green (power), and the fuel tank lights.
          const c = P(SPOTS.core.x, SPOTS.core.y, 0.9);
          fx.burst({ x: c.x, y: 1.15, z: c.z, n: 8, color: 0xd8d4cc, speed: 1.4, size: 0.42, life: 0.7, grow: 1.2, drag: 2.5, solid: true });
          fx.pop(c, 0xffb04a, 2.6);
          fx.sparks(c, 0xffb04a, 18, 4);
          fx.sparks(c, POWER_HEX.delivery, 12, 3);
          this.ship.fuelFlash = 1;
          break;
        }
        case "hungry": this.ferry.hungry(e.passenger); break;
        default: break;
      }
    }
    for (const d of s.damage) this.dmgAt.set(d.id, { x: d.x, y: d.y });
    if (this.dmgAt.size > 200) this.dmgAt.clear();
  }

  /** One of the Moth's blows lands on the hull at (x, y) (ship px): a bang, torn plating and a
   *  shake, all as big as the damage; a dodged one (0) only whistles past. */
  private blow(kind: "scorch" | "claw" | "bite", x: number, y: number, dmg: number) {
    const fx = this.fx, p = P(x, y, 0.9);
    // Outward from the ship's middle: what's torn off flies that way.
    const dx = x - SHIP_BOX.cx, dy = y - SHIP_BOX.cy, l = Math.hypot(dx, dy) || 1;
    if (dmg <= 0) {
      fx.burst({ x: p.x, y: 1, z: p.z, n: 16, color: POWER_HEX.dodge, speed: 8, size: 0.25, life: 0.5, drag: 1.5 });
      return;
    }
    const k = clamp(dmg / 4, 0.5, 1.6), hot = kind === "scorch" ? 0xff9a3a : kind === "claw" ? 0xffe0b0 : 0xff9ae0;
    fx.explosion(p, 1.1 * k);
    fx.pop(p, 0xffffff, 3.2 * k);
    fx.burst({ x: p.x, y: 1, z: p.z, n: Math.round(26 * k), color: hot, speed: 9, dir: [dx / l, 0.35, dy / l], spread: 0.8, size: 0.34, life: 0.8, drag: 1.6 });
    fx.burst({ x: p.x, y: 0.8, z: p.z, n: Math.round(14 * k), color: 0xa8a29a, speed: 6, dir: [dx / l, 0.4, dy / l], spread: 0.7, size: 0.42, life: 1.3, gravity: 3, drag: 0.8, solid: true });
    if (kind === "scorch") for (let i = 0; i < 5; i++) fx.smoke(P(x + (i - 2) * 12, y, 0.9), 2, 0x3a3230);
    this.flash = Math.max(this.flash, 0.12 + dmg * 0.03);
    this.shake(0.16 + dmg * 0.06);
  }
  private bites = new Set<number>();

  /** Whales keep well clear of the fight: while the Moth's here, one that drifts between her and
   *  the ship (or close to either) dives: small, far down and off to the side, so nothing is ever
   *  between you and her face. Only the picture: the rules still have it swimming where it was. */
  private dives = new Map<number, number>();
  private whalesDive(s: GameState, dt: number) {
    const m = s.moth;
    if (!s.system || !m) { this.dives.clear(); return; }
    const a = s.ship.pos, vx = m.x - a.x, vy = m.y - a.y, vv = vx * vx + vy * vy || 1;
    for (const p of s.system.places) {
      const v = p.kind === "whale" && p.state !== "eaten" ? this.places["views"].get(p.id) : undefined;
      if (!v || v.gone) continue;
      const root = v.root;
      // How near its middle is to the line from the ship to her.
      const k = clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / vv), ox = p.x - a.x - vx * k, oy = p.y - a.y - vy * k, off = Math.hypot(ox, oy);
      const was = this.dives.get(p.id) ?? (m.here && off < p.r * 3 ? 1 : 0);
      const d = damp(was, m.here && off < p.r * (was > 0.5 ? 3.8 : 3) ? 1 : 0, 0.9, dt);
      this.dives.set(p.id, d);
      const q = smooth(d);
      if (q < 0.005) { root.scale.setScalar(1); continue; }
      // Off to whichever side of that line it's already on.
      const l = Math.sqrt(vv), side = (p.x - a.x) * -vy + (p.y - a.y) * vx >= 0 ? 1 : -1;
      const out = Math.max(0, p.r * 2.8 - off) * q, down = 14 * q;
      root.position.copy(P(p.x + (-vy / l) * side * out, p.y + (vx / l) * side * out, -down));
      root.position.z -= down * SINK;
      root.scale.setScalar(1 - q * 0.55);
      if (v.ring) v.ring.root.visible = false;
    }
  }

  /** Jumped straight into a phase (reviews), or arrived: tidy up and snap the camera. */
  settle() {
    this.fx.clear(); this.fxWorld.clear(); this.outside.clear();
    for (const f of this.flyers) { f.s.visible = false; this.flyerPool.push(f.s); }
    this.flyers = [];
    this.lead.set(0, 0);
    this.goal = -1;
    this.dives.clear(); this.bites.clear();
  }

  // ------------------------------------------------------------------ frame

  update(s: GameState, dt: number) {
    this.time += dt;
    const t = this.time;
    this.lastState = s;
    const pos = s.ship.pos;
    // The world slides under the ship.
    // ...and sits below the hull (everything outside is under the ship, so nothing draws through
    // it): lowered by WORLD_SINK and nudged up the screen to keep each point in its place.
    this.world.position.set((SHIP_CENTER.x - pos.x) / 50, -WORLD_SINK, (SHIP_CENTER.y - pos.y) / 50 - WORLD_SINK * SINK);
    this.world.visible = !!s.system || !!s.moth;
    const moved = { x: pos.x - this.lastPos.x, y: pos.y - this.lastPos.y };
    this.lastPos = { x: pos.x, y: pos.y };
    const jumpMove = Math.hypot(moved.x, moved.y) > 400; // a new system: don't streak the stars
    this.space.update(s, t, dt, this.camTarget, jumpMove ? { x: 0, y: 0 } : moved);
    // (The fork's lanes wear their cards, map.ts: no second badge out in space.)
    if (s.phase === "fork") {
      for (const l of this.space["laneList"]) l.icon.visible = l.ring.visible = false;
      for (const o of [this.space["dream"].root, this.space["dreamGlow"], this.space["dreamVeil"]]) o.visible = false; // (it's on the map)
    }
    this.journey.flavourLook = s.run?.flavour?.look ?? 0;
    this.journey.update(s, t, dt, this.camTarget, jumpMove ? { x: 0, y: 0 } : moved, this.camera.position);
    this.space.tint(this.journey.look.stars);
    this.space.paint(s.system && (s.phase === "system" || s.phase === "jump" || s.phase === "lost" || s.phase === "won") ? this.journey.look : null, s.system?.look);

    this.gunCarry = damp(this.gunCarry, s.phase === "build" && s.crew.some((c) => c.carryBox !== null && s.boxes.find((b) => b.id === c.carryBox)?.item === "gun") ? 1 : 0, 3, dt);
    this.ship.update(s, t, dt);
    // The Hearth spits sparks in the colour of what it just ate; cold, it only smokes.
    for (const k of this.ship.ate) this.fx.burst({ x: X(SPOTS.core.x), y: 1.1, z: Z(SPOTS.core.y), n: 9, color: POWER_HEX[k], speed: 2.6, dir: [0, 1, 0], spread: 0.6, size: 0.2, life: 0.7, drag: 1.2 });
    if (s.phase === "system" && Math.random() < dt * (3.5 - 14 * (s.ship.heat ?? 0.7))) this.fx.smoke(P(SPOTS.core.x, SPOTS.core.y, 1));
    // A grab she held on through bites as it ends (it has no event of its own).
    for (const k of s.moth?.marks ?? []) if (k.kind === "bite" && !this.bites.has(k.id)) { this.bites.add(k.id); if (k.age < 0.5) this.blow("bite", k.x, k.y, k.dmg); }
    const frozen = this.breakup.active;
    this.things.update(s, t, dt, frozen);
    this.boxes.update(s, t, dt);
    this.cargo.update(s, t, dt);
    this.crew.update(s, t, dt, this.o.robot, this.o.minded);
    this.power.update(s, t, dt);
    this.places.update(s, t, dt);
    this.whalesDive(s, dt);
    this.hazards.update(s, t, dt);
    this.landmarks.update(s, t, dt);
    this.outside.update(s, t, dt);
    const mothDead = s.phase === "won" && !!s.moth;
    this.moth.root.visible = !!s.moth && (s.phase === "system" || (mothDead && s.phaseTime < 3.4));
    if (s.moth) this.moth.update(s.moth, t, dt, mothDead ? s.phaseTime : -1);
    // Steering puffs from the little thrusters.
    const pf = this.ship.puff;
    if (Math.abs(pf.x) > 0.25 && Math.random() < dt * 30) {
      const side = this.ship.thruster(pf.x > 0 ? "left" : "right");
      this.fx.burst({ x: X(side.x), y: 0.6, z: Z(side.y), n: 2, color: 0xe8e4dc, speed: 3, dir: [pf.x > 0 ? -1 : 1, 0.1, 0], spread: 0.3, size: 0.5, life: 0.5, grow: 1.2, drag: 3, solid: true });
    }
    if (pf.y > 0.25 && Math.random() < dt * 30) {
      const n = this.ship.thruster("nose");
      this.fx.burst({ x: X(n.x), y: 0.6, z: Z(n.y), n: 2, color: 0xe8e4dc, speed: 3, dir: [0, 0.1, -1], spread: 0.3, size: 0.5, life: 0.5, grow: 1.2, drag: 3, solid: true });
    }
    // Inside an ion storm: little arcs crackle along the hull's edge.
    if (s.phase === "system" && s.ship.inStorm && this.ship.silhouette.length && Math.random() < dt * 9) {
      const sil = this.ship.silhouette, i = Math.floor(Math.random() * sil.length), a = sil[i], b = sil[(i + 1) % sil.length], k = Math.random();
      const p = P(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.5);
      this.fx.sparks(p, Math.random() < 0.5 ? 0xcfe8ff : 0x9ab8ff, 8, 3.5);
      if (Math.random() < 0.3) this.fx.pop(p, 0xb8d8ff, 1.2);
    }
    // The wreck: the ship breaks along the power line, parts spin off, pods tumble away.
    if (s.phase === "lost") {
      if (!this.breakup.active) {
        this.ship.cutEngines(true);
        this.breakup.start(this.things.movers(), this.crew.positions(s));
        this.power.group.visible = this.damage.group.visible = this.ferry.group.visible = this.boxes.group.visible = this.cargo.group.visible = false;
      }
      this.crew.podded = this.breakup.update(s.phaseTime, dt);
    } else if (this.breakup.active) {
      this.breakup.reset();
      this.ship.cutEngines(false);
      this.crew.podded = 0;
      this.power.group.visible = this.damage.group.visible = this.ferry.group.visible = this.boxes.group.visible = this.cargo.group.visible = true;
    }
    this.damage.update(s, t, dt);
    this.ferry.update(s, t);
    this.fx.update(dt);
    this.fxWorld.update(dt);
    this.updateFlyers(dt);

    // The great shadow going over, and the floor tipping.
    const hp = s.phase === "system" ? s.system?.happening : null, shading = hp?.kind === "shadow" && hp.t >= 0 && hp.t < hp.lasts;
    const dark = this.shadow.update(shading ? hp!.t / hp!.lasts : -1, Math.max(SHIP_BOX.w, SHIP_BOX.h) / 50, t);
    const size = Math.max(SHIP_BOX.w, SHIP_BOX.h) / 50, by = s.log.damageBy;
    this.wind.update(s.phase === "system" && happeningNow(s, "tailwind"), size, dt);
    this.culprits.update(s.phase !== "lost" || s.phaseTime < 1.4 || s.moth || s.log.endReason === "devourer" || s.log.endReason === "bite" ? ""
      : by.gnaw >= Math.max(by.rock, by.shot, by.fire + by.breach) ? "moths" : by.rock >= Math.max(by.shot, by.fire + by.breach) ? "rocks" : by.shot >= by.fire + by.breach ? "raiders" : "", size, t, dt);
    this.roll = damp(this.roll, s.phase === "system" ? floorTip(s) * 0.13 : 0, 4, dt);
    this.crew.grow = damp(this.crew.grow, 1 + clamp((this.camDist - 40) / 35) * 0.3, 2, dt);

    // Light swells on a big moment.
    this.swell = Math.max(0, this.swell - dt * 0.9);
    const dimK = (1 - this.ship.dimK * 0.75) * (1 - dark * 0.5);
    this.hemi.intensity = (0.4 + this.swell * 0.9) * dimK;
    this.key.intensity = (0.45 + this.swell * 0.6) * dimK;

    // The Devourer's dark edge creeps in from its side as its time runs out.
    let dev = 0.12;
    // (Kept to the screen's edge: it never washes over the hull. The world's dark front does the rest.)
    if (s.phase === "system" && s.devourer.total) dev = 0.12 + Math.pow(1 - clamp(s.devourer.timeLeft / s.devourer.total), 2) * 0.55 + (s.devourer.warning ? 0.25 + Math.sin(t * 9) * 0.08 : 0);
    else if (s.phase === "lost") dev = 0.4 + clamp((s.phaseTime - 1) / 5) * 0.7;
    else if (s.phase === "won") dev = Math.max(0, 0.3 - s.phaseTime * 0.1);
    else if (s.phase === "jump") dev = 0.25 * (1 - clamp(s.phaseTime));
    else if (s.phase === "build" || s.phase === "lobby" || s.phase === "launch" || s.phase === "fork" || s.phase === "twist") dev = 0;
    this.devour = damp(this.devour, dev, 2, dt);

    // Jump flash.
    this.flash = s.phase === "jump" ? Math.max(0, 1 - Math.abs(s.phaseTime - 0.5) / 0.5) : Math.max(0, this.flash - dt * 2.5);
    this.attend(s, dt);
    this.placeCamera(dt, false, s);
    this.front.update(s, t, dt, this.world.worldToLocal(this.camTarget.clone()));
    this.devourDir.copy(FrontView.screenDir(s, this.camera, this.world));

    // One clear goal at a time: the rules pick it.
    this.goal = s.phase === "system" && s.system ? s.system.goal : -1;

    const cam = this.camera;
    this.hud.update(s, {
      robot: this.o.robot, joinUrl: this.o.joinUrl(), online: this.o.online(), camera: cam,
      goal: this.goal, flash: this.flash, again: this.o.again(), found: this.o.found(),
      fork: s.twist ? (() => { const p = this.stagePx(this.ship.inner.localToWorld(P(SHIP_BOX.nose.x, SHIP_BOX.nose.y, 1.2))); return { icon: p, nose: p }; })() : s.fork && this.space.forkBest ? { icon: this.stagePx(this.space.forkBest), nose: this.stagePx(this.ship.inner.localToWorld(P(SHIP_BOX.nose.x, SHIP_BOX.nose.y, 1.2))) } : null,
      toScreen: (x, y, h = 0.4) => {
        const v = this.w(x, y, h).project(cam);
        const sx = (v.x + 1) / 2 * 1920, sy = (1 - v.y) / 2 * 1080;
        return { x: sx, y: sy, on: sx > 90 && sx < 1830 && sy > 110 && sy < 990 };
      },
    }, t, dt);
  }

  private updateFlyers(dt: number) {
    this.flyers = this.flyers.filter((f) => {
      f.t += dt / f.dur;
      if (f.t < 0) { f.s.visible = false; return true; }
      f.s.visible = true;
      const k = smooth(Math.min(1, f.t));
      const to = f.to();
      f.s.position.lerpVectors(f.from, to, k);
      f.s.position.y += Math.sin(k * Math.PI) * f.arc;
      f.s.scale.setScalar(0.9 * (1 - k * 0.5));
      if (f.t >= 1) {
        this.fx.burst({ x: to.x, y: to.y, z: to.z, n: 3, color: (f.s.material as THREE.SpriteMaterial).color.getHex(), speed: 2, size: 0.3, life: 0.4 });
        f.s.visible = false; this.flyerPool.push(f.s); return false;
      }
      return true;
    });
  }

  /** A WORLD FRAME point (px) in stage px (for reviews). */
  screenOf(x: number, y: number, h = 0.5) { return this.stagePx(this.w(x, y, h)); }

  /** A SHIP FRAME point (px), h meters up, in stage px (the guide's labels). */
  shipPx(x: number, y: number, h = 0) { return this.stagePx(P(x, y, h)); }

  /** A scene point in stage px (the 1920x1080 frame). */
  private stagePx(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * 1920, y: (1 - v.y) / 2 * 1080 };
  }

  /** Real trouble aboard (see `attn`). Calm framing (critic v4 #8: the camera "breathed" 56..96
   *  every 10-15 s): only live damage aboard (a fire, a breach, a short) pushes in, and only once
   *  it has lasted a moment; then the camera HOLDS in until the deck has been clear for a good
   *  while, and eases back out slowly. Raiders, meteors, a hungry passenger or the Core wanting its
   *  surge never move the camera: you need to see what's coming, and they come and go too often. */
  private attend(s: GameState, dt: number) {
    const a = this.attn;
    let n = 0;
    const fx = { x: 0, y: 0 };
    if (s.phase === "system" && !s.moth) for (const d of s.damage) { fx.x += d.x; fx.y += d.y; n++; }
    const trouble = n > 0;
    a.trouble = trouble ? a.trouble + dt : 0;
    a.calm = trouble ? 0 : a.calm + dt;
    // Hysteresis: in after 2.5 s of trouble (a blip fixed at once never moves it), out only after 12 s without any.
    if (!a.on && a.trouble > 2.5) a.on = true;
    else if (a.on && a.calm > 12) a.on = false;
    if (s.phase !== "system" || s.moth) a.on = false;
    // In over a couple of seconds, out over several more.
    a.k = damp(a.k, a.on ? 1 : 0, a.on ? 0.9 : 0.22, dt);
    a.aboard = a.on ? 1 : 0; a.threat = 0;
    if (n) {
      // Lean toward the trouble, but never so far the ship slides off: mostly the ship's middle.
      const B = SHIP_BOX;
      const tx = clamp(fx.x / n, B.x0, B.x1), ty = clamp(fx.y / n, B.y0, B.y1);
      a.want.copy(P(B.cx + (tx - B.cx) * 0.12, B.cy + (ty - B.cy) * 0.12));
    } else if (!a.on) a.want.copy(P(SHIP_BOX.cx, SHIP_BOX.cy));
    a.focus.lerp(a.want, 1 - Math.exp(-dt * 0.8));
  }

  private placeCamera(dt: number, snap = false, s?: GameState) {
    // Flying: close enough that everyone can find themselves on the TV, which is all anyone looks
    // at (Ethan, 22 Dec: "it can zoom out really, really far"). The ship fills most of the height,
    // sitting a little low with some room ahead; what's further off shows as marks at the edge.
    const v = s?.ship.vel ?? { x: 0, y: 0 };
    const flying = s?.phase === "system";
    const want = new THREE.Vector2(flying ? v.x * 0.5 : 0, flying ? v.y * 0.3 : 0);
    if (want.length() > 110) want.setLength(110);
    this.lead.x = snap ? want.x : damp(this.lead.x, want.x, 1.2, dt);
    this.lead.y = snap ? want.y : damp(this.lead.y, want.y, 1.2, dt);
    const B = SHIP_BOX, H = Math.max(B.h, B.w * 0.7);
    const ahead = s?.system?.ahead ?? { x: 0, y: -1 };
    const fly = clamp(H * 0.066, 38, 66);
    const ak = smooth(this.attn.k);
    let target = P(B.cx + this.lead.x + ahead.x * H * 0.12, B.cy + this.lead.y + ahead.y * H * 0.12);
    if (flying && !s?.moth) target.lerp(this.attn.focus, ak);
    // Trouble aboard: a calm push in (about a quarter closer), so the deck reads from the couch.
    // Always framed whole (a wide ship's wings and the stern never leave the screen).
    const busy = Math.min(fly, Math.max(B.h * 0.052, B.w * 0.034, fly * 0.86));
    let dist = fly + (busy - fly) * ak;
    const ph = s?.phase;
    // The boss fight: framed tight on the ship (crew read from the couch), leaning a little toward
    // the Moth so her body is in the picture while her huge wings run off the screen's edges.
    const m = s?.moth;
    if (m && ph === "system") {
      const sp = s!.ship.pos;
      const lx = m.x - sp.x, ly = m.y - sp.y, ll = Math.hypot(lx, ly) || 1;
      const reachK = Math.min(H * 0.5, ll * 0.42) / ll;
      this.mothLean.x = snap ? lx * reachK : damp(this.mothLean.x, lx * reachK, 0.7, dt);
      this.mothLean.y = snap ? ly * reachK : damp(this.mothLean.y, ly * reachK, 0.7, dt);
    } else if (!snap) { this.mothLean.x = damp(this.mothLean.x, 0, 1, dt); this.mothLean.y = damp(this.mothLean.y, 0, 1, dt); }
    if (!s || ph === "build" || ph === "launch") {
      // The whole ship framed, refitting as it grows (a module bolts on: SHIP_BOX grows with it),
      // and any room ghost being held out at an attach point (a stern engine, a pair of side rooms).
      const F = this.ship.frame, fw = F.x1 - F.x0, fh = F.y1 - F.y0;
      // (Clear of the card with the rooms on offer, on the right.)
      const card = s?.boxes.some((b) => b.from === "pick") ? 1 : 0;
      dist = Math.max(32, fh * 0.053, fw * (0.032 + card * 0.006)) * (1 + this.gunCarry * 0.4);
      target = P((F.x0 + F.x1) / 2 + card * dist * 3.2, (F.y0 + F.y1) / 2 - 8 - dist * 1.6);
    }
    // On show: the whole ship clear of the row of ships along the foot.
    else if (ph === "lobby" && this.o.showing()) { dist = Math.max(40, B.h * 0.095, B.w * 0.07); target = P(B.cx, B.cy + dist * 50 * (this.o.showing() === "found" ? 0.01 : 0.09)); }
    else if (ph === "lobby") { target = P(B.cx, B.cy - H * 0.22); dist = clamp(H * 0.062, 36, 60); } // the dream planet above
    else if (ph === "fork" || ph === "twist") {
      // The ship low on the screen, its nose always clear of the lanes' cards (map.ts: fixed, over
      // the top two thirds) however big it's grown: what doesn't fit runs off the bottom.
      dist = clamp(B.w * 0.062, 46, 90);
      target = P(B.cx, B.y0 - dist * 50 * 0.17);
    }
    else if (s.moth && (ph === "system" || ph === "won")) {
      target = P(B.cx + this.lead.x * 0.5 + this.mothLean.x, B.cy + this.lead.y * 0.5 + this.mothLean.y);
      dist = fly * 1.12;
    }
    else if (ph === "lost") { target = P(B.cx, B.cy - H * 0.14); dist = fly * 1.08; }
    else if (ph === "jump") dist = fly * 1.05;
    else if (ph === "won") { target = P(B.cx, B.cy - H * 0.3); dist = fly; }
    // A short push-in for big moments (never during a tell).
    const tell = !!s?.moth?.attack && s.moth.attack.stage === "tell";
    const wantPush = this.push.until > this.time && !tell ? 1 : 0;
    this.push.k = snap ? wantPush : damp(this.push.k, wantPush, wantPush ? 3 : 1.5, dt);
    const pk = smooth(this.push.k) * this.push.amount;
    // (A beat leans the view a touch and barely moves the distance: no pumping.)
    target.lerp(this.push.focus, pk * 0.15);
    dist -= pk * dist * 0.035;
    this.camTarget.lerp(target, snap ? 1 : 1 - Math.exp(-dt * 2.2));
    if (snap) this.camDist = dist;
    else {
      // Heavy smoothing, and a speed limit: in at most 6 m/s, out at most 4 m/s.
      // (Only once settled into flight: arriving, or a review jumping in, refits at its own pace.)
      this.flyT = flying ? this.flyT + dt : 0;
      const calm = this.flyT > 3;
      const next = damp(this.camDist, dist, calm ? 0.9 : 1.6, dt);
      this.camDist = calm ? clamp(next, this.camDist - 6 * dt, this.camDist + 4 * dt) : next;
    }
    const pitch = THREE.MathUtils.degToRad(53);
    const c = this.camera, tg = this.camTarget;
    c.position.set(tg.x + Math.sin(this.time * 0.21) * 0.2, tg.y + Math.sin(pitch) * this.camDist, tg.z + Math.cos(pitch) * this.camDist);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.2);
    if (this.shakeAmt > 0) {
      const a = this.shakeAmt * this.shakeAmt;
      c.position.x += (Math.random() - 0.5) * a * 1.2;
      c.position.z += (Math.random() - 0.5) * a * 1.2;
    }
    c.up.set(Math.sin(this.roll), Math.cos(this.roll), 0);
    c.lookAt(tg);
    // The key light's shadow box follows what the camera sees of the ship.
    this.key.target.position.set(0, 0, 0);
    this.key.target.updateMatrixWorld();
  }
}
