// The TV frame: the first stop of a first run. A dead moon, the two-room wreck, one lamp,
// something chewing the hull from the dark, and a pulse running up the spine.
import {
  Application, BlurFilter, Container, FillGradient, Graphics, Rectangle, RenderTexture, Sprite, Text, Texture, TilingSprite,
} from "pixi.js";
import { bake, Crew, Gnawer } from "./actors";
import { circle, clamp, easeOutBack, ellipse, lerp, noise1, rng, smooth } from "./geom";
import { createLightFilter } from "./light";
import { parts, SHIP, shipLayers } from "./ship";
import { drawShapes, Shape, Style } from "./styles";
import { cone, glowDot, noise, paperGrain, softLight, sphereRim, sphereShade, vignette } from "./textures";

const W = 1920, H = 1080, LOOP = 12;

const SPARK = { hit: 0xffc94d, tune: 0x6ff7d2, dodge: 0x9ab8ff, repair: 0xff8a4d };

interface Spark { x0: number; y0: number; t0: number; color: number; s: Sprite; light: Sprite; }
interface Pop { t0: number; x: number; y: number; txt: Text; }

export function makeText(style: Style, str: string, size: number, fill: number, strokeW = 0, stroke = style.num.stroke) {
  return new Text({
    text: str,
    style: {
      fontFamily: style.font, fontWeight: style.fontWeight, fontSize: size, fill,
      stroke: strokeW > 0 ? { color: stroke, width: strokeW, join: "round" } : undefined,
      letterSpacing: style.id === "ink" ? 1 : 0,
    },
    resolution: 2,
  });
}

export class TVScene {
  root = new Container();
  private lightRT: RenderTexture;
  private lightScene = new Container();
  private filter;
  private stars: { s: Sprite; depth: number; tw: number }[] = [];
  private nebula: TilingSprite;
  private moonSpin: Container;
  private devourer = new Graphics();
  private devourerGlow = new Graphics();
  private dust = new Graphics();
  private dustPts: { x: number; y: number; v: number }[] = [];
  private world = new Container();
  private lightWorld = new Container();
  private lit = new Container();
  private emissive = new Container();
  private gunBarrel: Container;
  private crank: Container;
  private needle: Container;
  private pod: Container;
  private dad: Crew;
  private mia: Crew;
  private gnawer: Gnawer;
  private flames = new Graphics();
  private tracers = new Graphics();
  private railDot: Sprite;
  private coreGlow: Sprite;
  private bulbGlow: Sprite;
  private muzzle: Sprite;
  private socketFlash: Sprite[] = [];
  private L: Record<string, Sprite> = {};
  private sparks: Spark[] = [];
  private pops: Pop[] = [];
  private hud: Hud;
  private lastLoop = -1;
  private fired = new Set<string>();
  private gunAngle = -Math.PI / 2;
  private miaPos = { x: 806, y: 808 };

