// The TV picture, drawn from the game state every frame. Owns the scene, the camera and all the
// views; turns each tick's events into effects (sparks, pops, flashes, camera beats).
import * as THREE from "three";
import { GUN, SHIP_CENTER, JUMP_DRIVE, PART_SLOTS } from "../sim/layout.ts";
import type { BotLevel, Crew, GameEvent, GameState } from "../sim/types.ts";
import type { PartId } from "../sim/parts.ts";
import { P, POWER_HEX, X, Z, clamp, damp, smooth } from "./common";
import { BreakUp, NO_BREAK } from "./breakup";
import { CrewView } from "./crew";
import { DamageView } from "./damage";
import { FerryView } from "./ferry";
import { Fx } from "./fx";
import { Hud } from "./hud";
import { MothView } from "./moth";
import { OutsideView } from "./outside";
import { PowerView } from "./power";
import { ShipView } from "./ship";
import { SpaceView } from "./space";

export interface ViewOpts {
  robot: (c: Crew) => boolean;
  minded: (c: Crew) => boolean;
  joinUrl: () => string;
  online: () => boolean;
  botLevel: () => BotLevel;
  again: () => number;
  shake: boolean;
}

const BASE_TARGET = new THREE.Vector3(0.6, 0, 1.9);

export class GameView {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
  fx = new Fx();
  ship = new ShipView();
  crew = new CrewView();
  power = new PowerView(this.fx);
  outside = new OutsideView();
  moth = new MothView(this.fx);
  damage = new DamageView(this.fx);
  ferry = new FerryView();
  space: SpaceView;
  hud: Hud;
  breakup: BreakUp;
  /** The Devourer's edge for the ink pass (0 = none). */
  devour = 0.2;
  private camTarget = BASE_TARGET.clone();
  private camDist = 31;
  private push = { focus: new THREE.Vector3(), k: 0, until: 0, amount: 0 };
  private shakeAmt = 0;
  private time = 0;
  private flash = 0;
  private lastPartShake = 0;
  private lens = 0;
  private canvas: HTMLCanvasElement | null;
  private dmgAt = new Map<number, { x: number; y: number }>();

