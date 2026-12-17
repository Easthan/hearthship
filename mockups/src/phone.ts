// Two phones in the same style: Mia's ship map (tap a room to run there) and her gun's aim pad.
import { Application, BlurFilter, Container, FillGradient, Graphics, Sprite, Text, TilingSprite } from "pixi.js";
import { bake, Crew, Gnawer } from "./actors";
import { circle, ellipse, xform } from "./geom";
import { SHIP, shipLayers } from "./ship";
import { drawShapes, Shape, Style } from "./styles";
import { glowDot, paperGrain, vignette } from "./textures";
import { makeText } from "./tv";

const W = 1920, H = 1080;

function scaleShapes(shapes: Shape[], k: number, ox: number, oy: number, tx: number, ty: number): Shape[] {
  return shapes.map((s) => ({ ...s, poly: xform(s.poly, tx - ox, ty - oy, 0, ox, oy, k), line: s.line ? s.line * k : undefined, lift: (s.lift ?? 0) * k }));
}

const lerpN = (a: number, b: number, k: number) => a + (b - a) * k;

export class PhoneScene {
  root = new Container();
  private hotRing = new Graphics();
  private tap = new Graphics();
  private alert = new Container();
  private dad: Crew; private mia: Crew;
  private reticle = new Container();
  private fireRing = new Graphics();
  private finger = new Graphics();
  private arrow = new Container();
  private pops: { t0: number; txt: Text }[] = [];
  private lastHit = 0;
  private miniTimers: Graphics[] = [];
  private bug: Gnawer;
  private bugTracer = new Graphics();

  constructor(app: Application, private style: Style) {
    const S = style, r = app.renderer;
    const bg = new Graphics().rect(0, 0, W, H).fill(new FillGradient({
      type: "linear", start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: "local",
      colorStops: [{ offset: 0, color: S.space.top }, { offset: 1, color: S.space.bottom }],
    }));
    this.root.addChild(bg);

    const phones = [{ x: 470, y: 90 }, { x: 1010, y: 90 }];
    const PW = 440, PH = 900;
    for (const p of phones) {
      const shadow = new Graphics().roundRect(p.x + 14, p.y + 26, PW, PH, 64).fill({ color: 0x000000, alpha: 0.55 });
      shadow.filters = [new BlurFilter({ strength: 22 })];
      const body = new Graphics().roundRect(p.x, p.y, PW, PH, 64).fill(0x111216).roundRect(p.x, p.y, PW, PH, 64).stroke({ width: 3, color: 0x3a3d48 });
      this.root.addChild(shadow, body);
    }
    const scr = (i: number) => ({ x: phones[i].x + 14, y: phones[i].y + 14, w: PW - 28, h: PH - 28 });

    // ---------- Phone 1: ship map ----------
    const s1 = scr(0);
    const screen1 = new Container();
    const mask1 = new Graphics().roundRect(s1.x, s1.y, s1.w, s1.h, 52).fill(0xffffff);
    const bg1 = new Graphics().roundRect(s1.x, s1.y, s1.w, s1.h, 52).fill(S.space.top);
    screen1.addChild(bg1);
    const k = 0.84, tx = s1.x + s1.w / 2, ty = s1.y + s1.h / 2 + 40;
    const map = new Container();
    for (const [i, layer] of shipLayers().entries()) map.addChild(drawShapes(S, scaleShapes(layer, k, SHIP.cx, 530, tx, ty), { seed: 1000 + i * 97 }));
    screen1.addChild(map);
    const P = (x: number, y: number) => ({ x: tx + (x - SHIP.cx) * k, y: ty + (y - 530) * k });
    this.hotRing.blendMode = "add";
    const cockpit = [774, 486, 774, 302, 806, 250, 850, 212, 880, 200, 910, 212, 954, 250, 986, 302, 986, 486];
    const cp = xform(cockpit, tx - SHIP.cx, ty - 530, 0, SHIP.cx, 530, k);
    this.hotRing.poly(cp).stroke({ width: 10, color: S.ui.accent, alpha: 0.35 }).poly(cp).stroke({ width: 3, color: S.ui.accent, alpha: 0.95 });
    screen1.addChild(this.hotRing);
    this.dad = new Crew(r, S, { suit: "suitA", helmet: "square", scarf: false, antenna: true, ring: 0xffa040 }, 200);
    this.mia = new Crew(r, S, { suit: "suitB", helmet: "round", scarf: true, antenna: false, ring: 0x3fe0c6 }, 300);
    for (const [c, pos, f] of [[this.dad, P(SHIP.helm.x, SHIP.helm.y + 18), "up"], [this.mia, P(806, 808), "left"]] as const) {
      c.root.scale.set(k); c.ring.scale.set(k);
      c.root.position.set(pos.x, pos.y); c.ring.position.set(pos.x, pos.y);
      c.setFacing(f);
      screen1.addChild(c.ring, c.root);
    }
    // "You" marker on Mia: a second, brighter ring.
    const you = new Graphics().ellipse(0, 0, 40, 15).stroke({ width: 4, color: 0x3fe0c6 });
    const youPos = P(806, 808); you.position.set(youPos.x, youPos.y); you.scale.set(k);
    screen1.addChild(you);
    this.tap.position.set(P(880, 380).x, P(880, 380).y);
    screen1.addChild(this.tap);
    // Alert bubble: something on the hull, right of the cockpit.
    const bub = drawShapes(S, [
      { poly: circle(0, 0, 30), mat: "helmet", lift: 0.8 },
      { poly: [-10, 24, 4, 26, -18, 40], mat: "helmet" },
    ], { seed: 88 });
    const bug = new Graphics();
    bug.ellipse(0, 2, 11, 9).fill(S.pal.creature);
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) bug.moveTo(sd * 8, -4 + i * 5).lineTo(sd * 17, -8 + i * 6);
    bug.stroke({ width: 2.5, color: S.limb, cap: "round" });
    bug.circle(-4, -2, 2.2).circle(4, -2, 2.2).fill(0xfff0a0);
    this.alert.addChild(bub, bug);
    const ap = P(1060, 300);
    this.alert.position.set(ap.x + 6, ap.y - 40);
    screen1.addChild(this.alert);
    screen1.addChild(this.topRow(s1));
    screen1.mask = mask1;
    this.root.addChild(mask1, screen1);

