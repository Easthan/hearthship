// Space: round stars on three depth layers, and the moon.
import * as THREE from "three";

let dotTexture: THREE.Texture | null = null;
function dot() {
  if (!dotTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fill();
    dotTexture = new THREE.CanvasTexture(c);
  }
  return dotTexture;
}

export function space(scene: THREE.Scene) {
  scene.background = new THREE.Color(0x0b0a12);
  const stars: THREE.Points[] = [];
  const mk = (n: number, y: number, size: number, spread: number) => {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * spread; pos[i * 3 + 1] = y; pos[i * 3 + 2] = (Math.random() - 0.5) * spread; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf3ead0, size, map: dot(), sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }));
    p.layers.set(1);
    p.userData.spread = spread;
    p.userData.base = size;
    scene.add(p);
    stars.push(p);
  };
  mk(260, -12, 2.2, 70); mk(400, -30, 1.6, 110); mk(600, -70, 1.2, 200);
  return stars;
}

export function moon() {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 512;
  const x = c.getContext("2d")!;
  x.fillStyle = "#cfc5b0"; x.fillRect(0, 0, 1024, 512);
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) {
    const cx = r() * 1024, cy = 60 + r() * 392, rad = 6 + r() * r() * 60;
    x.fillStyle = "#e8dfca"; x.beginPath(); x.ellipse(cx - rad * 0.12, cy - rad * 0.12, rad * 1.06, rad, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#9e9480"; x.beginPath(); x.ellipse(cx, cy, rad, rad * 0.92, 0, 0, Math.PI * 2); x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(34, 64, 40), new THREE.MeshToonMaterial({ map: tex, gradientMap: undefined, bumpMap: tex, bumpScale: 3 }));
  return m;
}