  constructor(stage: HTMLElement, private o: ViewOpts) {
    const s = this.scene;
    this.canvas = stage.querySelector("canvas");
    this.space = new SpaceView(s);
    s.add(new THREE.HemisphereLight(0x5a5478, 0x0c0b14, 0.35));
    const moonLight = new THREE.DirectionalLight(0xb8c4ff, 0.4);
    moonLight.position.set(-14, 16, -8);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(2048, 2048);
    moonLight.shadow.radius = 3;
    Object.assign(moonLight.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
    moonLight.shadow.bias = -0.0015;
    s.add(moonLight);
    s.add(this.ship.root);
    // Everything that rides the ship turns with it at the fork.
    this.ship.inner.add(this.crew.group, this.power.group, this.damage.group, this.ferry.group);
    for (const g of [this.crew.group, this.power.group, this.damage.group, this.ferry.group]) g.userData[NO_BREAK] = true;
    this.breakup = new BreakUp(this.ship.root, this.ship.inner, this.fx);
    s.add(this.outside.group, this.moth.root, this.ferry.outside, this.fx.group);
    this.moth.root.visible = false;
    this.hud = new Hud(stage);
    this.ship.onLand = (p) => { this.fx.pop(p, 0xffffff, 2.6); this.fx.sparks(p, 0xffd27a, 30, 5); this.shake(0.12); };
    this.placeCamera(0, true);
  }

  // ------------------------------------------------------------------ events -> effects

  private camPush(focus: THREE.Vector3, amount: number, secs: number) {
    if (this.push.until > this.time && this.push.amount > amount) return;
    this.push.focus.copy(focus); this.push.amount = amount; this.push.until = this.time + secs;
  }
  private shake(a: number) { if (this.o.shake) this.shakeAmt = Math.min(0.5, this.shakeAmt + a); }

  onEvents(s: GameState, events: GameEvent[]) {
    const fx = this.fx;
    for (const e of events) {
      switch (e.type) {
        case "bead": fx.pop(P(e.x, e.y, 0.9), POWER_HEX[e.kind], 0.6); break;
        case "partFired": {
          const st = s.surge?.steps.find((x) => x.slot === e.slot);
          const act = st?.active ?? true;
          this.ship.firePart(e.slot, act);
          const pw = this.ship.partWorld(e.slot);
          if (act) {
            // Each part pops as the surge passes: a flash, a ring of sparks, and a bolt up into the surge.
            fx.pop(pw, 0xffffff, 2.4);
            fx.sparks(pw.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xb8fbff, 26, 5);
            for (let i = 0; i < 8; i++) fx.burst({ x: pw.x, y: pw.y + i * 0.2, z: pw.z, n: 1, color: 0xb8fbff, speed: 0, size: 0.5, life: 0.35, grow: -1 });
            if (this.time - this.lastPartShake > 0.15) { this.shake(0.06); this.lastPartShake = this.time; }
          } else fx.pop(pw, 0x86b8c0, 0.9);
          break;
        }
        case "surgeLanded": {
          this.ship.flare = 1;
          fx.pop(P(JUMP_DRIVE.x, JUMP_DRIVE.y, 1.6), 0xffffff, 3.2);
          fx.sparks(P(JUMP_DRIVE.x, JUMP_DRIVE.y, 1.8), 0xb8fbff, 30, 6);
          this.hud.leap(e.total / Math.max(1, s.jump.target));
          if (e.lance && s.moth) {
            const eyes = this.moth.eyesWorld();
            this.power.fireLance(P(JUMP_DRIVE.x, JUMP_DRIVE.y, 2.0), eyes, e.eyes);
            fx.explosion(eyes, e.eyes ? 1.8 : 1.0);
            fx.sparks(eyes, e.eyes ? 0xffd070 : 0xb8fbff, 30, 7);
            this.moth.hit();
            this.shake(e.eyes ? 0.22 : 0.1);
            if (e.eyes) this.camPush(eyes, 0.8, 1.2);
          }
          break;
        }
        case "surge": {
          // A big surge gets a short camera push onto the power line (1.5 s at most, never in a tell).
          const big = e.total >= Math.max(40, s.jump.target * 0.25);
          if (big && !s.moth) this.camPush(P(880, 520), 0.9, 1.4);
          break;
        }
        case "gaugeFull": fx.pop(P(806, 742, 1.4), 0xff9a6a, 2); fx.sparks(P(806, 742, 1.3), 0xffd27a, 24, 5); break;
        case "shot": fx.burst({ x: X(e.x), y: 1.6, z: Z(e.y), n: 1, color: 0xfff0c0, speed: 0, size: 1.0, life: 0.08 }); break;
        case "enemyShot": fx.burst({ x: X(e.x), y: 0.6, z: Z(e.y), n: 1, color: 0xff6a3a, speed: 0, size: 1.4, life: 0.15 }); break;
        case "hit": {
          const p = P(e.x, e.y, 0.8);
          fx.explosion(p, e.source === "bite" ? 1.8 : 0.7);
          this.shake(0.08 + Math.min(0.25, e.damage * 0.03));
          break;
        }
        case "shieldBlock": this.ship.shieldHit(); fx.pop(P(e.x, e.y, 1), 0x7cc8ff, 2); break;
        case "enemyHit": if (e.id === -1) this.moth.hit(); fx.sparks(P(e.x, e.y, 0.6), 0xffd27a, 10, 4); break;
        case "kill":
          if (e.kind === "rock") {
            fx.burst({ x: X(e.x), y: 0.3, z: Z(e.y), n: 16, color: 0x7a6a5a, speed: 5, size: 0.3, life: 1.0, drag: 1, solid: true });
            fx.pop(P(e.x, e.y, 0.3), 0xffd27a, 1);
          } else fx.explosion(P(e.x, e.y, 0.5), e.kind === "raider" ? 1.3 : 0.8);
          break;
        case "latch": fx.sparks(P(e.x, e.y, 0.4), 0xffd27a, 10, 3); this.shake(0.05); break;
        case "dodge": fx.burst({ x: X(e.x), y: 0.5, z: Z(e.y), n: 10, color: POWER_HEX.dodge, speed: 3, size: 0.18, life: 0.5 }); break;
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
        case "loaded": fx.sparks(P(GUN.x, GUN.y + 30, 1.3), 0xe9b43a, 12, 3); break;
        case "cellDark": { const c = s.cells[e.cell]; if (c) fx.sparks(P(c.x, c.y, 0.6), 0x86f4ff, 16, 3); break; }
        case "served": case "dropoff": {
          const p = s.passengers.find((x) => x.id === e.passenger);
          if (p) fx.burst({ x: X(p.x), y: 1.3, z: Z(p.y), n: 10, color: 0xff6f9a, speed: 1.6, dir: [0, 1, 0], spread: 0.7, size: 0.22, life: 0.9, gravity: -0.5 });
          break;
        }
        case "grumpy": { const p = s.passengers.find((x) => x.id === e.passenger); if (p) fx.smoke(P(p.x, p.y, 1.4), 4, 0x55505a); break; }
        case "crateCracked": fx.burst({ x: X(1020), y: 1.2, z: Z(652), n: 14, color: 0xc8924f, speed: 3, size: 0.18, life: 0.8, gravity: 6, solid: true }); break;
        case "hatchOpened": fx.burst({ x: X(690), y: 0.8, z: Z(652), n: 14, color: 0xf6ecd2, speed: 2, size: 0.3, life: 0.8, grow: 0.5, solid: true }); break;
        case "mothAttack":
          if (!e.countered && (e.attack === "gust" || e.attack === "lunge" || e.attack === "grab")) this.shake(0.3);
          if (e.attack === "gust") for (let i = 0; i < 6; i++) fx.burst({ x: X(SHIP_CENTER.x) - 8, y: 1.5, z: Z(SHIP_CENTER.y) + (i - 3) * 2, n: 6, color: 0xcfe0f0, speed: 14, dir: [1, 0, 0], spread: 0.08, size: 0.2, life: 0.6, drag: 0 });
          break;
        case "mothPhase": if (s.moth) { this.camPush(P(s.moth.x, s.moth.y), 0.9, 1.4); this.shake(0.2); } break;
        case "eyesOpen": if (s.moth) fx.pop(this.moth.eyesWorld(), 0xffd070, 2.5); break;
        case "grabFree": this.shake(0.2); fx.pop(P(880, 160, 1), 0xff6f9a, 3); break;
        case "bite": this.shake(0.5); fx.explosion(P(880, 880, 0.5), 2.2); fx.burst({ x: X(880), y: 0.6, z: Z(900), n: 40, color: 0xb07cff, speed: 7, size: 0.4, life: 1.0 }); break;
        case "buy": if (e.item === "part" && e.part) this.partBought(s, e.part); break;
        case "jump": this.ship.boost = 1; this.camPush(P(880, 400), 0.5, 1.0); break;
        case "arrive":
          this.hud.showMap(this.time);
          this.fx.clear();
          this.outside.clear();
          if (e.kind === "boss") this.camPush(P(400, 300), 0.6, 1.5);
          break;
        case "won": this.camPush(P(880, 560), 1, 99); break;
        case "lost": this.shake(0.4); break;
        default: break;
      }
    }
    for (const d of s.damage) this.dmgAt.set(d.id, { x: d.x, y: d.y });
    if (this.dmgAt.size > 200) this.dmgAt.clear();
  }

  /** A part was bought: it flies from its spot on the shelf onto its slot on the power line. */
  private partBought(s: GameState, part: PartId) {
    const slot = s.parts.lastIndexOf(part);
    const k = s.shop?.items.findIndex((it) => it.kind === "part" && it.part === part && it.sold) ?? -1;
    const at = this.hud.itemScreen(k);
    if (slot < 0 || !at) return;
    // From the shelf's spot on screen, out along the camera ray to a point well above the deck.
    const ndc = new THREE.Vector3((at.x + this.lens) / 960 - 1, 1 - at.y / 540, 0.5).unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    const h = 4;
    const from = this.camera.position.clone().addScaledVector(dir, (this.camera.position.y - h) / -dir.y);
    this.ship.flyIn(slot, from);
  }

  /** Jumped straight into a phase (reviews): tidy up like an arrival, without the map flash. */
  settle() { this.fx.clear(); this.outside.clear(); }

  // ------------------------------------------------------------------ frame

  update(s: GameState, dt: number) {
    this.time += dt;
    const t = this.time;
    this.space.update(s, t, dt);
    this.ship.update(s, t, dt);
    // At the fork the nose turns toward the lane the crew is pulling to.
    this.ship.root.rotation.y = damp(this.ship.root.rotation.y, s.fork ? -s.fork.nose : 0, 6, dt);
    this.crew.update(s, t, dt, this.o.robot, this.o.minded);
    this.power.update(s, t, dt);
    this.outside.update(s, t, dt);
    const mothDead = s.phase === "won" && !!s.moth;
    this.moth.root.visible = !!s.moth && (s.phase === "stop" || (mothDead && s.phaseTime < 3.4));
    if (s.moth) this.moth.update(s.moth, t, dt, mothDead ? s.phaseTime : -1);
    // The wreck: the ship breaks along the power line, parts spin off, pods tumble away.
    if (s.phase === "lost") {
      if (!this.breakup.active) {
        this.ship.frozen = true;
        this.breakup.start(this.ship.movers(), this.crew.positions(s));
        this.power.group.visible = this.damage.group.visible = this.ferry.group.visible = false;
      }
      this.crew.podded = this.breakup.update(s.phaseTime, dt);
    } else if (this.breakup.active) {
      this.breakup.reset();
      this.ship.frozen = false;
      this.crew.podded = 0;
      this.power.group.visible = this.damage.group.visible = this.ferry.group.visible = true;
    }
    this.damage.update(s, t, dt);
    this.ferry.update(s, t);
    this.fx.update(dt);

    // The Devourer's dark edge creeps in as its time runs out.
    let dev = 0.15;
    if (s.phase === "stop" && s.devourer.total) dev = 0.3 + Math.pow(1 - s.devourer.timeLeft / s.devourer.total, 1.6) * 1.5;
    else if (s.phase === "lost") dev = 1.8 + clamp(s.phaseTime / 4) * 3;
    else if (s.phase === "won") dev = Math.max(0, 0.3 - s.phaseTime * 0.1);
    else if (s.phase === "jump") dev = 0.25 * (1 - clamp(s.phaseTime));
    this.devour = damp(this.devour, dev, 2, dt);

    // Jump flash.
    const jf = s.phase === "jump" ? Math.max(0, 1 - Math.abs(s.phaseTime - 0.5) / 0.5) : 0;
    this.flash = jf;
    this.placeCamera(dt, false, s);

    const cam = this.camera;
    this.hud.update(s, {
      robot: this.o.robot, joinUrl: this.o.joinUrl(), online: this.o.online(), botLevel: this.o.botLevel(), camera: cam,
      incoming: this.outside.incoming, flash: this.flash, again: this.o.again(),
      fork: s.fork && this.space.forkBest ? { icon: this.stagePx(this.space.forkBest), nose: this.stagePx(this.ship.inner.localToWorld(P(880, 190, 1.2))) } : null,
      toScreen: (x, y) => {
        const v = P(x, y, 0.4).project(cam);
        const sx = (v.x + 1) / 2 * 1920, sy = (1 - v.y) / 2 * 1080;
        return { x: sx, y: sy, on: sx > 0 && sx < 1920 && sy > 0 && sy < 1080 };
      },
    }, t, dt);
  }

  /** A world point in stage px (the 1920x1080 frame). */
  private stagePx(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * 1920 - this.lens, y: (1 - v.y) / 2 * 1080 };
  }

