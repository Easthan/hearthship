// Crew characters (built from the player's chosen parts) and the scrap-gnawer creature.
import { Container, Graphics, Renderer, Sprite, Texture } from "pixi.js";
import { circle, ellipse, rrect } from "./geom";
import { drawShapes, Mat, Shape, Style } from "./styles";
import { glowDot } from "./textures";

/** Bake a part to a texture so animation only moves sprites around. The returned container's
 *  origin is the same as the origin the shapes were authored around. */
export function bake(renderer: Renderer, style: Style, shapes: Shape[], seed?: number): Container {
  const c = drawShapes(style, shapes, { seed });
  const b = c.getLocalBounds();
  const pad = 24;
  c.position.set(-b.x + pad, -b.y + pad);
  const holder = new Container();
  holder.addChild(c);
  const tex = renderer.generateTexture({ target: holder, resolution: 2 });
  const s = new Sprite(tex);
  s.position.set(b.x - pad, b.y - pad);
  holder.destroy({ children: true });
  const part = new Container();
  part.addChild(s);
  return part;
}

export interface Look {
  suit: Mat;
  helmet: "round" | "square";
  scarf: boolean;
  antenna: boolean;
  ring: number;
}

export type Facing = "up" | "down" | "left" | "right";

export class Crew {
  root = new Container();
  ring = new Graphics();
  private body = new Container();
  private legL: Container; private legR: Container;
  private torso: Container; private pack: Container; private armL: Container; private armR: Container;
  private head: Container; private face: Container; private scarfWrap?: Container;
  private tail = new Graphics();
  private tailPts: { x: number; y: number }[] = [];
  facing: Facing = "down";
  walking = false;
  working = 0;
  private phase = Math.random() * 10;

  constructor(renderer: Renderer, private style: Style, private look: Look, seed: number) {
    const s = style;
    const B = (shapes: Shape[]) => bake(renderer, s, shapes, seed++);
    this.legL = B([{ poly: rrect(-6, -8, 12, 16, 5), mat: "boot", lift: 0.4 }]);
    this.legR = B([{ poly: rrect(-6, -8, 12, 16, 5), mat: "boot", lift: 0.4 }]);
    this.torso = B([
      { poly: ellipse(0, 0, 23, 25), mat: look.suit, lift: 0.8 },
      { poly: rrect(-22, 4, 44, 7, 3), mat: "trim", noEdge: true },
    ]);
    this.pack = B([{ poly: rrect(-17, -14, 34, 28, 8), mat: "metal", lift: 0.6 }, { poly: rrect(-9, -8, 18, 6, 2), mat: "screenWarm", noEdge: true }]);
    this.armL = B([{ poly: circle(0, 0, 8.5), mat: look.suit, lift: 0.5 }]);
    this.armR = B([{ poly: circle(0, 0, 8.5), mat: look.suit, lift: 0.5 }]);
    const headShapes: Shape[] = look.helmet === "round"
      ? [{ poly: circle(0, 0, 28), mat: "helmet", lift: 0.9 }]
      : [{ poly: rrect(-27, -26, 54, 50, 16), mat: "helmet", lift: 0.9 }];
    if (look.antenna) headShapes.push({ poly: [6, -24, 12, -42], mat: "metalDark", line: 3 }, { poly: circle(12, -44, 5), mat: "seat" });
    this.head = B(headShapes);
    this.face = new Container();
    this.face.addChild(B([
      { poly: ellipse(0, 0, 20, 14), mat: "visor", lift: 0.2 },
      { poly: circle(-7, -1, 3.4, 14), mat: "eyeWhite", noEdge: true, flat: true },
      { poly: circle(7, -1, 3.4, 14), mat: "eyeWhite", noEdge: true, flat: true },
      { poly: ellipse(-11, -6, 5, 2.5, 12, -0.5), mat: "eyeWhite", alpha: 0.35, noEdge: true, flat: true },
    ]));
    if (look.scarf) this.scarfWrap = B([{ poly: ellipse(0, 0, 21, 8), mat: "scarf", lift: 0.5 }]);

    const shadow = new Graphics().ellipse(0, 0, 26, 9).fill({ color: 0x000000, alpha: 0.35 });
    this.ring.ellipse(0, 0, 32, 12).stroke({ width: 3.5, color: look.ring, alpha: 0.9 });
    this.root.addChild(shadow, this.tail, this.body);
    for (let i = 0; i < 4; i++) this.tailPts.push({ x: 0, y: 0 });
    this.layout();
  }

  private layout() {
    const b = this.body;
    b.removeChildren();
    const f = this.facing;
    const back = f === "up";
    if (!back) b.addChild(this.pack);
    b.addChild(this.legL, this.legR, this.armL, this.armR, this.torso);
    if (back) b.addChild(this.pack);
    if (this.scarfWrap) b.addChild(this.scarfWrap);
    b.addChild(this.head);
    if (!back) b.addChild(this.face);
  }

  setFacing(f: Facing) {
    if (f !== this.facing) { this.facing = f; this.layout(); }
  }

