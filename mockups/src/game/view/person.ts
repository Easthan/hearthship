// The crew as people who made their own spacesuits: slim, storybook-simple figures, sealed from boots
// to helmet. The suit is the player's own color (that is what families look for); gloves, boots, neck
// ring and air pack are the same on everyone, so they read as one crew. What each made of the rest is
// theirs alone (`gear`): Pip's quilting, Bramble's copper diving helmet, the jar on Moss's head... one
// idea each, readable by its outline. Faces and hair show through the glass. Elbows and knees bend. Robots share the body, with a smooth helmet
// head and a lit visor. Same interface as the old gumdrop (three/kit.ts Bean, still used by the first
// mockup pages), so everything that moves a crew member works on these.
import * as THREE from "three";
import { lit, mesh, onLayer1, shade, toon } from "../../three/kit";
import type { Accessory, Hair } from "../ui/icons.ts";

export interface Looks {
  hair: Hair; hairColor: number; skin: number;
  acc: Accessory; accColor: number;
  /** Build against the usual: shoulders and height. */
  wide: number; tall: number;
}
/** What the arms are doing when they aren't walking or working. */
export type Pose = "stand" | "helm" | "gun" | "cheer" | "warm" | "point";

const INKY = 0x1b1712, METAL = 0xc9ccc6, CLOTH = 0xefe6d2;
/** Where the helmet sits, in the chest's frame, and its radius. */
const HELM_Y = 0.735, HELM_R = 0.355;
let glassMat: THREE.ShaderMaterial | null = null;
/** Storybook glass: clear in the middle, a pale band and an ink line round the edge, two bright licks. */
function helmetGlass() {
  return (glassMat ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { pale: { value: new THREE.Color(0xd6f1f2) }, ink: { value: new THREE.Color(INKY) } },
    vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: `uniform vec3 pale; uniform vec3 ink; varying vec3 n; varying vec3 v;
      void main(){
        vec3 N = normalize(n); float f = 1. - abs(dot(N, normalize(v)));
        float a = .06 + .34 * smoothstep(.4, .72, f), l = smoothstep(.73, .76, f);
        vec3 c = mix(pale, ink, l); a = mix(a, .92, l);
        float d = dot(N, normalize(vec3(-.55, .62, .56))), g = smoothstep(.955, .962, d) * (1. - smoothstep(.988, .992, dot(N, normalize(vec3(-.47, .55, .69)))));
        g = max(g, smoothstep(.993, .995, dot(N, normalize(vec3(.74, -.42, .53)))));
        c = mix(c, vec3(1.), g * (1. - l)); a = mix(a, .8, g * (1. - l));
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  }));
}
const cap = (r: number, h: number, m: THREE.Material, y = 0) => mesh(new THREE.CapsuleGeometry(r, h, 6, 14), m, 0, y, 0);
const ball = (r: number, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const b = mesh(new THREE.SphereGeometry(r, 22, 16), m, x, y, z);
  b.scale.set(sx, sy, sz);
  return b;
};
/** A flat dark mark on the face: no outline of its own, no shadow. */
const mark = (o: THREE.Mesh) => { o.castShadow = false; return o; };

export class Person {
  root = new THREE.Group();
  ring: THREE.Mesh;
  walking = false;
  working = 0;
  hop = 0;
  pose: Pose = "stand";
  /** 0..1: eyes shut (asleep). */
  shut = 0;
  /** Where the head turns, against the body (rad). */
  headYaw = 0; headPitch = 0;
  private body = new THREE.Group();
  private chest = new THREE.Group();
  private head = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private arms: { sh: THREE.Group; el: THREE.Group }[] = [];
  private eyes: THREE.Object3D[] = [];
  private tail: THREE.Group | null = null;
  private yaw = 0; private wantYaw = 0;
  private phase = Math.random() * 10;
  private carried: THREE.Object3D | null = null;
  private high = false;
  private k = { walk: 0, work: 0, pose: 0, carry: 0 };

  constructor(color: number, k: Looks, ringColor = color, robot = false) {
    const suit = toon(color), trim = toon(shade(color, 0.6)), pale = toon(new THREE.Color(color).lerp(new THREE.Color(0xfff4e2), 0.72).getHex());
    // Legs: the suit's color gone dark, so they always read against any deck. Pale boots and gloves.
    const trouser = toon(robot ? 0x6d7684 : new THREE.Color(0x2b2c38).lerp(new THREE.Color(color), 0.42).getHex());
    const boot = toon(robot ? 0x3a404c : CLOTH), skin = toon(robot ? 0xcfd6de : k.skin), glove = toon(robot ? 0x4a515e : CLOTH), metal = toon(METAL), sole = toon(0x4a4038);

    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.078, 0.6, 0);
      hip.add(cap(0.078, 0.16, trouser, -0.13));
      const knee = new THREE.Group(); knee.position.y = -0.26;
      knee.add(cap(0.068, 0.12, trouser, -0.09), ball(0.06, suit, 0, 0, 0.03, 1, 1.05, 0.8));
      const b = ball(0.088, boot, 0, -0.27, 0.035, 0.9, 0.72, 1.42);
      const cuff = mesh(new THREE.CylinderGeometry(0.084, 0.088, 0.1, 16), boot, 0, -0.205, 0);
      const so = mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.028, 18), sole, 0, -0.322, 0.035); so.scale.set(0.92, 1, 1.42);
      knee.add(so);
      knee.add(b, cuff);
      hip.add(knee);
      this.legs.push({ hip, knee });
      this.body.add(hip);
    }
    // The jacket: narrow at the waist, a little wider at the chest, flat front to back.
    const prof = [[0, -0.02], [0.128, -0.02], [0.142, 0.03], [0.122, 0.11], [0.138, 0.24], [0.158, 0.36], [0.126, 0.44], [0.062, 0.48], [0, 0.485]].map(([r, y]) => new THREE.Vector2(r, y));
    const jacket = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(22), 26), suit);
    jacket.scale.set(1.16 * k.wide, 1, 0.84);
    const belt = mesh(new THREE.TorusGeometry(0.128, 0.022, 8, 26), toon(INKY), 0, 0.085, 0);
    belt.rotation.x = Math.PI / 2; belt.scale.set(1.16 * k.wide, 0.86, 1);
    // The seal the helmet locks onto, and the air on their back.
    const collar = mesh(new THREE.TorusGeometry(0.2, 0.036, 10, 30), metal, 0, HELM_Y - 0.292, 0);
    collar.rotation.x = Math.PI / 2;
    const yoke = mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.08, 26), trim, 0, HELM_Y - 0.33, 0);
    const pack = new THREE.Group(); pack.position.set(0, 0.25, -0.19);
    const shell = mesh(new THREE.CapsuleGeometry(0.115, 0.13, 6, 16), pale, 0, 0, 0); shell.scale.set(1.25, 1, 0.72);
    pack.add(shell, mesh(new THREE.BoxGeometry(0.2, 0.05, 0.03), suit, 0, 0.03, -0.085));
    this.chest.add(yoke, pack);
    this.chest.position.y = 0.58;
    this.chest.add(jacket, belt, collar);
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.168 * k.wide, 0.385, 0);
      sh.add(ball(0.075, suit), cap(0.058, 0.12, suit, -0.1));
      const el = new THREE.Group(); el.position.y = -0.2;
      el.add(cap(0.053, 0.09, suit, -0.07));
      el.add(mesh(new THREE.CylinderGeometry(0.063, 0.063, 0.036, 16), metal, 0, -0.142, 0));
      el.add(ball(0.062, glove, 0, -0.198, 0.004, 0.92, 1.05, 0.92));
      sh.add(el);
      this.arms.push({ sh, el });
      this.chest.add(sh);
    }
    // The head: its middle a neck's length above the collar.
    this.chest.add(mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.1, 12), skin, 0, 0.5, 0));
    this.head.position.y = 0.53;
    this.head.scale.setScalar(1.1);
    if (robot) { this.robotHead(color); collar.scale.setScalar(0.8); yoke.scale.set(0.8, 1, 0.8); } else { this.face(k, skin); this.gear(k, color, suit, pack); }
    this.accessory(k, robot);
    this.chest.add(this.head);
    this.body.add(this.chest);
    this.body.scale.setScalar(k.tall);
    this.root.add(this.body);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40), new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.075;
    onLayer1(this.ring);
    this.root.add(this.ring);
  }

  // ---------------------------------------------------------------- heads

  private face(k: Looks, skin: THREE.Material) {
    const h = this.head, ink = toon(INKY), cheek = toon(new THREE.Color(k.skin).lerp(new THREE.Color(0xe0584a), 0.22).getHex());
    h.add(ball(0.19, skin, 0, 0.18, 0, 0.95, 1.06, 0.98));
    for (const s of [-1, 1]) {
      h.add(ball(0.043, skin, s * 0.183, 0.165, -0.005, 0.6, 1, 0.9));
      const eye = mark(ball(0.03, ink, s * 0.068, 0.185, 0.17, 0.82, 1.3, 0.5));
      const glint = mark(mesh(new THREE.SphereGeometry(0.009, 8, 6), lit(0xfff8e8), s * 0.068 - 0.007, 0.2, 0.187));
      this.eyes.push(eye, glint);
      const brow = mark(mesh(new THREE.CapsuleGeometry(0.009, 0.045, 4, 8), toon(shade(k.hairColor, 0.7)), s * 0.07, 0.248, 0.168));
      brow.rotation.set(0, 0, Math.PI / 2 - s * 0.14);
      const ch = mark(ball(0.03, cheek, s * 0.112, 0.128, 0.138, 1, 0.6, 0.35));
      h.add(eye, glint, brow, ch);
    }
    h.add(mark(ball(0.022, skin, 0, 0.148, 0.188, 0.9, 0.9, 0.9)));
    const smile = mark(mesh(new THREE.TorusGeometry(0.036, 0.0085, 6, 14, Math.PI * 0.8), ink, 0, 0.112, 0.168));
    smile.rotation.set(-0.2, 0, Math.PI * 1.1);
    h.add(smile);
    this.hair(k);
  }

  private hair(k: Looks) {
    const m = toon(k.hairColor), h = new THREE.Group();
    // The scalp: a cap tipped back so the face is clear. `down`: how far it comes at the back.
    const scalp = (r = 0.212, down = 0.56, tip = -0.42, y = 0.192) => {
      const c = mesh(new THREE.SphereGeometry(r, 28, 18, 0, Math.PI * 2, 0, Math.PI * down), m, 0, y, -0.012);
      c.rotation.x = tip;
      (c.material as THREE.Material).side = THREE.DoubleSide;
      h.add(c);
    };
    const tuft = (x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, rz = 0, rx = 0) => {
      const b = ball(r, m, x, y, z, sx, sy, sz); b.rotation.set(rx, 0, rz); h.add(b); return b;
    };
    switch (k.hair) {
      case "crop": // short and a bit wild on top
        scalp();
        for (const [x, y, z, a] of [[-0.1, 0.36, 0.06, 0.5], [0, 0.39, 0.05, 0.1], [0.1, 0.365, 0.05, -0.4], [0.03, 0.385, -0.06, -0.2], [-0.08, 0.37, -0.06, 0.4]] as const) tuft(x, y, z, 0.075, 0.75, 1.15, 0.8, a, 0.3);
        break;
      case "buns": // two high buns
        scalp(0.21, 0.6);
        for (const s of [-1, 1]) tuft(s * 0.13, 0.37, -0.03, 0.076);
        tuft(-0.07, 0.305, 0.125, 0.07, 1.3, 0.6, 0.6, 0.45); tuft(0.07, 0.305, 0.125, 0.07, 1.3, 0.6, 0.6, -0.45);
        break;
      case "curls": { // a round cloud of curls
        const pts = 26;
        for (let i = 0; i < pts; i++) {
          const y = 1 - (i / (pts - 1)) * 1.12, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
          const px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
          if (pz > 0.42 && y < 0.62) continue; // (the face)
          tuft(px * 0.205, 0.225 + y * 0.19, pz * 0.195 - 0.02, 0.085);
        }
        break;
      }
      case "swoop": // short at the sides, a quiff over the brow
        scalp(0.207, 0.52);
        tuft(0.02, 0.365, 0.085, 0.115, 1.35, 0.72, 1, -0.22, -0.25);
        tuft(-0.1, 0.33, 0.1, 0.075, 1, 0.8, 0.9, 0.5);
        break;
      case "bob": { // a chin-length bob with a straight fringe
        scalp(0.222, 0.62, -0.66);
        const side = mesh(new THREE.CylinderGeometry(0.222, 0.236, 0.2, 28, 1, true, Math.PI * 0.32, Math.PI * 1.36), m, 0, 0.115, -0.012);
        (side.material as THREE.Material).side = THREE.DoubleSide;
        h.add(side);
        tuft(0, 0.325, 0.115, 0.1, 1.45, 0.5, 0.72);
        break;
      }
      case "tail": { // a high ponytail that swings
        scalp(0.21, 0.58);
        tuft(-0.05, 0.325, 0.115, 0.08, 1.4, 0.55, 0.7, 0.3);
        const t = this.tail = new THREE.Group();
        t.position.set(0, 0.32, -0.15); t.scale.setScalar(0.78);
        t.add(ball(0.05, toon(0xf6ecd2), 0, 0, 0), ball(0.09, m, 0, -0.06, -0.075, 0.85, 1.25, 0.85), ball(0.066, m, 0, -0.18, -0.1, 0.75, 1.5, 0.75));
        h.add(t);
        break;
      }
      case "braid": { // a long braid down the back
        scalp(0.214, 0.6);
        tuft(0.06, 0.32, 0.115, 0.08, 1.4, 0.55, 0.7, -0.35);
        const t = this.tail = new THREE.Group();
        t.position.set(0, 0.17, -0.18); t.scale.setScalar(0.85);
        for (let i = 0; i < 3; i++) t.add(ball(0.058 - i * 0.006, m, (i % 2 ? 1 : -1) * 0.012, -i * 0.078, -0.02 - i * 0.012, 1, 0.9, 0.85));
        t.add(ball(0.028, toon(0xf6ecd2), 0, -0.235, -0.05));
        h.add(t);
        break;
      }
      case "beard": { // close-cropped, with a short full beard
        scalp(0.202, 0.5, -0.38);
        const b = mesh(new THREE.SphereGeometry(0.216, 28, 16, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), m, 0, 0.182, 0.006);
        (b.material as THREE.Material).side = THREE.DoubleSide;
        b.rotation.x = 0.12;
        // (The mustache, with the smile under it.)
        h.add(b, ...[-1, 1].map((q) => { const o = ball(0.034, m, q * 0.035, 0.122, 0.182, 1.35, 0.6, 0.6); o.rotation.z = -q * 0.25; return o; }));
        break;
      }
    }
    this.head.add(h);
  }

  /** A robot: a smooth pale helmet with a cap in their color, a dark visor and two lit eyes. */
  private robotHead(color: number) {
    const h = this.head;
    h.add(ball(0.195, toon(0xdfe5ea), 0, 0.18, 0, 0.98, 1.02, 1));
    const crown = mesh(new THREE.SphereGeometry(0.206, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.34), toon(color), 0, 0.182, 0);
    h.add(crown);
    const visor = mesh(new THREE.SphereGeometry(0.205, 26, 12, Math.PI * 0.5 - 1.05, 2.1, Math.PI * 0.37, Math.PI * 0.25), toon(0x1a1d24), 0, 0.182, 0.002);
    (visor.material as THREE.Material).side = THREE.DoubleSide;
    h.add(visor);
    for (const s of [-1, 1]) {
      const eye = mark(ball(0.026, lit(0xb8fbff), s * 0.066, 0.186, 0.192, 0.85, 1.35, 0.5));
      this.eyes.push(eye);
      const ear = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 18), toon(0x5a6270), s * 0.195, 0.175, 0);
      ear.rotation.z = Math.PI / 2;
      h.add(eye, ear);
    }
  }

  /** What this one made of their suit: a helmet of their own and one thing on the chest or back. */
  private gear(k: Looks, color: number, suit: THREE.Material, pack: THREE.Group) {
    const g = new THREE.Group(), R = HELM_R, acc = toon(k.accColor), metal = toon(METAL), dark = toon(0x4a4038);
    g.position.y = HELM_Y;
    this.chest.add(g);
    const glass = (geo: THREE.BufferGeometry = new THREE.SphereGeometry(R, 40, 28)) => { const o = new THREE.Mesh(geo, helmetGlass()); o.renderOrder = 5; g.add(onLayer1(o)); return o; };
    const both = (o: THREE.Mesh) => { (o.material as THREE.Material).side = THREE.DoubleSide; return o; };
    /** Part of a shell just outside the glass, from the top down to `down` (0..1 of the way), tipped back. */
    const crown = (m: THREE.Material, down: number, tip: number, rr = R * 1.03) => { const c = both(mesh(new THREE.SphereGeometry(rr, 34, 16, 0, Math.PI * 2, 0, Math.PI * down), m)); c.rotation.x = tip; g.add(c); return c; };
    const hoop = (rr: number, tube: number, m: THREE.Material, y = 0) => { const h = mesh(new THREE.TorusGeometry(rr, tube, 8, 36), m, 0, y, 0); return h; };
    const front = (o: THREE.Mesh) => { this.chest.add(o); return o; };
    switch (k.hair) {
      case "crop": { // Pip, always cold: a quilted suit, puffed in rolls
        glass();
        for (const [y, rr] of [[0.15, 0.142], [0.24, 0.152], [0.33, 0.158]]) {
          const roll = front(mesh(new THREE.TorusGeometry(rr, 0.044, 10, 30), suit, 0, y, 0));
          roll.rotation.x = Math.PI / 2; roll.scale.set(1.08, 0.86, 1);
        }
        for (const { sh } of this.arms) for (const y of [-0.05, -0.13]) { const o = mesh(new THREE.TorusGeometry(0.05, 0.026, 8, 18), suit, 0, y, 0); o.rotation.x = Math.PI / 2; sh.add(o); }
        break;
      }
      case "buns": { // Dot hears everything: a listening dish on each side
        glass();
        for (const s of [-1, 1]) {
          const d = new THREE.Group(); d.position.set(s * R * 0.93, 0.03, 0.06); d.rotation.y = -s * 0.75; // (turned a little forward)
          const dish = both(mesh(new THREE.SphereGeometry(0.15, 26, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), acc, s * 0.16, 0, 0)); dish.rotation.z = s * Math.PI / 2;
          const stem = mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.06, 14), dark, s * 0.02, 0, 0); stem.rotation.z = Math.PI / 2;
          d.add(dish, stem, ball(0.03, toon(CLOTH), s * 0.12, 0, 0));
          g.add(d);
        }
        break;
      }
      case "curls": { // Bramble: an old copper diving helmet, bolts and all
        const cu = toon(0xc27a45);
        glass();
        crown(cu, 0.27, -0.5);
        const rim = hoop(R * 0.86, 0.036, cu, 0.0); rim.position.z = 0.15; rim.rotation.x = -0.12; g.add(rim);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; g.add(ball(0.024, toon(0xe7b27c), Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, 0.185 - Math.sin(a) * 0.03)); }
        for (const s of [-1, 1]) { const st = front(mesh(new THREE.BoxGeometry(0.045, 0.24, 0.03), dark, s * 0.085, 0.27, 0.118)); st.rotation.x = -0.07; front(ball(0.024, toon(0xe7b27c), s * 0.085, 0.17, 0.14)); }
        break;
      }
      case "beard": { // Tock: a hard hat with a lamp, sealed on; a tool in the pocket
        glass();
        crown(suit, 0.5, -0.56, R * 1.03);
        const lip = hoop(R * 1.02, 0.024, toon(shade(color, 0.6))); lip.rotation.x = Math.PI / 2 - 0.56; g.add(lip);
        const lampBody = mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 18), dark, 0, 0.27, 0.285); lampBody.rotation.x = Math.PI / 2 - 0.5;
        const lens = mark(mesh(new THREE.SphereGeometry(0.05, 16, 10), lit(0xffeaa8), 0, 0.283, 0.31)); lens.scale.z = 0.5;
        g.add(lampBody, lens);
        front(mesh(new THREE.BoxGeometry(0.12, 0.1, 0.035), dark, 0.045, 0.2, 0.128));
        const sp = front(mesh(new THREE.CapsuleGeometry(0.015, 0.1, 4, 8), metal, 0.06, 0.27, 0.135)); sp.rotation.z = -0.18;
        break;
      }
      case "bob": { // Moss: a big glass jar with a cork, and something growing on the air pack
        const pr = [[0.2, -0.29], [0.3, -0.27], [0.325, -0.2], [0.325, 0.2], [0.29, 0.29], [0.19, 0.325], [0.185, 0.36]].map(([x, y]) => new THREE.Vector2(x, y));
        glass(new THREE.LatheGeometry(new THREE.SplineCurve(pr).getPoints(30), 36));
        const lip = hoop(0.187, 0.02, metal, 0.345); lip.rotation.x = Math.PI / 2;
        g.add(lip, mesh(new THREE.CylinderGeometry(0.17, 0.155, 0.08, 24), toon(0xc99a62), 0, 0.375, 0));
        const leaf = toon(0x6cc06a), sprig = new THREE.Group(); sprig.position.set(0.11, 0.16, -0.05);
        sprig.add(mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 8), toon(0x4d8a4a), 0.1, 0.17, -0.02));
        sprig.children[0].rotation.z = -0.5;
        for (const [x, y, a] of [[0.1, 0.22, 0.6], [0.25, 0.27, -1.1], [0.2, 0.38, -0.2]]) { const l = ball(0.062, leaf, x, y, -0.02, 0.62, 1.25, 0.35); l.rotation.z = a; sprig.add(l); }
        pack.add(sprig);
        break;
      }
      case "tail": { // Clover, first one there: a racer's crest and a little wing each side
        glass();
        const crest = mesh(new THREE.TorusGeometry(R * 1.03, 0.045, 8, 30, Math.PI * 0.95), suit); crest.rotation.set(0, -Math.PI / 2, 0); crest.rotation.order = "YXZ"; crest.rotation.z = Math.PI * 0.33;
        g.add(crest);
        const wing = new THREE.Shape();
        wing.moveTo(0, -0.03); wing.quadraticCurveTo(0.09, 0.1, 0.24, 0.23); wing.quadraticCurveTo(0.27, 0.13, 0.2, 0.09);
        wing.quadraticCurveTo(0.24, 0.06, 0.17, 0.02); wing.quadraticCurveTo(0.18, -0.03, 0.1, -0.05); wing.quadraticCurveTo(0.03, -0.07, 0, -0.03);
        for (const s of [-1, 1]) {
          const w = mesh(new THREE.ExtrudeGeometry(wing, { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), acc, s * R * 0.97, 0, 0.02);
          w.rotation.y = s > 0 ? 0.55 : Math.PI - 0.55; g.add(w); // (out to the side, swept back)
        }
        const sash = front(mesh(new THREE.TorusGeometry(0.152, 0.022, 8, 28), acc, 0, 0.27, 0)); sash.rotation.set(Math.PI / 2, 0.62, 0); sash.scale.set(1.12, 0.9, 1);
        break;
      }
      case "swoop": { // Finn the flyer: a fleece collar and a gold visor pushed up
        glass();
        const v = both(mesh(new THREE.SphereGeometry(R * 1.05, 34, 14, Math.PI * 0.5 - 1.5, 3, Math.PI * 0.14, Math.PI * 0.27), toon(0xe8ad3c, 0x7a4a10, 0.4)));
        v.rotation.x = -0.35; g.add(v);
        for (const s of [-1, 1]) { const p = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 18), dark, s * (R + 0.012), 0.05, 0); p.rotation.z = Math.PI / 2; g.add(p); }
        for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2; front(ball(0.064, toon(0xf3e4c2), Math.cos(a) * 0.2, 0.425 + (i % 2) * 0.014, Math.sin(a) * 0.185)); }
        break;
      }
      case "braid": { // Juno: a knitted hat pulled right over the helmet, and a jumper's harness
        glass();
        crown(acc, 0.48, -0.54, R * 1.04);
        const roll = hoop(R * 1.0, 0.046, toon(shade(k.accColor, 0.82)), 0.02); roll.rotation.x = Math.PI / 2 - 0.54; roll.position.z = -0.01;
        g.add(roll, ball(0.085, toon(CLOTH), 0, R * 1.03, -0.15));
        for (const s of [-1, 1]) { const st = front(mesh(new THREE.BoxGeometry(0.04, 0.33, 0.026), dark, 0, 0.26, 0.128)); st.rotation.set(-0.07, 0, s * 0.62); }
        front(ball(0.045, toon(0xe8ad3c), 0, 0.26, 0.142, 1, 1, 0.5));
        break;
      }
    }
  }

  private accessory(k: Looks, robot: boolean) {
    // (Dot's headphones, Finn's cap and Juno's hat went into their helmets: see `gear`.)
    if (!robot && (k.acc === "headphones" || k.acc === "cap" || k.acc === "beanie")) return;
    const m = toon(k.accColor), h = this.head;
    if (k.acc === "scarf") {
      const wrap = mesh(new THREE.TorusGeometry(robot ? 0.15 : 0.205, 0.056, 10, 28), m, 0, 0.44, 0.01);
      wrap.rotation.x = Math.PI / 2 - 0.1;
      const t = new THREE.Group();
      t.position.set(0.09, 0.44, robot ? -0.16 : -0.24);
      t.add(mesh(new THREE.BoxGeometry(0.095, 0.3, 0.036), m, 0, -0.125, 0));
      this.scarf = t;
      this.chest.add(wrap, t);
    } else if (k.acc === "beanie") {
      const c = mesh(new THREE.SphereGeometry(0.222, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.47), m, 0, 0.215, -0.016);
      c.rotation.x = -0.24; c.scale.y = 1.08;
      const roll = mesh(new THREE.TorusGeometry(0.214, 0.03, 8, 30), toon(shade(k.accColor, 0.82)), 0, 0.232, -0.014);
      roll.rotation.x = Math.PI / 2 - 0.24;
      h.add(c, roll);
    } else if (k.acc === "cap") {
      const c = mesh(new THREE.SphereGeometry(0.219, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), m, 0, 0.225, -0.012);
      c.rotation.x = -0.12; c.scale.y = 0.88;
      const brim = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.018, 28, 1, false, -Math.PI / 2, Math.PI), toon(shade(k.accColor, 0.7)), 0, 0.262, 0.14);
      brim.rotation.x = 0.14;
      h.add(c, brim);
    } else if (k.acc === "headphones") {
      const band = mesh(new THREE.TorusGeometry(0.222, 0.02, 8, 26, Math.PI), toon(0x3a404c), 0, 0.19, -0.01);
      h.add(band);
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.05, 20), m, s * 0.212, 0.17, -0.005);
        cup.rotation.z = Math.PI / 2;
        h.add(cup);
      }
    } else if (k.acc === "goggles") {
      // Pushed up on the forehead.
      const strap = mesh(new THREE.TorusGeometry(0.196, 0.013, 8, 30), toon(0x3a2f28), 0, 0.27, -0.01);
      strap.rotation.x = Math.PI / 2 - 0.22; h.add(strap);
      for (const s of [-1, 1]) {
        const rim = mesh(new THREE.TorusGeometry(0.046, 0.016, 8, 20), m, s * 0.056, 0.315, 0.165);
        const glass = mark(mesh(new THREE.CircleGeometry(0.044, 20), toon(0xbfe6ea), s * 0.056, 0.315, 0.166));
        rim.rotation.x = glass.rotation.x = -0.5;
        h.add(rim, glass);
      }
    } else if (k.acc === "glasses" && !robot) {
      for (const s of [-1, 1]) h.add(mark(mesh(new THREE.TorusGeometry(0.047, 0.01, 8, 22), m, s * 0.068, 0.185, 0.186)));
      h.add(mark(mesh(new THREE.BoxGeometry(0.045, 0.012, 0.012), m, 0, 0.19, 0.2)));
    } else if (k.acc === "band") {
      const b = mesh(new THREE.CylinderGeometry(0.209, 0.213, 0.045, 30, 1, true), m, 0, 0.262, -0.006);
      (b.material as THREE.Material).side = THREE.DoubleSide;
      b.rotation.x = -0.16;
      h.add(b);
    }
  }
  private scarf: THREE.Group | null = null;

  // ---------------------------------------------------------------- moving

  /** Face a direction on the floor (dx, dz). */
  faceTo(dx: number, dz: number) { if (Math.hypot(dx, dz) > 1e-4) this.wantYaw = Math.atan2(dx, dz); }
  faceYaw(y: number) { this.wantYaw = y; }
  /** Turn at once (a cut). */
  snapYaw(y: number) { this.wantYaw = this.yaw = y; }

  /** Hold something: in front in both hands, or `high` over the head (a big box). */
  carry(obj: THREE.Object3D | null, high = false) {
    if (obj === this.carried) return;
    if (this.carried) this.body.remove(this.carried);
    this.carried = obj;
    this.high = high;
    if (obj) { obj.position.set(0, high ? 1.62 : 0.86, high ? 0.04 : 0.34); this.body.add(obj); }
  }

  update(t: number, dt: number) {
    const d = Math.atan2(Math.sin(this.wantYaw - this.yaw), Math.cos(this.wantYaw - this.yaw));
    this.yaw += d * Math.min(1, dt * 11);
    this.root.rotation.y = this.yaw;
    const ease = (v: number, to: number, r: number) => v + (to - v) * (1 - Math.exp(-r * dt));
    const k = this.k;
    k.walk = ease(k.walk, this.walking ? 1 : 0, 12);
    k.work = ease(k.work, this.working && !this.walking ? 1 : 0, 10);
    k.carry = ease(k.carry, this.carried ? 1 : 0, 14);
    k.pose = ease(k.pose, this.pose === "stand" ? 0 : 1, 8);
    const p = t * 11.5 + this.phase, idle = t * 1.9 + this.phase, w = k.walk;
    const beat = Math.sin(t * 10.5 + this.phase);
    this.body.position.y = Math.abs(Math.cos(p)) * 0.055 * w + this.hop - k.work * (0.03 + Math.abs(beat) * 0.02);
    this.chest.position.y = 0.58 + Math.sin(idle) * 0.004 * (1 - w);
    this.chest.rotation.set(0.12 * w + k.work * (0.3 + beat * 0.05), Math.sin(p) * 0.13 * w, Math.sin(p) * 0.035 * w);
    this.head.rotation.set(-0.1 * w + this.headPitch - k.work * 0.08 + Math.sin(idle * 0.7) * 0.02 - (this.high ? 0.12 * k.carry : 0), this.headYaw - Math.sin(p) * 0.1 * w + Math.sin(idle * 0.37) * 0.12 * (1 - w) * (1 - k.work), 0);
    this.legs.forEach(({ hip, knee }, i) => {
      const s = i ? 1 : -1, sw = Math.sin(p) * s;
      hip.rotation.x = -sw * 0.72 * w - k.work * 0.16;
      hip.rotation.z = (1 - w) * s * 0.035;
      // (The knee folds as the leg swings forward, and straightens to land.)
      knee.rotation.x = Math.max(0, Math.cos(p) * s) * 1.05 * w + 0.1 * w + k.work * 0.2;
    });
    this.arms.forEach(({ sh, el }, i) => {
      const s = i ? 1 : -1, sw = Math.sin(p) * s;
      // Hanging, a little out from the sides; swinging against the legs.
      let ax = sw * 0.75 * w, az = s * (0.13 + 0.05 * w), ex = -(0.2 + 0.75 * w);
      // Working: hands busy in front, taking turns.
      const b = Math.sin(t * 10.5 + this.phase + (i ? Math.PI : 0));
      ax += (-0.75 + b * 0.35 - ax) * k.work; ex += (-0.95 - b * 0.35 - ex) * k.work;
      if (k.pose > 0.01) {
        const [px, pz, pe] = this.pose === "helm" ? [-0.95, s * 0.08, -0.55] : this.pose === "gun" ? [-1.25, s * -0.1, -0.35]
          : this.pose === "cheer" ? [-2.75 + b * 0.18, s * 0.72, -0.1] : this.pose === "warm" ? [-1.0 + Math.sin(idle + i) * 0.04, s * 0.02, -0.45]
          : this.pose === "point" ? (i ? [-1.55, 0.05, -0.05] : [0, s * 0.13, -0.2]) : [ax, az, ex];
        ax += (px - ax) * k.pose; az += (pz - az) * k.pose; ex += (pe - ex) * k.pose;
      }
      const [cx, cz, ce] = this.high ? [-2.95, s * 0.62, 0.05] : [-0.7, s * -0.02, -0.95];
      ax += (cx - ax) * k.carry; az += (cz - az) * k.carry; ex += (ce - ex) * k.carry;
      sh.rotation.set(ax, 0, az);
      el.rotation.x = ex;
    });
    const blink = (t * 0.31 + this.phase) % 1 > 0.972 ? 0.12 : 1;
    const open = Math.max(0.1, blink * (1 - this.shut * 0.92));
    this.eyes.forEach((e) => { e.scale.y = open * (e.userData.y ??= e.scale.y); });
    if (this.tail) { this.tail.rotation.x = 0.1 + w * 0.35 + Math.abs(Math.sin(p)) * 0.18 * w; this.tail.rotation.z = Math.sin(p) * 0.22 * w + Math.sin(idle) * 0.03; }
    if (this.scarf) { this.scarf.rotation.x = 0.12 + w * 0.75 + Math.sin(t * 7 + this.phase) * 0.12 * w; this.scarf.rotation.z = Math.sin(t * 5 + this.phase) * 0.08 * (0.3 + w); }
  }
}