    // ---------- Phone 2: aim pad ----------
    const s2 = scr(1);
    const screen2 = new Container();
    const mask2 = new Graphics().roundRect(s2.x, s2.y, s2.w, s2.h, 52).fill(0xffffff);
    const pad = new Graphics().roundRect(s2.x, s2.y, s2.w, s2.h, 52).fill(S.id === "paper" ? 0x1a2242 : S.space.top);
    for (let gx = s2.x + 26; gx < s2.x + s2.w; gx += 34) for (let gy = s2.y + 120; gy < s2.y + s2.h - 20; gy += 34) pad.circle(gx, gy, 1.8);
    pad.fill({ color: S.ui.edge, alpha: 0.22 });
    screen2.addChild(pad);
    // Leave chip (icon only)
    const leave = new Graphics().circle(s2.x + 52, s2.y + 66, 26).fill({ color: S.ui.edge, alpha: 0.14 }).circle(s2.x + 52, s2.y + 66, 26).stroke({ width: 2, color: S.ui.edge, alpha: 0.5 });
    leave.moveTo(s2.x + 60, s2.y + 66).lineTo(s2.x + 42, s2.y + 66).moveTo(s2.x + 50, s2.y + 57).lineTo(s2.x + 42, s2.y + 66).lineTo(s2.x + 50, s2.y + 75).stroke({ width: 3.5, color: S.ui.edge, cap: "round", join: "round" });
    screen2.addChild(leave);
    // Off-screen arrow toward the creature
    const ar = new Graphics().poly([0, -22, 16, 12, 0, 4, -16, 12]).fill(S.ui.warn);
    const arBug = new Graphics().ellipse(0, 34, 9, 7).fill(S.pal.creature).circle(-3, 32, 1.8).circle(3, 32, 1.8).fill(0xfff0a0);
    this.arrow.addChild(ar, arBug);
    this.arrow.position.set(s2.x + s2.w - 70, s2.y + 190);
    this.arrow.rotation = 0.6;
    // Reticle in Mia's color
    const ret = new Graphics();
    ret.circle(0, 0, 64).stroke({ width: 5, color: 0x3fe0c6 });
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; ret.moveTo(Math.cos(a) * 46, Math.sin(a) * 46).lineTo(Math.cos(a) * 82, Math.sin(a) * 82); }
    ret.stroke({ width: 5, color: 0x3fe0c6, cap: "round" });
    ret.circle(0, 0, 5).fill(0x3fe0c6);
    const retGlow = new Sprite(glowDot()); retGlow.anchor.set(0.5); retGlow.width = retGlow.height = 260; retGlow.tint = 0x3fe0c6; retGlow.alpha = 0.35; retGlow.blendMode = "add";
    this.reticle.addChild(retGlow, ret, this.fireRing);
    this.reticle.position.set(s2.x + s2.w / 2, s2.y + s2.h * 0.42);
    this.bug = new Gnawer(r, S);
    this.bug.root.scale.set(1.6); this.bug.eyes.scale.set(1.6);
    this.bugTracer.blendMode = "add";
    screen2.addChild(this.bug.root, this.bug.eyes, this.bugTracer, this.reticle, this.finger);
    screen2.addChild(this.topRow(s2));
    screen2.mask = mask2;
    this.root.addChild(mask2, screen2);

    // Overlays
    if (S.grain > 0) {
      const grain = new TilingSprite({ texture: paperGrain(), width: W, height: H });
      grain.blendMode = "multiply"; grain.alpha = S.grain;
      this.root.addChild(grain);
    }
    const vig = new Sprite(vignette()); vig.width = W; vig.height = H; vig.blendMode = "multiply"; vig.alpha = 0.7;
    this.root.addChild(vig);
    void bake; void ellipse;
  }

  /** Tiny shared status: Devourer timer and Charge, icons only. */
  private topRow(s: { x: number; y: number; w: number }) {
    const S = this.style;
    const c = new Container();
    const g = new Graphics();
    const cx = s.x + s.w / 2;
    g.roundRect(cx - 60, s.y + 58, 150, 12, 6).fill({ color: 0x000000, alpha: 0.4 });
    g.roundRect(cx - 60, s.y + 58, 150 * 0.28, 12, 6).fill(S.id === "paper" ? 0x3f8fd0 : 0x86f4ff);
    g.roundRect(cx - 60, s.y + 58, 150, 12, 6).stroke({ width: 1.5, color: S.ui.edge, alpha: 0.6 });
    c.addChild(g);
    const timer = new Graphics();
    timer.position.set(cx - 90, s.y + 64);
    this.miniTimers.push(timer);
    c.addChild(timer);
    return c;
  }

  update(t: number, dt: number) {
    const S = this.style;
    this.hotRing.alpha = 0.55 + Math.sin(t * 4) * 0.4;
    const tk = (t % 2.4) / 1.0;
    this.tap.clear();
    if (tk < 1) this.tap.circle(0, 0, 10 + tk * 50).stroke({ width: 4, color: 0xffffff, alpha: 0.7 * (1 - tk) });
    this.alert.scale.set(1 + Math.max(0, Math.sin(t * 5)) * 0.08);
    this.dad.update(t, dt); this.mia.working = 1; this.mia.update(t, dt);
    for (const tm of this.miniTimers) {
      tm.clear();
      tm.circle(0, 0, 14).fill({ color: 0x000000, alpha: 0.4 });
      tm.moveTo(0, 0).arc(0, 0, 14, -Math.PI / 2, -Math.PI / 2 + 0.42 * Math.PI * 2).closePath().fill(S.ui.warn);
      tm.circle(0, 0, 5).fill(S.devourer);
    }

    // Aim pad: the reticle drifts as the finger drags; holding fills the fire ring; hits pop.
    const ox = Math.sin(t * 0.9) * 26, oy = Math.cos(t * 0.7) * 18;
    const cx = 1010 + 14 + (440 - 28) / 2, cy = 90 + 14 + (900 - 28) * 0.42;
    // The creature skitters; the reticle chases it a beat behind.
    const bx = cx + Math.sin(t * 0.8) * 70 + Math.sin(t * 2.3) * 16, by = cy + Math.cos(t * 0.6) * 60;
    const prevB = this.bug.root.position.clone();
    this.bug.root.position.set(bx, by);
    const vx = bx - prevB.x, vy = by - prevB.y;
    if (Math.hypot(vx, vy) > 0.2) this.bug.heading = Math.atan2(vy, vx);
    this.bug.moving = 0.8;
    this.bug.hurt = Math.max(0, this.bug.hurt - dt * 3);
    this.bug.update(t);
    const base = this.reticle.position;
    const rx = base.x === 0 ? bx : lerpN(base.x, bx + ox * 0.4, Math.min(1, dt * 5));
    const ry = base.y === 0 ? by : lerpN(base.y, by + oy * 0.4, Math.min(1, dt * 5));
    base.set(rx, ry);
    const tg = this.bugTracer; tg.clear();
    const shot = t % 0.45;
    if (shot < 0.06) {
      this.bug.hurt = 1;
      tg.circle(bx, by, 26 * (1 - shot / 0.06) + 8).fill({ color: 0xffd27a, alpha: 0.5 });
    }
    const fr = this.fireRing; fr.clear();
    const hold = (t % 1.2) / 1.2;
    fr.moveTo(0, 0).arc(0, 0, 76, -Math.PI / 2, -Math.PI / 2 + hold * Math.PI * 2).stroke({ width: 6, color: S.ui.accent, alpha: 0.9 });
    const fg = this.finger; fg.clear();
    const fx = cx + 70 + (rx - cx) * 0.8, fy = cy + 300 + (ry - cy) * 0.8;
    fg.circle(fx, fy, 40).fill({ color: 0xffffff, alpha: 0.12 }).circle(fx, fy, 40).stroke({ width: 3, color: 0xffffff, alpha: 0.35 });
    fg.moveTo(fx - vx * 8, fy - vy * 8).lineTo(fx, fy).stroke({ width: 10, color: 0xffffff, alpha: 0.1, cap: "round" });
    if (t - this.lastHit > 0.45) {
      this.lastHit = t;
      const txt = makeText(S, "+2", 46, 0xffc94d, 6, S.id === "paper" ? 0x1d2440 : S.num.stroke);
      txt.anchor.set(0.5);
      this.root.addChild(txt);
      txt.position.set(bx + 34, by - 50);
      this.pops.push({ t0: t, txt });
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; const k = (t - p.t0) / 0.9;
      if (k >= 1) { p.txt.destroy(); this.pops.splice(i, 1); continue; }
      p.txt.y -= dt * 60; p.txt.alpha = 1 - k;
    }
    this.arrow.alpha = 0.7 + Math.sin(t * 6) * 0.3;
  }

  destroy() { this.root.destroy({ children: true }); }
}