  constructor(private app: Application, private style: Style) {
    const r = this.app.renderer;
    const S = style;

    // ---------- Space ----------
    const bg = new Graphics().rect(0, 0, W, H).fill(new FillGradient({
      type: "linear", start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: "local",
      colorStops: [{ offset: 0, color: S.space.top }, { offset: 1, color: S.space.bottom }],
    }));
    this.nebula = new TilingSprite({ texture: noise("neb", 256, 3, 5, 11, 1.6), width: W, height: H });
    this.nebula.tileScale.set(3.2);
    this.nebula.tint = S.space.nebula;
    this.nebula.alpha = S.space.nebulaAlpha;
    this.nebula.blendMode = "add";
    const starTex = this.starTexture();
    const starLayer = new Container();
    const rr = rng(5);
    for (let i = 0; i < 260; i++) {
      const depth = rr() < 0.6 ? 0 : rr() < 0.75 ? 1 : 2;
      const s = new Sprite(starTex);
      s.anchor.set(0.5);
      const size = [5, 8, 12][depth] * (0.7 + rr() * 0.6) * (S.id === "diorama" ? 1.4 : 1);
      s.width = s.height = size;
      s.position.set(rr() * W, rr() * H);
      s.tint = S.space.star;
      if (S.id === "diorama") s.blendMode = "add";
      starLayer.addChild(s);
      this.stars.push({ s, depth, tw: rr() * 10 });
    }
    for (let i = 0; i < 26; i++) this.dustPts.push({ x: rr() * W, y: rr() * H, v: 260 + rr() * 380 });

    // ---------- Moon (slowly turning, lit from the top left) ----------
    const moon = new Container();
    moon.position.set(1665, 905);
    const R = 430;
    const moonShapes: Shape[] = [{ poly: circle(0, 0, R, 120), mat: "moon", flat: S.id !== "diorama" }];
    const mr = rng(9);
    for (let i = 0; i < 30; i++) {
      const a = mr() * Math.PI * 2, d = Math.sqrt(mr()) * (R - 50);
      const cr = 10 + mr() * mr() * 70;
      const x = Math.cos(a) * d, y = Math.sin(a) * d;
      moonShapes.push({ poly: ellipse(x - cr * 0.12, y - cr * 0.12, cr * 1.05, cr * 0.98, 30), mat: "moonLight", noEdge: true, flat: true });
      moonShapes.push({ poly: ellipse(x, y, cr, cr * 0.92, 30), mat: "moonDark", flat: S.id !== "diorama", noEdge: S.id === "diorama" });
    }
    this.moonSpin = bake(r, S, moonShapes, 77);
    const shade = new Sprite(sphereShade());
    shade.anchor.set(0.5); shade.width = shade.height = R * 2 + 4; shade.blendMode = "multiply";
    const rim = new Sprite(sphereRim());
    rim.anchor.set(0.5); rim.width = rim.height = R * 2 + 30; rim.blendMode = "add"; rim.alpha = 0.35; rim.tint = 0xfff1d6;
    moon.addChild(this.moonSpin, shade, rim);

    // ---------- Devourer edge ----------
    this.devourer.filters = [new BlurFilter({ strength: 18, quality: 4 })];
    this.devourerGlow.filters = [new BlurFilter({ strength: 40, quality: 4 })];

    // ---------- Ship (baked once) ----------
    const shipArt = new Container();
    for (const [i, layer] of shipLayers().entries()) shipArt.addChild(drawShapes(S, layer, { seed: 1000 + i * 97 }));
    const shipTex = r.generateTexture({ target: shipArt, frame: new Rectangle(0, 0, W, H), resolution: 1.5 });
    shipArt.destroy({ children: true });
    const shipSprite = new Sprite(shipTex);
    const shipSkin = new Container();
    const grime = new TilingSprite({ texture: noise("grime", 256, 9, 4, 23, 1.8), width: W, height: H });
    grime.tileScale.set(S.id === "paper" ? 0.9 : 1.6);
    grime.blendMode = "multiply";
    grime.alpha = S.id === "diorama" ? 0.42 : S.id === "paper" ? 0.22 : 0.3;
    grime.tint = S.id === "ink" ? 0xd8c7a8 : 0xffffff;
    const skinMask = new Sprite(shipTex);
    grime.mask = skinMask;
    shipSkin.addChild(shipSprite, grime, skinMask);

    const gunBase = bake(r, S, parts.gunBase(), 3);
    gunBase.position.set(SHIP.gun.x, SHIP.gun.y);
    this.gunBarrel = bake(r, S, parts.gunBarrel(), 4);
    this.gunBarrel.position.set(SHIP.gun.x, SHIP.gun.y);
    this.crank = bake(r, S, parts.crankWheel(), 5);
    this.crank.position.set(SHIP.crank.x, SHIP.crank.y);
    this.needle = bake(r, S, parts.needle(), 6);
    this.needle.position.set(SHIP.gauge.x, SHIP.gauge.y + 6);
    this.pod = bake(r, S, parts.pod(), 7);

    this.dad = new Crew(r, S, { suit: "suitA", helmet: "square", scarf: false, antenna: true, ring: 0xffa040 }, 200);
    this.mia = new Crew(r, S, { suit: "suitB", helmet: "round", scarf: true, antenna: false, ring: 0x3fe0c6 }, 300);
    this.dad.root.position.set(SHIP.helm.x, SHIP.helm.y + 18);
    this.dad.setFacing("up");
    this.gnawer = new Gnawer(r, S);
    this.gnawer.root.scale.set(1.3);
    this.gnawer.eyes.scale.set(1.3);

    this.lit.addChild(this.pod, shipSkin, this.crank, this.needle, this.dad.ring, this.mia.ring,
      this.dad.root, this.mia.root, this.gunBarrel, gunBase, this.gnawer.root);

    // ---------- Light map ----------
    this.lightRT = RenderTexture.create({ width: W, height: H, resolution: 0.5 });
    this.lightScene.addChild(new Graphics().rect(0, 0, W, H).fill(S.ambient), this.lightWorld);
    const L = (name: string, tex: Texture, x: number, y: number, size: number, tint: number, alpha = 1) => {
      const s = new Sprite(tex);
      s.anchor.set(tex === cone() ? 0 : 0.5, 0.5);
      s.position.set(x, y);
      if (tex === cone()) s.scale.set(size / 512); else s.width = s.height = size;
      s.tint = tint; s.alpha = alpha; s.blendMode = "add";
      this.lightWorld.addChild(s);
      this.L[name] = s;
      return s;
    };
    L("cockpit", softLight(), SHIP.cockpitLight.x, SHIP.cockpitLight.y, 440, 0xffd49a, 0.75);
    L("console", softLight(), 880, 272, 260, 0x7fe8ff, 0.8);
    L("gunbox", softLight(), 811, 395, 140, 0x7fe8ff, 0.6);
    L("bulb", softLight(), SHIP.bulb.x, SHIP.bulb.y, 640, 0xffc070, 1);
    L("crank", softLight(), 770, 790, 300, 0xffb060, 0.35);
    L("core", softLight(), SHIP.core.x, SHIP.core.y, 470, 0x6ff2ff, 0.9);
    L("flood", cone(), SHIP.flood.x + 8, SHIP.flood.y, 600, 0xfff0d0, 0.95).rotation = -0.42;
    L("nose", cone(), SHIP.gun.x, SHIP.gun.y - 8, 620, 0xfff3dc, 0.9).rotation = -Math.PI / 2;
    L("exL", softLight(), SHIP.nozzles[0].x, SHIP.nozzles[0].y + 20, 300, 0xff8a3a, 0.8);
    L("exR", softLight(), SHIP.nozzles[1].x, SHIP.nozzles[1].y + 16, 220, 0xff8a3a, 0.7);
    L("muzzle", softLight(), SHIP.gun.x, SHIP.gun.y, 320, 0xffd27a, 0);
    L("rim", softLight(), 1160, 760, 900, 0x5a6a9a, 0.12); // faint moonlight on the right side
    this.filter = createLightFilter(this.lightRT);
    this.lit.filters = [this.filter];

    // ---------- Emissive things (unlit, additive) ----------
    const glow = glowDot();
    const E = (x: number, y: number, size: number, tint: number, alpha = 1) => {
      const s = new Sprite(glow); s.anchor.set(0.5); s.position.set(x, y); s.width = s.height = size;
      s.tint = tint; s.alpha = alpha; s.blendMode = "add"; this.emissive.addChild(s); return s;
    };
    E(852, 272, 60, 0x66f2d8, 0.8); E(880, 268, 60, 0xffb85c, 0.8); E(908, 272, 60, 0x66f2d8, 0.8);
    E(811, 395, 46, 0x66f2d8, 0.7);
    this.coreGlow = E(SHIP.core.x, SHIP.core.y, 170, 0x86f4ff, 0.9);
    E(SHIP.core.x, SHIP.core.y, 60, 0xffffff, 0.6);
    this.bulbGlow = E(SHIP.bulb.x, SHIP.bulb.y, 70, 0xffd090, 0.9);
    E(SHIP.flood.x + 4, SHIP.flood.y, 50, 0xfff0d0, 0.8);
    for (const y of SHIP.sockets) this.socketFlash.push(E(SHIP.cx, y, 90, 0x86f4ff, 0));
    this.railDot = E(SHIP.cx, SHIP.railBottom, 70, 0xb8fbff, 0);
    this.muzzle = E(SHIP.gun.x, SHIP.gun.y, 80, 0xffe2a0, 0);
    this.emissive.addChild(this.flames, this.tracers, this.gnawer.eyes);
    this.tracers.blendMode = "add";
    this.flames.blendMode = "add";

    // ---------- HUD ----------
    this.hud = new Hud(this.app, S);

    // ---------- Overlays ----------
    const over = new Container();
    if (S.grain > 0) {
      const grain = new TilingSprite({ texture: paperGrain(), width: W, height: H });
      grain.blendMode = "multiply"; grain.alpha = S.grain;
      over.addChild(grain);
    }
    const vig = new Sprite(vignette()); vig.width = W; vig.height = H; vig.blendMode = "multiply"; vig.alpha = 0.9;
    over.addChild(vig);

    this.dust.alpha = 0.35;
    // Camera: close on the ship, like a table-top view. Lights share the same transform.
    for (const c of [this.world, this.lightWorld]) { c.pivot.set(900, 520); c.position.set(960, 468); c.scale.set(1.1); }
    this.world.addChild(this.lit, this.emissive);
    this.root.addChild(bg, this.nebula, starLayer, moon, this.dust, this.devourerGlow, this.devourer, this.world, over, this.hud.root);
  }

