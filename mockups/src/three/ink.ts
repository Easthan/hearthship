// The inked-storybook look for 3D: render the lit scene, render normals + depth, then one
// full-screen pass draws ink outlines (with a little hand-drawn wobble that "boils"), hatches
// the shadows, lays paper grain over everything, and lets the Devourer eat the edge it comes from.
// Two cheap helpers feed it: soft contact shadows (where things meet or tuck under each other, from
// the depth picture, at half size) and a glow round really bright things (a small blurred chain).
import * as THREE from "three";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Contact shadows: how far a point sits below the average of points either side of it (in pairs, so
 *  a tilted floor doesn't shade itself). Samples much nearer than it are another thing passing over,
 *  not a corner: they don't count. */
const aoFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform vec2 res;
uniform float near;
uniform float far;
/** Picture heights per meter at one meter away. */
uniform float proj;
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
void main() {
  float raw = texture2D(tDepth, vUv).r;
  if (raw > 0.99999) { gl_FragColor = vec4(1.0); return; }
  float z0 = lin(raw);
  // A 4x4 turn of the pattern, blurred away when it's read.
  vec2 ip = mod(floor(gl_FragCoord.xy), 4.0);
  float turn = mod(ip.x * 5.0 + ip.y * 3.0 + ip.x * ip.y * 7.0, 16.0) / 16.0 * 0.7854;
  float occ = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float rad = i < 4 ? 0.3 : 0.95;
    float a = fi * 0.7854 + turn + (i < 4 ? 0.0 : 0.39);
    vec2 o = vec2(cos(a) * res.y / res.x, sin(a)) * min(0.09, rad * proj / z0);
    float z1 = lin(texture2D(tDepth, vUv + o).r), z2 = lin(texture2D(tDepth, vUv - o).r);
    float d1 = z0 - z1, d2 = z0 - z2, lim = rad * 3.2;
    if (d1 > lim || d2 > lim) continue;
    float dip = 0.5 * (max(d1, -lim) + max(d2, -lim)) / rad;
    occ += smoothstep(0.06, 0.75, dip);
  }
  gl_FragColor = vec4(vec3(1.0 - occ / 8.0), 1.0);
}`;

/** The glow chain: a soft 4-tap shrink (the first step keeps only the really bright), then a
 *  tent-shaped grow that adds each size to the next. */
const downFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 texel;
uniform float bright;
vec3 pick(vec2 o) {
  vec3 c = clamp(texture2D(tSrc, vUv + o * texel).rgb, 0.0, 4.0);
  if (bright <= 0.0) return c;
  float m = max(c.r, max(c.g, c.b));
  return c * smoothstep(bright, bright * 2.2, m) / (1.0 + m * 0.35);
}
void main() {
  gl_FragColor = vec4((pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.25, 1.0);
}`;
const upFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 texel;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += (texture2D(tSrc, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tSrc, vUv - vec2(texel.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, texel.y)).rgb + texture2D(tSrc, vUv - vec2(0.0, texel.y)).rgb) * 2.0;
  c += texture2D(tSrc, vUv + texel).rgb + texture2D(tSrc, vUv - texel).rgb + texture2D(tSrc, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tSrc, vUv + vec2(-texel.x, texel.y)).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
}`;

const frag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tAo;
uniform sampler2D tBloom;
uniform vec2 aoTexel;
uniform float aoAmt;
uniform float bloomAmt;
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
/** The side the dark comes from (screen uv direction; (-1, 0) = the left edge). */
uniform vec2 devourDir;
uniform float hatchAmt;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }

void main() {
  vec2 px = scale / res;
  // Line wobble: a gentle, steady hand-drawn offset (no boil, so nothing shimmers).
  vec2 wob = (vec2(vnoise(vUv * vec2(40.0, 22.0)), vnoise(vUv * vec2(40.0, 22.0) + 17.0)) - 0.5) * 1.2 * px;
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
  float edge = max(smoothstep(0.08, 0.4, de / max(1.0, d0 * 0.04)), smoothstep(0.25, 1.0, ne));

  vec3 c = clamp(texture2D(tColor, vUv).rgb, 0.0, 60.0);
  c += texture2D(tBloom, vUv).rgb * bloomAmt;
  // Bright light rolls off softly and keeps its colour (only the very hottest pales toward white),
  // so a lit moon or a pale hull still shows its shading instead of burning out flat.
  float mx = max(c.r, max(c.g, c.b));
  if (mx > 0.65) {
    float to = 0.65 + 0.35 * (1.0 - exp(-(mx - 0.65) * 1.5));
    c *= to / mx;
    c = mix(c, vec3(to), smoothstep(3.0, 14.0, mx) * 0.6);
  }
  c = pow(c, vec3(1.0 / 2.2));
  // Contact shadows, cool and never black; glowing things don't take them.
  float ao = (texture2D(tAo, vUv + aoTexel).r + texture2D(tAo, vUv - aoTexel).r
    + texture2D(tAo, vUv + vec2(aoTexel.x, -aoTexel.y)).r + texture2D(tAo, vUv + vec2(-aoTexel.x, aoTexel.y)).r) * 0.25;
  ao = smoothstep(0.0, 0.7, 1.0 - ao) * aoAmt * (1.0 - smoothstep(0.75, 1.0, max(c.r, max(c.g, c.b))) * 0.6);
  c *= mix(vec3(1.0), vec3(0.38, 0.32, 0.44), ao);
  float lum = dot(c, vec3(0.299, 0.587, 0.114));

  // Hatching in screen space, as if drawn over the frame.
  vec2 fp = gl_FragCoord.xy / scale;
  float wig = vnoise(fp * 0.045) * 3.0;
  float f1 = fract((fp.x + fp.y + wig) / 7.0);
  float l1 = 1.0 - smoothstep(0.1, 0.2, abs(f1 - 0.5));
  // Only the deepest shadows on and around the ship get a light hatch; the moon and sky stay clean.
  float nearShip = 1.0 - smoothstep(118.0, 134.0, d0);
  float h1 = 1.0 - smoothstep(0.06, 0.16, lum);
  c = mix(c, ink, l1 * h1 * 0.28 * hatchAmt * nearShip);

  // Paper: warm tint and fibre.
  float paper = vnoise(fp * 0.15) * 0.6 + vnoise(fp * 0.03) * 0.4;
  c *= 0.965 + 0.05 * paper;
  c = mix(c, c * vec3(1.04, 1.0, 0.9), 0.55);

  c = mix(c, ink, clamp(edge, 0.0, 1.0) * 0.95);

  // The Devourer: a ragged, breathing dark edge on the side it comes from.
  // (Measured from the corner it comes from, so a slanted front doesn't black out a whole corner.)
  float eu = 0.5 * (abs(devourDir.x) + abs(devourDir.y)) - dot(vUv - 0.5, devourDir);
  float ev = 0.5 + dot(vUv - 0.5, vec2(devourDir.y, -devourDir.x));
  float ex = devourAmt * (0.11 + vnoise(vec2(ev * 5.0, time * 0.15)) * 0.09 + sin(ev * 14.0 + time * 0.7) * 0.008 + sin(time * 0.4) * 0.006);
  float m = smoothstep(ex - 0.05, ex + 0.005, eu);
  float glow = exp(-abs(eu - ex - 0.01) * 38.0) * m;
  c = mix(devour, c, m) + devourGlow * glow * 0.22 * devourAmt;

  // Vignette
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.7;

  gl_FragColor = vec4(c, 1.0);
}
`;

