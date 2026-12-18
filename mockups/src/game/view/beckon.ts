// "This needs you": a pulse you can see from the couch (design: one clear goal at a time, the
// station that needs you pulses). A thick bright ring on the deck, a ripple running out of it and,
// for the urgent ones (trouble aboard, the Core wanting its surge), a fat arrow bobbing over it.
// Ship frame; the owner positions `root` and calls update each frame.
import * as THREE from "three";
import { onLayer1 } from "../../three/kit";
import { additive, damp } from "./common";

const ringGeo = new THREE.RingGeometry(0.74, 0.92, 48);
const edgeGeo = new THREE.RingGeometry(0.68, 0.98, 48);
const rippleGeo = new THREE.RingGeometry(0.88, 1, 48);
/** Solid paint (not additive: additive washes out on a pale deck). */
const paint = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
let arrowGeo: THREE.BufferGeometry | null = null;
function arrow() {
  if (arrowGeo) return arrowGeo;
  // A chunky down-pointing arrow: a short shaft on a wide head (extruded, so it inks well).
  const s = new THREE.Shape();
  s.moveTo(0, -0.5); s.lineTo(0.46, 0.02); s.lineTo(0.18, 0.02); s.lineTo(0.18, 0.42);
  s.lineTo(-0.18, 0.42); s.lineTo(-0.18, 0.02); s.lineTo(-0.46, 0.02); s.closePath();
  arrowGeo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false });
  arrowGeo.translate(0, 0, -0.08);
  arrowGeo.scale(1.6, 1.6, 1);
  return arrowGeo;
}

export class Beckon {
  root = new THREE.Group();
  private ring: THREE.Mesh;
  private edge: THREE.Mesh;
  private ripples: THREE.Mesh[] = [];
  private arrow: THREE.Mesh | null = null;
  private k = 0;
  constructor(color: number, urgent: boolean, size = 1) {
    // A dark rim under a bright band, so it reads on a pale deck and a dark one alike.
    this.edge = onLayer1(new THREE.Mesh(edgeGeo, paint(0x140f1c)));
    this.edge.rotation.x = -Math.PI / 2;
    this.edge.position.y = 0.055;
    this.ring = onLayer1(new THREE.Mesh(ringGeo, paint(color)));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.065;
    this.ring.renderOrder = 1;
    this.root.add(this.edge, this.ring);
    for (let i = 0; i < 2; i++) {
      const r = onLayer1(new THREE.Mesh(rippleGeo, i ? additive(color, 0) : paint(color)));
      r.rotation.x = -Math.PI / 2;
      r.position.y = 0.05;
      this.root.add(r);
      this.ripples.push(r);
    }
    if (urgent) {
      // Bright and solid (on the ink layer, so it gets a dark outline and reads on any floor).
      this.arrow = new THREE.Mesh(arrow(), new THREE.MeshBasicMaterial({ color }));
      this.arrow.rotation.x = -0.55; // lean toward the camera
      this.root.add(this.arrow);
    }
    this.root.scale.setScalar(size);
    this.root.visible = false;
  }
  /** on: it needs someone now. ph: a per-thing phase so neighbours don't pulse in step. */
  update(on: boolean, t: number, dt: number, ph = 0) {
    this.k = damp(this.k, on ? 1 : 0, on ? 8 : 5, dt);
    const k = this.k;
    this.root.visible = k > 0.02;
    if (!this.root.visible) return;
    const pulse = 0.5 + Math.sin(t * 6 + ph) * 0.5;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = k * (0.8 + pulse * 0.2);
    (this.edge.material as THREE.MeshBasicMaterial).opacity = k * 0.55;
    this.ring.scale.setScalar(1 + pulse * 0.08);
    this.edge.scale.setScalar(1 + pulse * 0.08);
    this.ripples.forEach((r, i) => {
      const p = (t * 0.9 + ph * 0.1 + i * 0.5) % 1;
      r.scale.setScalar(0.85 + p * 1.1);
      (r.material as THREE.MeshBasicMaterial).opacity = k * (1 - p) * 0.75;
    });
    if (this.arrow) {
      const bob = Math.abs(Math.sin(t * 4 + ph));
      this.arrow.position.y = 2.3 + bob * 0.6;
      this.arrow.scale.setScalar(k * (0.9 + (1 - bob) * 0.12));
      this.arrow.visible = k > 0.3;
    }
  }
  dispose() { this.root.removeFromParent(); }
}
