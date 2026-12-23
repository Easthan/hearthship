// The crew: slim, very simple storybook figures in spacesuits they made themselves. A few smooth
// pieces and nothing fiddly: one body, plain arms and legs that bend, mitts, boots, an air pack; a
// round head with two dot eyes and ONE shape of hair. The suit is the player's own color (that is what
// families look for). What tells them apart is the helmet (`gear`): one idea each, readable by its
// outline. Robots share the body and the same two dark eyes,
// with a smooth helmet head. FACES ARE FLAT PAINT: no lamp, fire or flash ever tints a face or its eyes
// (Ethan, 22 Dec: "why am I seeing the player's eyes changing?"). Same interface as the old
// gumdrop (three/kit.ts Bean, still used by the first mockup pages).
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
const HELM_Y = 0.675, HELM_R = 0.272;
let glassMat: THREE.ShaderMaterial | null = null;
/** Storybook glass: clear in the middle, a pale band and an ink line round the edge, one bright lick
 *  up on the brow (never over the eyes). */
function helmetGlass() {
  return (glassMat ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { pale: { value: new THREE.Color(0xd6f1f2) }, ink: { value: new THREE.Color(INKY) } },
    vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: `uniform vec3 pale; uniform vec3 ink; varying vec3 n; varying vec3 v;
      void main(){
        vec3 N = normalize(n); float f = 1. - abs(dot(N, normalize(v)));
        float a = .008 + .24 * smoothstep(.45, .74, f), l = smoothstep(.73, .76, f);
        vec3 c = mix(pale, ink, l); a = mix(a, .92, l);
        float d = dot(N, normalize(vec3(-.6, .68, .42))), g = smoothstep(.955, .962, d) * (1. - smoothstep(.988, .992, dot(N, normalize(vec3(-.52, .62, .56)))));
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
  private yaw = 0; private wantYaw = 0;
  private phase = Math.random() * 10;
  private carried: THREE.Object3D | null = null;
  private high = false;
  private k = { walk: 0, work: 0, pose: 0, carry: 0 };

  constructor(color: number, k: Looks, ringColor = color, robot = false) {
    const suit = toon(color), pale = toon(robot ? 0x59616e : CLOTH);
    // Legs: the suit's color gone darker, so they always read against any deck.
    const legs = toon(robot ? 0x7d8794 : new THREE.Color(0x2b2c38).lerp(new THREE.Color(color), 0.5).getHex());
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.076, 0.6, 0);
      hip.add(cap(0.07, 0.24, legs, -0.12));
      const knee = new THREE.Group(); knee.position.y = -0.26;
      knee.add(cap(0.07, 0.14, legs, -0.08), ball(0.092, pale, 0, -0.25, 0.03, 0.92, 0.92, 1.3));
      hip.add(knee);
      this.legs.push({ hip, knee });
      this.body.add(hip);
    }
    // One smooth body, hips to neck.
    const prof = [[0, -0.06], [0.1, -0.05], [0.142, 0.02], [0.144, 0.14], [0.15, 0.27], [0.142, 0.38], [0.1, 0.45], [0, 0.47]].map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
    const trunk = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(28).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 30), suit);
    trunk.scale.set(1.12 * k.wide, 1, 0.88);
    const pack = mesh(new THREE.CapsuleGeometry(0.105, 0.12, 8, 18), pale, 0, 0.23, -0.165);
    pack.scale.set(1.15, 1, 0.75);
    this.chest.position.y = 0.58;
    this.chest.add(trunk, pack);
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.172 * k.wide, 0.36, 0);
      sh.add(cap(0.054, 0.2, suit, -0.1));
      const el = new THREE.Group(); el.position.y = -0.2;
      el.add(cap(0.054, 0.1, suit, -0.05), ball(0.064, pale, 0, -0.165, 0));
      sh.add(el);
      this.arms.push({ sh, el });
      this.chest.add(sh);
    }
    this.head.position.y = HELM_Y - 0.01;
    if (robot) this.robotHead(color); else { this.face(k); this.gear(k, suit, pack); }
    if (k.acc === "scarf") this.addScarf(toon(k.accColor)); else {
      const seal = mesh(new THREE.TorusGeometry(robot ? 0.105 : 0.165, 0.03, 10, 30), toon(METAL), 0, HELM_Y - (robot ? 0.2 : 0.222), 0);
      seal.rotation.x = Math.PI / 2;
      if (k.hair !== "swoop" || robot) this.chest.add(seal);
    }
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

  /** A round head, two dot eyes, one shape of hair. (Evenly lit: no hard shadows across a face.) */
  private face(k: Looks) {
    const h = this.head, ink = lit(INKY), flat = (c: number) => toon(c, c, 0.22), hair = flat(k.hairColor);
    const soft = (o: THREE.Mesh) => { o.castShadow = o.receiveShadow = false; h.add(o); return o; };
    soft(ball(0.18, lit(shade(k.skin, 0.94)), 0, 0, 0, 1, 0.97, 0.97));
    for (const s of [-1, 1]) this.eyes.push(soft(ball(0.031, ink, s * 0.064, -0.008, 0.163, 0.85, 1.55, 0.5)));
    /** The hair: a cap tipped back off the face; `down` is how far it comes at the back. */
    const cover = (r: number, down: number, tip: number) => {
      const c = soft(mesh(new THREE.SphereGeometry(r, 32, 20, 0, Math.PI * 2, 0, Math.PI * down), hair));
      (c.material as THREE.Material).side = THREE.DoubleSide;
      c.rotation.x = tip;
    };
    const lump = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rz = 0) => { soft(ball(r, hair, x, y, z, sx, sy, sz)).rotation.z = rz; };
    switch (k.hair) {
      case "crop": cover(0.193, 0.5, -0.6); lump(0.06, 0.02, 0.17, 0.075, 1.3, 0.8, 1, -0.3); break;
      case "buns": cover(0.193, 0.5, -0.55); for (const s of [-1, 1]) lump(0.06, s * 0.13, 0.165, -0.03); break;
      case "curls": lump(0.208, 0, 0.042, -0.048); break;
      case "beard": {
        const b = soft(mesh(new THREE.SphereGeometry(0.203, 32, 18, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.42), hair, 0, 0.002, 0.01));
        (b.material as THREE.Material).side = THREE.DoubleSide;
        break;
      }
      case "bob": cover(0.2, 0.68, -0.8); break;
      case "tail": cover(0.193, 0.5, -0.6); lump(0.07, 0, 0.07, -0.185, 0.9, 1.25, 0.8); break;
      case "swoop": cover(0.19, 0.5, -0.65); lump(0.095, 0.03, 0.15, 0.06, 1.35, 0.62, 1, -0.25); break;
      case "braid": cover(0.193, 0.55, -0.65); lump(0.065, 0, -0.09, -0.185); break;
    }
  }

  /** A robot: a smooth grey helmet with a cap in their color, and the same eyes as everyone on a pale
   *  face plate (flat paint: it looks the same in any light). */
  private robotHead(color: number) {
    const h = this.head;
    h.add(ball(0.19, toon(0xa9b2bd)));
    h.add(mesh(new THREE.SphereGeometry(0.2, 30, 14, 0, Math.PI * 2, 0, Math.PI * 0.34), toon(color)));
    const visor = mesh(new THREE.SphereGeometry(0.2, 28, 12, Math.PI * 0.5 - 1.05, 2.1, Math.PI * 0.37, Math.PI * 0.25), lit(0xe9edf0));
    (visor.material as THREE.Material).side = THREE.DoubleSide;
    h.add(mark(visor));
    for (const s of [-1, 1]) {
      const eye = mark(ball(0.031, lit(INKY), s * 0.066, 0.0, 0.187, 0.85, 1.55, 0.5));
      this.eyes.push(eye);
      h.add(eye);
    }
  }

  /** The helmet this one made: clear glass and one idea. */
  private gear(k: Looks, suit: THREE.Material, pack: THREE.Object3D) {
    const g = new THREE.Group(), R = HELM_R, acc = toon(k.accColor);
    g.position.y = HELM_Y;
    this.chest.add(g);
    // (Nothing up here throws a shadow on the face.)
    const add = (o: THREE.Mesh, both = false) => { o.castShadow = false; if (both) (o.material as THREE.Material).side = THREE.DoubleSide; g.add(o); return o; };
    const glass = (geo: THREE.BufferGeometry = new THREE.SphereGeometry(R, 44, 30)) => { const o = new THREE.Mesh(geo, helmetGlass()); o.renderOrder = 5; g.add(onLayer1(o)); };
    /** A shell over the glass, from the top down to `down`, tipped back off the face. */
    const shell = (m: THREE.Material, down: number, tip: number, r = R * 1.03) => { add(mesh(new THREE.SphereGeometry(r, 36, 18, 0, Math.PI * 2, 0, Math.PI * down), m), true).rotation.x = tip; };
    if (k.hair !== "bob") glass();
    switch (k.hair) {
      case "crop": break; // Pip: a plain bowl and a big scarf
      case "buns": // Dot: a listening dish each side
        for (const s of [-1, 1]) {
          const d = add(mesh(new THREE.SphereGeometry(0.1, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), acc, s * (R + 0.075), 0.01, 0.02), true);
          d.rotation.set(0, -s * 0.6, s * Math.PI / 2, "YXZ");
        }
        break;
      case "curls": { // Bramble: a copper diving helmet
        const cu = toon(0xc27a45), rim = add(mesh(new THREE.TorusGeometry(R * 0.84, 0.03, 10, 40), cu, 0, 0, R * 0.52));
        rim.rotation.x = -0.06;
        shell(cu, 0.3, -0.75);
        break;
      }
      case "beard": // Tock: a hard hat with a lamp
        shell(suit, 0.42, -0.42);
        add(mesh(new THREE.SphereGeometry(0.045, 18, 12), lit(0xffeaa8), 0, R * 0.78, R * 0.7));
        break;
      case "bob": { // Moss: a glass jar with a cork, and a sprout on the air pack
        const pr = [[0.14, -0.225], [0.225, -0.21], [0.25, -0.14], [0.25, 0.14], [0.22, 0.215], [0.15, 0.24]].map(([x, y]) => new THREE.Vector2(x, y));
        glass(new THREE.LatheGeometry(new THREE.SplineCurve(pr).getPoints(30), 40));
        add(mesh(new THREE.CylinderGeometry(0.15, 0.135, 0.075, 26), toon(0xc99a62), 0, 0.262, 0));
        const leaf = toon(0x6cc06a);
        for (const [x, y, a] of [[0.15, 0.2, -0.75], [0.09, 0.25, -0.05]]) { const l = ball(0.06, leaf, x, y, -0.03, 0.6, 1.5, 0.45); l.rotation.z = a; pack.add(l); }
        break;
      }
      case "tail": { // Clover: a little wing each side
        const wing = new THREE.Shape();
        wing.moveTo(0, -0.05); wing.quadraticCurveTo(0.05, 0.09, 0.19, 0.17); wing.quadraticCurveTo(0.21, -0.02, 0.07, -0.07); wing.quadraticCurveTo(0.02, -0.08, 0, -0.05);
        for (const s of [-1, 1]) {
          const w = add(mesh(new THREE.ExtrudeGeometry(wing, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }), acc, s * R * 0.96, 0.01, 0));
          w.scale.set(0.82, 0.92, 1);
          w.rotation.y = s > 0 ? 0.45 : Math.PI - 0.45; // (out to the side, swept back)
        }
        break;
      }
      case "swoop": { // Finn: a gold visor pushed up, and a fleece collar
        shell(toon(0xe8ad3c, 0x7a4a10, 0.4), 0.3, 0.3);
        const wool = mesh(new THREE.TorusGeometry(0.165, 0.06, 12, 30), toon(0xf3e4c2), 0, HELM_Y - 0.235, 0);
        wool.rotation.x = Math.PI / 2; this.chest.add(wool);
        break;
      }
      case "braid": { // Juno: a knitted hat pulled over the helmet
        shell(acc, 0.4, -0.4, R * 1.04);
        const roll = add(mesh(new THREE.TorusGeometry(R * 0.985, 0.034, 10, 38), toon(shade(k.accColor, 0.82)), 0, 0.075, -0.03));
        roll.rotation.x = Math.PI / 2 - 0.4;
        add(ball(0.06, toon(CLOTH), 0, R * 1.02, -0.11));
        break;
      }
    }
  }

  private addScarf(m: THREE.Material) {
    const wrap = mesh(new THREE.TorusGeometry(0.16, 0.055, 12, 30), m, 0, HELM_Y - 0.235, 0);
    wrap.rotation.x = Math.PI / 2 - 0.08;
    const t = this.scarf = new THREE.Group();
    t.position.set(0.07, HELM_Y - 0.24, -0.2);
    t.add(mesh(new THREE.CapsuleGeometry(0.042, 0.2, 6, 12), m, 0, -0.12, 0));
    t.children[0].scale.z = 0.5;
    this.chest.add(wrap, t);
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
    if (obj) { obj.position.set(0, high ? 1.5 : 0.84, high ? 0.04 : 0.32); this.body.add(obj); }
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
    if (this.scarf) { this.scarf.rotation.x = 0.12 + w * 0.75 + Math.sin(t * 7 + this.phase) * 0.12 * w; this.scarf.rotation.z = Math.sin(t * 5 + this.phase) * 0.08 * (0.3 + w); }
  }
}