  private starTexture(): Texture {
    const S = this.style;
    if (S.id === "diorama") return glowDot();
    const g = new Graphics();
    if (S.id === "paper") {
      const p: number[] = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? 9 : 22; p.push(32 + Math.cos(a) * rad, 32 + Math.sin(a) * rad); }
      g.poly(p).fill(0xffffff);
    } else {
      g.poly([32, 4, 37, 27, 60, 32, 37, 37, 32, 60, 27, 37, 4, 32, 27, 27]).fill(0xffffff);
    }
    g.rect(0, 0, 64, 64).fill({ color: 0, alpha: 0.001 });
    return this.app.renderer.generateTexture({ target: g, resolution: 1 });
  }

  /** Where the 1920x1080 frame sits on screen, so the light map lines up with the lit layer. */
  setMap(x: number, y: number, w: number, h: number) {
    const u = this.filter.resources.lightUniforms.uniforms.uMap as Float32Array;
    u[0] = x; u[1] = y; u[2] = w; u[3] = h;
  }

  private spark(x: number, y: number, color: number, t: number, label: string) {
    const s = new Sprite(glowDot()); s.anchor.set(0.5); s.width = s.height = 34; s.tint = color; s.blendMode = "add";
    const light = new Sprite(softLight()); light.anchor.set(0.5); light.width = light.height = 120; light.tint = color; light.blendMode = "add";
    this.emissive.addChild(s); this.lightWorld.addChild(light);
    this.sparks.push({ x0: x, y0: y, t0: t, color, s, light });
    const txt = makeText(this.style, label, 30, color, 5, this.style.id === "paper" ? 0x1d2440 : this.style.num.stroke);
    txt.anchor.set(0.5);
    this.world.addChild(txt);
    txt.blendMode = "normal";
    this.pops.push({ t0: t, x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 20, txt });
  }

  update(t: number, dt: number) {
    const S = this.style;
    const tl = t % LOOP;
    const loop = Math.floor(t / LOOP);
    if (loop !== this.lastLoop) { this.lastLoop = loop; this.fired.clear(); }
    const once = (key: string, at: number, fn: () => void) => { if (tl >= at && !this.fired.has(key)) { this.fired.add(key); fn(); } };

    // Space drifts down past the ship.
    for (const st of this.stars) {
      st.s.y += [14, 30, 60][st.depth] * dt;
      if (st.s.y > H + 10) { st.s.y = -10; st.s.x = Math.random() * W; }
    }
    this.nebula.tilePosition.y += 6 * dt;
    const g = this.dust; g.clear();
    for (const d of this.dustPts) {
      d.y += d.v * dt; if (d.y > H + 40) { d.y = -40; d.x = Math.random() * W; }
      g.moveTo(d.x, d.y).lineTo(d.x, d.y + d.v * 0.06);
    }
    g.stroke({ width: 1.5, color: S.space.star, alpha: 0.6 });
    this.moonSpin.rotation = t * 0.006;

    // The Devourer: a ragged dark edge that breathes, stars dying near it.
    const edge = (y: number) => 150 + noise1(y * 0.006 + t * 0.15, 3) * 120 + Math.sin(y * 0.02 + t * 0.7) * 14 + Math.sin(t * 0.4) * 10;
    const dv = this.devourer; dv.clear();
    dv.moveTo(-60, -60);
    for (let y = -60; y <= H + 60; y += 20) dv.lineTo(edge(y), y);
    dv.lineTo(-60, H + 60).closePath().fill(S.devourer);
    const dg = this.devourerGlow; dg.clear();
    dg.moveTo(-60, -60);
    for (let y = -60; y <= H + 60; y += 30) dg.lineTo(edge(y) + 70, y);
    dg.lineTo(-60, H + 60).closePath().fill({ color: S.ui.warn, alpha: 0.16 });
    for (const st of this.stars) {
      const e = edge(st.s.y);
      const near = smooth((st.s.x - e) / 160);
      st.s.alpha = near * (0.65 + Math.sin(t * 2 + st.tw) * 0.35);
    }

    // ---------- Timeline ----------
    // Floodlight: steady, then the "tap tap" flicker, then on.
    const flickering = tl > 3.0 && tl < 4.3;
    const fl = flickering ? (noise1(t * 22, 5) > 0.5 ? 0.9 : 0.08) : 0.95;
    this.L.flood.alpha = fl;
    const bulb = 0.9 + noise1(t * 3, 8) * 0.1 - (noise1(t * 0.7, 2) > 0.93 ? 0.5 : 0);
    this.L.bulb.alpha = bulb; this.bulbGlow.alpha = bulb;
    this.L.cockpit.alpha = 0.7 + noise1(t * 2, 4) * 0.1;

    // Creature path
    const gn = this.gnawer;
    const far = { x: 1360, y: 96 }, near = { x: 1182, y: 214 }, grip = { x: 1046, y: 336 };
    let gx: number, gy: number, moving = 0;
    if (tl < 3.2) { const k = smooth(tl / 3.2); gx = lerp(far.x, near.x, k); gy = lerp(far.y, near.y, k); moving = 0.4; }
    else if (tl < 4.2) { gx = near.x; gy = near.y; moving = 0; }
    else if (tl < 6.0) { const k = smooth((tl - 4.2) / 1.8); gx = lerp(near.x, grip.x, k); gy = lerp(near.y, grip.y, k); moving = 1; }
    else if (tl < 8.6) { gx = grip.x + Math.sin(t * 9) * 1.5; gy = grip.y; moving = 0.15; }
    else if (tl < 10) { const k = smooth((tl - 8.6) / 1.4); gx = lerp(grip.x, far.x, k); gy = lerp(grip.y, far.y, k); moving = 1.6; }
    else { gx = far.x + Math.sin(t) * 8; gy = far.y; moving = 0.2; }
    const prev = gn.root.position.clone();
    gn.root.position.set(gx, gy);
    const vx = gx - prev.x, vy = gy - prev.y;
    if (Math.hypot(vx, vy) > 0.3) {
      const want = tl >= 8.6 && tl < 10 ? Math.atan2(-vy, -vx) : Math.atan2(vy, vx);
      gn.heading += (Math.atan2(Math.sin(want - gn.heading), Math.cos(want - gn.heading))) * Math.min(1, dt * 6);
    } else if (tl >= 6 && tl < 8.6) {
      const want = Math.atan2(310 - gy, 1000 - gx);
      gn.heading += (Math.atan2(Math.sin(want - gn.heading), Math.cos(want - gn.heading))) * Math.min(1, dt * 6);
    }
    gn.moving = moving;
    gn.hurt = Math.max(0, gn.hurt - dt * 3);
    gn.update(t);

    // Mia: crank, run to the gun, shoot, run back.
    const crankSpot = { x: 806, y: 808 };
    const path = [crankSpot, { x: 828, y: 700 }, { x: 870, y: 560 }, { x: 880, y: 488 }, { x: 842, y: 456 }, { x: 814, y: 440 }];
    const along = (k: number) => {
      const n = path.length - 1, f = clamp(k) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
      return { x: lerp(path[i].x, path[i + 1].x, u), y: lerp(path[i].y, path[i + 1].y, u) };
    };
    const mia = this.mia;
    let mpos: { x: number; y: number };
    mia.walking = false; mia.working = 0;
    if (tl < 4.2) { mpos = crankSpot; mia.working = 1; mia.setFacing("left"); }
    else if (tl < 5.8) { mpos = along(smooth((tl - 4.2) / 1.6)); mia.walking = true; }
    else if (tl < 9.6) { mpos = path[path.length - 1]; mia.setFacing("up"); mia.working = tl > 6.1 && tl < 8.5 ? 1 : 0; }
    else if (tl < 11.4) { mpos = along(1 - smooth((tl - 9.6) / 1.8)); mia.walking = true; }
    else { mpos = crankSpot; mia.working = 1; mia.setFacing("left"); }
    if (mia.walking) {
      const dx = mpos.x - this.miaPos.x, dy = mpos.y - this.miaPos.y;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) mia.setFacing(dx > 0 ? "right" : "left");
      else if (Math.abs(dy) > 0.1) mia.setFacing(dy < 0 ? "up" : "down");
    }
    this.miaPos = { ...mpos };
    mia.root.position.set(mpos.x, mpos.y);
    mia.ring.position.set(mpos.x, mpos.y);
    mia.update(t, dt);
    this.crank.rotation += (mia.working && tl < 4.2 || tl > 11.4 ? 5 : 0) * dt;
    this.needle.rotation = -0.9 + (tl < 1 ? tl : 1) * 0.9 + Math.sin(t * 5) * 0.06 + (tl > 4.2 && tl < 11.4 ? -0.6 * smooth((tl - 4.2) / 3) : 0);

    // Dad at the helm, swaying with the steering; a dodge at 3.6.
    const dad = this.dad;
    const lean = Math.sin(t * 0.9) * 3 + (tl > 3.5 && tl < 4.1 ? Math.sin((tl - 3.5) * Math.PI / 0.6) * 10 : 0);
    dad.root.position.set(SHIP.helm.x + lean, SHIP.helm.y + 18);
    dad.ring.position.copyFrom(dad.root.position);
    dad.working = 0;
    dad.update(t, dt);

    // The pod drifts ahead in the nose lamp's light.
    this.pod.position.set(960 + Math.sin(t * 0.4) * 10, 100 + Math.sin(t * 0.3) * 6);
    this.pod.rotation = 0.35 + Math.sin(t * 0.25) * 0.15;

    // Gun: idle sweep, or tracking the creature while Mia is on it.
    const aiming = tl > 5.8 && tl < 9.6;
    const targetAngle = aiming ? Math.atan2(gy - SHIP.gun.y, gx - SHIP.gun.x) : -Math.PI / 2 + Math.sin(t * 0.5) * 0.25;
    this.gunAngle += Math.atan2(Math.sin(targetAngle - this.gunAngle), Math.cos(targetAngle - this.gunAngle)) * Math.min(1, dt * 7);
    this.gunBarrel.rotation = this.gunAngle + Math.PI / 2;
    const tipX = SHIP.gun.x + Math.cos(this.gunAngle) * 56, tipY = SHIP.gun.y + Math.sin(this.gunAngle) * 56;
    this.tracers.clear();
    let flash = 0;
    if (tl > 6.2 && tl < 8.4) {
      const shot = (tl - 6.2) % 0.2;
      if (shot < 0.07) {
        flash = 1 - shot / 0.07;
        const jx = (noise1(t * 40, 1) - 0.5) * 18, jy = (noise1(t * 40, 2) - 0.5) * 18;
        this.tracers.moveTo(tipX, tipY).lineTo(gx + jx, gy + jy).stroke({ width: 4, color: 0xffd27a, alpha: 0.9 * flash });
        this.tracers.moveTo(tipX, tipY).lineTo(gx + jx, gy + jy).stroke({ width: 12, color: 0xff9a3a, alpha: 0.25 * flash });
        gn.hurt = 1;
      }
    }
    this.muzzle.position.set(tipX, tipY); this.muzzle.alpha = flash;
    this.L.muzzle.position.set(tipX, tipY); this.L.muzzle.alpha = flash * 0.9;

    // Sparks: Tune from the crank, a Dodge from the helm, Hits from the gun.
    once("tune1", 1.0, () => this.spark(SHIP.crank.x, SHIP.crank.y - 30, SPARK.tune, t, "+6"));
    once("tune2", 2.4, () => this.spark(SHIP.crank.x, SHIP.crank.y - 30, SPARK.tune, t, "+6"));
    once("dodge", 3.8, () => this.spark(SHIP.helm.x, SHIP.helm.y - 30, SPARK.dodge, t, "+6"));
    for (let i = 0; i < 6; i++) once(`hit${i}`, 6.4 + i * 0.36, () => this.spark(grip.x, grip.y, SPARK.hit, t, "+2"));
    once("tune3", 11.6, () => this.spark(SHIP.crank.x, SHIP.crank.y - 30, SPARK.tune, t, "+6"));

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      const k = (t - sp.t0) / 0.9;
      if (k >= 1) { sp.s.destroy(); sp.light.destroy(); this.sparks.splice(i, 1); continue; }
      const e = smooth(k);
      const cx = lerp(sp.x0, SHIP.core.x, e) + Math.sin(k * Math.PI) * (sp.x0 < SHIP.core.x ? -60 : 60);
      const cy = lerp(sp.y0, SHIP.core.y, e) - Math.sin(k * Math.PI) * 40;
      sp.s.position.set(cx, cy); sp.light.position.set(cx, cy);
      sp.s.alpha = 1 - smooth((k - 0.85) / 0.15);
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      const k = (t - p.t0) / 1.1;
      if (k >= 1) { p.txt.destroy(); this.pops.splice(i, 1); continue; }
      p.txt.position.set(p.x, p.y - 30 - k * 46);
      p.txt.alpha = 1 - smooth((k - 0.6) / 0.4);
      p.txt.scale.set(0.6 + easeOutBack(Math.min(1, k * 4)) * 0.4);
    }

    // Pulses: the rail lights from the Core up to the cockpit, sockets flash, numbers land.
    const pulses = [{ at: 3.0, c: 14, m: 3, from: 0 }, { at: 9.0, c: 38, m: 4, from: 42 }];
    let railK = -1, coreBoost = 0;
    for (const p of pulses) {
      const tp = tl - p.at;
      if (tp >= 0 && tp < 0.6) railK = tp / 0.6;
      if (tp >= 0 && tp < 0.7) coreBoost = Math.max(coreBoost, 1 - tp / 0.7);
    }
    this.railDot.alpha = railK >= 0 ? 1 : 0;
    if (railK >= 0) this.railDot.y = lerp(SHIP.railBottom, SHIP.railTop, smooth(railK));
    this.socketFlash.forEach((s, i) => {
      const d = Math.abs(this.railDot.y - SHIP.sockets[i]);
      s.alpha = railK >= 0 ? Math.max(0, 1 - d / 50) : Math.max(0, s.alpha - dt * 3);
    });
    const charge = tl < 3.9 ? 0 : tl < 9.9 ? 42 : 194;
    const ready = tl > 10.2;
    this.coreGlow.alpha = 0.75 + coreBoost * 0.6 + (ready ? 0.25 + Math.sin(t * 6) * 0.15 : 0);
    this.coreGlow.width = this.coreGlow.height = 170 + coreBoost * 90 + (ready ? 30 : 0);
    this.L.core.alpha = 0.85 + coreBoost * 0.6 + (ready ? 0.3 : 0);

    // Engine flames
    const fg = this.flames; fg.clear();
    SHIP.nozzles.forEach((n, i) => {
      const w = i === 0 ? 22 : 15, len = (i === 0 ? 58 : 40) * (0.85 + noise1(t * 14 + i * 9, 3) * 0.3);
      fg.poly([n.x - w, n.y - 2, n.x + w, n.y - 2, n.x + 3, n.y + len, n.x - 3, n.y + len]).fill({ color: 0xff7a2a, alpha: 0.75 });
      fg.poly([n.x - w * 0.5, n.y, n.x + w * 0.5, n.y, n.x, n.y + len * 0.6]).fill({ color: 0xffe2a0, alpha: 0.9 });
    });
    this.L.exL.alpha = 0.7 + noise1(t * 12, 1) * 0.2;
    this.L.exR.alpha = 0.6 + noise1(t * 12, 2) * 0.2;

    this.hud.update(t, tl, pulses, charge, ready);

    // Render the light map for this frame.
    this.app.renderer.render({ container: this.lightScene, target: this.lightRT, clear: true });
  }

  destroy() {
    this.root.destroy({ children: true });
    this.lightScene.destroy({ children: true });
    this.lightRT.destroy(true);
  }
}