  update(t: number, dt: number) {
    const p = t * (this.walking ? 9 : 2.2) + this.phase;
    const bob = this.walking ? Math.abs(Math.sin(p)) * 6 : Math.sin(p) * 1.2;
    const squash = this.walking ? 1 + Math.sin(p * 2) * 0.04 : 1 + Math.sin(p) * 0.012;
    const side = this.facing === "left" ? -1 : this.facing === "right" ? 1 : 0;
    const back = this.facing === "up";

    const ty = -36 - bob;
    const swing = this.walking ? Math.sin(p) : 0;
    const work = this.working ? Math.sin(t * 14) * 5 : 0;
    this.legL.position.set(-9, -8 + swing * 4);
    this.legR.position.set(9, -8 - swing * 4);
    this.torso.position.set(0, ty);
    this.armL.position.set(-27 + side * 4, ty - 2 - swing * 3 + work);
    this.armR.position.set(27 + side * 4, ty - 2 + swing * 3 - work);
    this.pack.position.set(-side * 12, ty + (back ? 4 : -12));
    const hy = ty - 40 - bob * 0.3;
    this.head.position.set(0, hy);
    this.face.position.set(side * 9, hy + 6);
    if (this.scarfWrap) this.scarfWrap.position.set(0, ty - 22);
    this.body.scale.set(1 / squash, squash);

    // Scarf tail: a short ribbon that trails behind and waves.
    if (this.look.scarf) {
      const anchor = { x: side * -10 + 12, y: ty - 18 };
      const pts = this.tailPts;
      pts[0].x = anchor.x; pts[0].y = anchor.y;
      const k = Math.min(1, dt * 14);
      for (let i = 1; i < pts.length; i++) {
        const tx = pts[i - 1].x + (side !== 0 ? -side * 6 : 3) + Math.sin(t * 6 + i * 0.9) * (this.walking ? 3 : 1);
        const ty2 = pts[i - 1].y + (this.walking ? 3 : 5);
        pts[i].x += (tx - pts[i].x) * k;
        pts[i].y += (ty2 - pts[i].y) * k;
      }
      const g = this.tail;
      g.clear();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      if (this.style.id === "ink") g.stroke({ width: 11, color: this.style.ink, cap: "round", join: "round" });
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke({ width: 7.5, color: this.style.pal.scarf, cap: "round", join: "round" });
    }
  }
}

/** The scrap-gnawer: a small many-legged thing that chews hulls. Eyes glow in the dark. */
export class Gnawer {
  root = new Container();
  eyes = new Container();
  private body: Container;
  private legs = new Graphics();
  private eyeSprites: Sprite[] = [];
  heading = Math.PI * 0.75;
  moving = 0;
  hurt = 0;

  constructor(renderer: Renderer, private style: Style) {
    this.body = bake(renderer, style, [
      { poly: ellipse(0, 18, 20, 16), mat: "creatureDark", lift: 0.8 },
      { poly: ellipse(0, 0, 25, 22), mat: "creature", lift: 0.9 },
      { poly: ellipse(0, -4, 17, 12), mat: "creatureDark", noEdge: true },
      { poly: ellipse(0, -24, 15, 12), mat: "creature", lift: 0.6 },
      { poly: [-8, -32, -14, -44, -6, -38], mat: "creatureDark" },
      { poly: [8, -32, 14, -44, 6, -38], mat: "creatureDark" },
    ], 901);
    this.root.addChild(this.legs, this.body);
    const glow = glowDot();
    for (const [x, y] of [[-6, -27], [6, -27], [-11, -22], [11, -22]]) {
      const e = new Sprite(glow as Texture);
      e.anchor.set(0.5);
      e.width = e.height = 22;
      e.tint = 0xfff0a0;
      e.position.set(x, y);
      e.blendMode = "add";
      this.eyeSprites.push(e);
      this.eyes.addChild(e);
    }
  }

  update(t: number) {
    const g = this.legs;
    g.clear();
    const gait = t * 16 * this.moving;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 4; i++) {
        const ph = gait + i * 1.6 + (side > 0 ? Math.PI : 0);
        const ax = side * 18, ay = -14 + i * 11;
        const kx = side * (34 + Math.sin(ph) * 3), ky = ay - 10 + Math.cos(ph) * 5;
        const fx = side * (40 + Math.sin(ph) * 6), fy = ay + 8 + Math.sin(ph) * 7;
        g.moveTo(ax, ay).lineTo(kx, ky).lineTo(fx, fy);
      }
    }
    if (this.style.id === "ink") g.stroke({ width: 5.5, color: this.style.ink, cap: "round", join: "round" });
    g.stroke({ width: 3.2, color: this.style.id === "ink" ? this.style.pal.creatureDark : this.style.limb, cap: "round", join: "round" });
    const shake = this.hurt > 0 ? Math.sin(t * 60) * 3 * this.hurt : 0;
    this.body.position.set(shake, 4);
    this.root.rotation = this.heading + Math.PI / 2;
    this.eyes.rotation = this.root.rotation;
    this.eyes.position.copyFrom(this.root.position);
    const blink = (Math.sin(t * 0.9) > 0.97) ? 0.1 : 1;
    for (const e of this.eyeSprites) e.alpha = blink * (0.85 + Math.sin(t * 3 + e.x) * 0.15);
  }
}
