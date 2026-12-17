// The inked-storybook look for 3D: render the lit scene, render normals + depth, then one
// full-screen pass draws ink outlines (with a little hand-drawn wobble that "boils"), hatches
// the shadows, lays paper grain over everything, and lets the Devourer eat the left edge.
import * as THREE from "three";

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const frag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform vec2 res;
uniform float scale;
uniform float time;
uniform float near;
uniform float far;
uniform vec3 ink;
uniform vec3 devour;
uniform vec3 devourGlow;
uniform float devourAmt;
uniform float hatchAmt;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }

void main() {
  float tq = floor(time * 6.0);
  vec2 px = scale / res;
  // Line wobble: a slow, low-frequency offset that re-rolls a few times a second (line boil).
  vec2 wob = (vec2(vnoise(vUv * vec2(60.0, 34.0) + tq * 3.1), vnoise(vUv * vec2(60.0, 34.0) + 17.0 + tq * 1.7)) - 0.5) * 2.2 * px;
  vec2 suv = vUv + wob;

  float d0 = lin(texture2D(tDepth, suv).r);
  vec3 n0 = texture2D(tNormal, suv).rgb * 2.0 - 1.0;
  float de = 0.0, ne = 0.0;
  vec2 offs[4];
  offs[0] = vec2(1.0, 0.0); offs[1] = vec2(-1.0, 0.0); offs[2] = vec2(0.0, 1.0); offs[3] = vec2(0.0, -1.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = offs[i] * px;
    float d = lin(texture2D(tDepth, suv + o).r);
    de += abs(d - d0);
    vec3 n = texture2D(tNormal, suv + o).rgb * 2.0 - 1.0;
    ne += 1.0 - dot(n, n0);
  }
  float edge = max(smoothstep(0.12, 0.3, de / max(1.0, d0 * 0.04)), smoothstep(0.35, 0.8, ne));
  // Lines thin out a touch with distance, and break up slightly like a real pen.
  edge *= 0.75 + 0.25 * vnoise(gl_FragCoord.xy / scale * 0.08 + tq);

  vec3 c = texture2D(tColor, vUv).rgb;
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  float lum = dot(c, vec3(0.299, 0.587, 0.114));

  // Hatching in screen space, as if drawn over the frame.
  vec2 fp = gl_FragCoord.xy / scale;
  float wig = vnoise(fp * 0.045) * 3.0;
  float f1 = fract((fp.x + fp.y + wig) / 7.0);
  float f2 = fract((fp.x - fp.y + wig) / 7.0);
  float l1 = 1.0 - smoothstep(0.1, 0.2, abs(f1 - 0.5));
  float l2 = 1.0 - smoothstep(0.1, 0.2, abs(f2 - 0.5));
  float h1 = 1.0 - smoothstep(0.16, 0.34, lum);
  float h2 = 1.0 - smoothstep(0.05, 0.16, lum);
  c = mix(c, ink, l1 * h1 * 0.5 * hatchAmt);
  c = mix(c, ink, l2 * h2 * 0.45 * hatchAmt);

  // Paper: warm tint and fibre.
  float paper = vnoise(fp * 0.9) * 0.5 + vnoise(fp * 0.15) * 0.35 + vnoise(fp * 0.03) * 0.15;
  c *= 0.93 + 0.1 * paper;
  c = mix(c, c * vec3(1.04, 1.0, 0.9), 0.55);

  c = mix(c, ink, clamp(edge, 0.0, 1.0) * 0.95);

  // The Devourer: a ragged, breathing dark edge on the left.
  float ex = devourAmt * (0.11 + vnoise(vec2(vUv.y * 5.0, time * 0.15)) * 0.09 + sin(vUv.y * 14.0 + time * 0.7) * 0.008 + sin(time * 0.4) * 0.006);
  float m = smoothstep(ex - 0.05, ex + 0.005, vUv.x);
  float glow = exp(-abs(vUv.x - ex - 0.01) * 38.0) * m;
  c = mix(devour, c, m) + devourGlow * glow * 0.35 * devourAmt;

  // Vignette
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.7;

  gl_FragColor = vec4(c, 1.0);
}
`;

export class InkPipeline {
  private rt: THREE.WebGLRenderTarget;
  private nrt: THREE.WebGLRenderTarget;
  private normalMat = new THREE.MeshNormalMaterial();
  private quad: THREE.Mesh;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  uniforms: Record<string, THREE.IUniform>;

  constructor(private renderer: THREE.WebGLRenderer, opts: { devour?: boolean } = {}) {
    this.rt = new THREE.WebGLRenderTarget(2, 2, { samples: 4, type: THREE.HalfFloatType });
    const depth = new THREE.DepthTexture(2, 2);
    this.nrt = new THREE.WebGLRenderTarget(2, 2, { depthTexture: depth });
    this.uniforms = {
      tColor: { value: this.rt.texture },
      tNormal: { value: this.nrt.texture },
      tDepth: { value: depth },
      res: { value: new THREE.Vector2(2, 2) },
      scale: { value: 1 },
      time: { value: 0 },
      near: { value: 0.1 },
      far: { value: 400 },
      ink: { value: new THREE.Color(0x16120e) },
      devour: { value: new THREE.Color(0x030205) },
      devourGlow: { value: new THREE.Color(0xb07cff) },
      devourAmt: { value: opts.devour === false ? 0 : 1 },
      hatchAmt: { value: 1 },
    };
    // Colors in the shader are already in display space; keep three.js from converting them.
    for (const k of ["ink", "devour", "devourGlow"]) (this.uniforms[k].value as THREE.Color).convertLinearToSRGB();
    const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.quad.frustumCulled = false;
    this.postScene.add(this.quad);
  }

  setSize(w: number, h: number) {
    this.rt.setSize(w, h);
    this.nrt.setSize(w, h);
    (this.uniforms.res.value as THREE.Vector2).set(w, h);
    this.uniforms.scale.value = Math.max(1, h / 1080) * 1.15;
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) {
    const r = this.renderer;
    this.uniforms.time.value = time;
    this.uniforms.near.value = camera.near;
    this.uniforms.far.value = camera.far;

    camera.layers.enableAll();
    r.setRenderTarget(this.rt);
    r.render(scene, camera);

    // Normals + depth of solid things only (layer 0): glows, stars and floor rings stay out of the ink.
    const bg = scene.background;
    scene.background = null;
    scene.overrideMaterial = this.normalMat;
    camera.layers.set(0);
    const cc = r.getClearColor(new THREE.Color());
    const ca = r.getClearAlpha();
    r.setClearColor(0x8080ff, 1);
    r.setRenderTarget(this.nrt);
    r.render(scene, camera);
    r.setClearColor(cc, ca);
    scene.overrideMaterial = null;
    scene.background = bg;
    camera.layers.enableAll();

    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);
  }
}