/** Bottom bar: Devourer timer, the spine bar (always left to right), the pulse readout and the Charge gauge. */
class Hud {
  root = new Container();
  private ring = new Graphics();
  private gauge = new Graphics();
  private gaugeGlow = new Graphics();
  private sockets: Container[] = [];
  private sockGlow: Sprite[] = [];
  private cTxt: Text; private xTxt: Text; private mTxt: Text; private eTxt: Text; private rTxt: Text; private rGlow: Text;
  private gTxt: Text;
  private shown = 0;

  constructor(app: Application, private S: Style) {
    const s = S;
    const y = 1010;
    const plate = new Graphics();
    const px = 500, pw = 920, py = 966, ph = 88;
    if (s.id === "diorama") {
      plate.roundRect(px, py, pw, ph, 26).fill({ color: s.ui.plate, alpha: s.ui.plateAlpha });
      plate.roundRect(px, py, pw, ph, 26).stroke({ width: 2, color: s.ui.edge, alpha: 0.28 });
      plate.roundRect(px + 4, py + 3, pw - 8, 2, 1).fill({ color: 0xffffff, alpha: 0.08 });
      this.root.addChild(plate);
    } else {
      const art = drawShapes(s, [{ poly: roundRectPoly(px, py, pw, ph, s.id === "paper" ? 18 : 10), mat: "trim", lift: s.id === "paper" ? 1.2 : 0, flat: true }], { seed: 55 });
      if (s.id === "ink") {
        plate.roundRect(px, py, pw, ph, 10).fill({ color: s.ui.plate, alpha: s.ui.plateAlpha });
        plate.roundRect(px + 6, py + 6, pw - 12, ph - 12, 6).stroke({ width: 1.5, color: s.ui.edge, alpha: 0.6 });
        plate.roundRect(px, py, pw, ph, 10).stroke({ width: 3, color: s.ui.edge, alpha: 0.9 });
        this.root.addChild(plate);
      } else {
        this.root.addChild(art);
      }
    }

    // Devourer timer
    this.ring.position.set(560, y);
    this.root.addChild(this.ring);

    // Spine bar sockets
    const glow = glowDot();
    for (let i = 0; i < 2; i++) {
      const x = 636 + i * 74;
      const sg = new Sprite(glow); sg.anchor.set(0.5); sg.position.set(x, y); sg.width = sg.height = 130; sg.tint = s.ui.accent; sg.alpha = 0; sg.blendMode = "add";
      this.sockGlow.push(sg);
      const sock = new Container();
      const box = drawShapes(s, [{ poly: roundRectPoly(-29, -29, 58, 58, 13), mat: s.id === "paper" ? "floorGap" : "metalDark", lift: s.id === "paper" ? 0.6 : 0, flat: s.id !== "diorama" }], { seed: 60 + i });
      sock.addChild(box);
      if (i === 0) { const m = bake(app.renderer, s, parts.module(), 61); m.scale.set(0.95); m.position.set(-2, 3); sock.addChild(m); }
      sock.position.set(x, y);
      this.sockets.push(sock);
      this.root.addChild(sg, sock);
    }
    const div = new Graphics().rect(766, 980, 2, 60).fill({ color: s.id === "paper" ? s.ui.edge : s.ui.edge, alpha: 0.35 });
    this.root.addChild(div);

    // Readout
    const paper = s.id === "paper";
    const main = paper ? 0x24305a : s.num.fill;
    const sw = paper ? 0 : s.num.strokeWidth;
    this.cTxt = makeText(s, "14", 58, main, sw);
    this.xTxt = makeText(s, "×", 46, s.ui.dim, sw);
    this.mTxt = makeText(s, "3", 58, paper ? s.ui.accent : s.ui.accent, sw);
    this.eTxt = makeText(s, "=", 46, s.ui.dim, sw);
    this.rTxt = makeText(s, "42", 70, paper ? s.ui.accent : s.num.fill, paper ? 0 : s.num.strokeWidth + 1);
    this.rGlow = makeText(s, "42", 70, s.num.glow, 0);
    this.rGlow.filters = [new BlurFilter({ strength: 14, quality: 4 })];
    this.rGlow.blendMode = "add";
    for (const tx of [this.cTxt, this.xTxt, this.mTxt, this.eTxt, this.rTxt, this.rGlow]) { tx.anchor.set(0.5); tx.y = y - (s.id === "ink" ? 0 : 3); }
    this.cTxt.x = 830; this.xTxt.x = 890; this.mTxt.x = 942; this.eTxt.x = 996; this.rTxt.x = 1072; this.rGlow.x = 1072;
    if (!paper) this.root.addChild(this.rGlow);
    this.root.addChild(this.cTxt, this.xTxt, this.mTxt, this.eTxt, this.rTxt);

    // Gauge
    this.gTxt = makeText(s, "0 / 150", 26, paper ? 0x24305a : s.num.fill, paper ? 0 : 3);
    this.gTxt.anchor.set(1, 0.5); this.gTxt.position.set(1388, 993);
    this.gaugeGlow.blendMode = "add";
    this.root.addChild(this.gaugeGlow, this.gauge, this.gTxt);

    // Room code, top right, small.
    const code = makeText(s, "K7QX", 30, s.id === "paper" ? 0xf3ead6 : s.ui.dim, s.id === "paper" ? 0 : 3);
    code.anchor.set(1, 0); code.position.set(1880, 30); code.alpha = 0.8;
    this.root.addChild(code);
  }