  private placeCamera(dt: number, snap = false, s?: GameState) {
    let target = BASE_TARGET.clone(), dist = 31;
    if (s?.phase === "fork") { target = new THREE.Vector3(0.6, 0, -0.9); dist = 41; } // lanes ahead and the stern both in frame
    // Shopping: the shelf stands on the right, so the ship slides left and stays in view.
    else if (s?.phase === "shop" || s?.phase === "port") { target = new THREE.Vector3(0.6, 0, 1.6); dist = 33; }
    else if (s?.stop?.kind === "boss" && (s.phase === "stop" || s.phase === "won")) {
      // Up the frame a little while she is out past the nose (clutching it), so all of her stays in shot.
      target = new THREE.Vector3(0.6, 0, s.moth && s.moth.y < 40 ? -1.4 : 0.2); dist = 39;
    }
    else if (s?.phase === "lost") { target = P(880, 600); dist = 36; }
    // A small crew on an ordinary stop: closer in, leaning toward where they are (design §3.1).
    else if (s && (s.phase === "stop" || s.phase === "launch") && s.crew.length <= 3) {
      dist = s.crew.length <= 2 ? 27 : 29;
      let cx = 0, cz = 0;
      for (const c of s.crew) { cx += X(c.x); cz += Z(c.y); }
      cx /= s.crew.length; cz /= s.crew.length;
      target.x += THREE.MathUtils.clamp((cx - target.x) * 0.35, -1.2, 1.2);
      target.z += THREE.MathUtils.clamp((cz - target.z) * 0.35, -1.6, 1.2);
    }
    // A short push-in for big moments (never during a tell).
    const tell = !!s?.moth?.attack && s.moth.attack.stage === "tell";
    const want = this.push.until > this.time && !tell ? 1 : 0;
    this.push.k = snap ? want : damp(this.push.k, want, want ? 3 : 1.5, dt);
    const pk = smooth(this.push.k) * this.push.amount;
    target.lerp(this.push.focus, pk * 0.22);
    dist -= pk * 3;
    this.camTarget.lerp(target, snap ? 1 : 1 - Math.exp(-dt * 2.2));
    this.camDist = snap ? dist : damp(this.camDist, dist, 2.2, dt);
    const pitch = THREE.MathUtils.degToRad(56);
    const c = this.camera, tg = this.camTarget;
    c.position.set(tg.x + Math.sin(this.time * 0.21) * 0.25, tg.y + Math.sin(pitch) * this.camDist, tg.z + Math.cos(pitch) * this.camDist);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.2);
    if (this.shakeAmt > 0) {
      const a = this.shakeAmt * this.shakeAmt;
      c.position.x += (Math.random() - 0.5) * a * 1.2;
      c.position.z += (Math.random() - 0.5) * a * 1.2;
    }
    c.lookAt(tg);
    // Shopping: the whole picture slides left (the ship keeps its straight-on look) so the shelf on
    // the right never covers the ship.
    const shift = s?.phase === "shop" || s?.phase === "port" ? 470 : 0;
    this.lens = snap ? shift : damp(this.lens, shift, 3, dt);
    if (Math.abs(this.lens - shift) < 0.5) this.lens = shift;
    if (this.canvas) this.canvas.style.transform = this.lens ? `translateX(${-this.lens.toFixed(1)}px)` : "";
  }
}

export { PART_SLOTS };