/** Called with true just before the normals are drawn, false right after: for things that need their
 *  own material in that pass (`allowOverride` false), like the wreck's two clipped halves. */
export const inNormals = new Set<(on: boolean) => void>();

export class InkPipeline {
  private rt: THREE.WebGLRenderTarget;
  private nrt: THREE.WebGLRenderTarget;
  private out: THREE.WebGLRenderTarget;
  private fxaa: THREE.ShaderMaterial;
  private fxaaScene = new THREE.Scene();
  private normalMat = new THREE.MeshNormalMaterial();
  private quad: THREE.Mesh;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  uniforms: Record<string, THREE.IUniform>;
  private ao = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  private aoMat: THREE.ShaderMaterial;
  /** The glow chain, big to small. */
  private chain = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }));
  private downMat: THREE.ShaderMaterial;
  private upMat: THREE.ShaderMaterial;
  private passScene = new THREE.Scene();
  private pass: THREE.Mesh;

  constructor(private renderer: THREE.WebGLRenderer, opts: { devour?: boolean } = {}) {
    this.rt = new THREE.WebGLRenderTarget(2, 2, { samples: 2, type: THREE.HalfFloatType });
    const depth = new THREE.DepthTexture(2, 2);
    this.nrt = new THREE.WebGLRenderTarget(2, 2, { depthTexture: depth });
    this.out = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.fxaa = new THREE.ShaderMaterial({ ...FXAAShader, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), depthTest: false, depthWrite: false });
    this.fxaa.uniforms.tDiffuse.value = this.out.texture;
    const fq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fxaa);
    fq.frustumCulled = false;
    this.fxaaScene.add(fq);
    const plain = { vertexShader: vert, depthTest: false, depthWrite: false } as const;
    this.aoMat = new THREE.ShaderMaterial({ ...plain, fragmentShader: aoFrag, uniforms: { tDepth: { value: depth }, res: { value: new THREE.Vector2(2, 2) }, near: { value: 0.1 }, far: { value: 400 }, proj: { value: 1 } } });
    this.downMat = new THREE.ShaderMaterial({ ...plain, fragmentShader: downFrag, uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, bright: { value: 0 } } });
    this.upMat = new THREE.ShaderMaterial({ ...plain, fragmentShader: upFrag, blending: THREE.AdditiveBlending, transparent: true, uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() } } });
    this.pass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.aoMat);
    this.pass.frustumCulled = false;
    this.passScene.add(this.pass);
    this.uniforms = {
      tAo: { value: this.ao.texture },
      tBloom: { value: this.chain[0].texture },
      aoTexel: { value: new THREE.Vector2() },
      aoAmt: { value: 0.8 },
      bloomAmt: { value: 0.5 },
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
      devourDir: { value: new THREE.Vector2(-1, 0) },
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
    this.out.setSize(w, h);
    const half = [Math.ceil(w / 2), Math.ceil(h / 2)] as const;
    this.ao.setSize(...half);
    (this.uniforms.aoTexel.value as THREE.Vector2).set(1 / half[0], 1 / half[1]);
    (this.aoMat.uniforms.res.value as THREE.Vector2).set(w, h);
    // The chain's sizes follow the picture's shape, not its sharpness: the glow looks the same on any screen.
    this.chain.forEach((t, i) => t.setSize(Math.round((540 * w) / h) >> i, 540 >> i));
    (this.fxaa.uniforms.resolution.value as THREE.Vector2).set(1 / w, 1 / h);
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
    for (const f of inNormals) f(true);
    camera.layers.set(0);
    const cc = r.getClearColor(new THREE.Color());
    const ca = r.getClearAlpha();
    r.setClearColor(0x8080ff, 1);
    r.setRenderTarget(this.nrt);
    r.render(scene, camera);
    r.setClearColor(cc, ca);
    for (const f of inNormals) f(false);
    scene.overrideMaterial = null;
    scene.background = bg;
    camera.layers.enableAll();

    // Contact shadows, then the glow chain.
    const run = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => { this.pass.material = m; r.setRenderTarget(to); r.render(this.passScene, this.postCam); };
    this.aoMat.uniforms.near.value = camera.near;
    this.aoMat.uniforms.far.value = camera.far;
    this.aoMat.uniforms.proj.value = 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    run(this.aoMat, this.ao);
    let src: THREE.WebGLRenderTarget = this.rt;
    this.chain.forEach((t, i) => {
      this.downMat.uniforms.tSrc.value = src.texture;
      (this.downMat.uniforms.texel.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      this.downMat.uniforms.bright.value = i ? 0 : 1.1;
      run(this.downMat, t);
      src = t;
    });
    const auto = r.autoClear;
    r.autoClear = false; // growing adds to what's there
    for (let i = this.chain.length - 1; i > 0; i--) {
      const from = this.chain[i];
      this.upMat.uniforms.tSrc.value = from.texture;
      (this.upMat.uniforms.texel.value as THREE.Vector2).set(1 / from.width, 1 / from.height);
      run(this.upMat, this.chain[i - 1]);
    }
    r.autoClear = auto;

    // Ink pass, then FXAA to smooth what's left of the stair-steps.
    r.setRenderTarget(this.out);
    r.render(this.postScene, this.postCam);
    r.setRenderTarget(null);
    r.render(this.fxaaScene, this.postCam);
  }
}