  update(t: number, tl: number, pulses: { at: number; c: number; m: number; from: number }[], charge: number, ready: boolean) {
    const s = this.S;
    // Devourer timer: 75 s, about a third gone in this loop.
    const frac = 0.3 + (tl / 12) * 0.35;
    const r = this.ring; r.clear();
    r.circle(0, 0, 25).fill({ color: s.id === "paper" ? 0x24305a : 0x000000, alpha: s.id === "paper" ? 0.15 : 0.45 });
    r.moveTo(0, 0).arc(0, 0, 25, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2).closePath().fill({ color: s.ui.warn, alpha: 0.85 });
    r.circle(0, 0, 25).stroke({ width: 2.5, color: s.id === "paper" ? 0x24305a : s.ui.edge, alpha: 0.7 });
    r.circle(0, 0, 9).fill(s.devourer);

    // Readout
    let active: { at: number; c: number; m: number; from: number } | null = null;
    for (const p of pulses) if (tl >= p.at && tl < p.at + 3.2) active = p;
    const showC = active ? smooth((tl - active.at) / 0.12) : 0;
    const showM = active ? smooth((tl - active.at - 0.3) / 0.12) : 0;
    const showR = active ? clamp((tl - active.at - 0.55) / 0.4) : 0;
    const fade = active ? 1 - smooth((tl - active.at - 2.7) / 0.5) : 0;
    if (active) {
      this.cTxt.text = String(active.c);
      this.mTxt.text = String(active.m);
      const total = active.c * active.m;
      const val = Math.round(total * smooth(showR));
      this.rTxt.text = String(val); this.rGlow.text = String(val);
    }
    const pop = (tx: Text, k: number, base = 1) => { tx.alpha = Math.min(k, fade) ; tx.scale.set(base * (0.6 + easeOutBack(k) * 0.4)); };
    pop(this.cTxt, showC); pop(this.xTxt, showM); pop(this.mTxt, showM); pop(this.eTxt, showR > 0 ? 1 : 0);
    const big = active ? 1 + Math.max(0, 0.35 - Math.abs(tl - active.at - 0.95)) * 0.9 : 1;
    pop(this.rTxt, showR > 0 ? 1 : 0, big);
    this.rGlow.alpha = Math.min(showR, fade) * 0.9; this.rGlow.scale.copyFrom(this.rTxt.scale);
    // Idle: dim placeholder dots when no pulse is showing.
    if (!active) { this.cTxt.alpha = this.xTxt.alpha = this.mTxt.alpha = this.eTxt.alpha = this.rTxt.alpha = 0; }

    // Sockets flash left to right during a pulse.
    this.sockGlow.forEach((g, i) => {
      const k = active ? tl - active.at - 0.08 - i * 0.16 : 9;
      g.alpha = k >= 0 && k < 0.5 ? 1 - k / 0.5 : 0;
      this.sockets[i].scale.set(1 + (k >= 0 && k < 0.3 ? Math.sin((k / 0.3) * Math.PI) * 0.12 : 0));
    });

    // Gauge
    const target = 150;
    if (charge > this.shown) this.shown = Math.min(charge, this.shown + (charge - this.shown) * 0.12 + 0.6);
    if (charge < this.shown) this.shown = charge;
    const gx = 1150, gw = 238, gy = 1022, gh = 16;
    const f = clamp(this.shown / target);
    const g = this.gauge; g.clear();
    g.roundRect(gx, gy - gh / 2, gw, gh, 8).fill({ color: s.id === "paper" ? 0x24305a : 0x000000, alpha: s.id === "paper" ? 0.15 : 0.5 });
    if (f > 0) g.roundRect(gx, gy - gh / 2, Math.max(gh, gw * f), gh, 8).fill(ready ? s.ui.accent : s.id === "paper" ? 0x3f8fd0 : 0x86f4ff);
    g.roundRect(gx, gy - gh / 2, gw, gh, 8).stroke({ width: 2, color: s.id === "paper" ? 0x24305a : s.ui.edge, alpha: 0.6 });
    const gg = this.gaugeGlow; gg.clear();
    if (ready) gg.roundRect(gx - 6, gy - gh / 2 - 6, gw + 12, gh + 12, 12).fill({ color: s.ui.accent, alpha: 0.25 + Math.sin(t * 6) * 0.12 });
    this.gTxt.text = `${Math.round(this.shown)} / ${target}`;
  }
}

function roundRectPoly(x: number, y: number, w: number, h: number, r: number) {
  const p: number[] = [];
  const seg = 6;
  const cs: [number, number, number][] = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; p.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  return p;
}
