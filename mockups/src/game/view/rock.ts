// Rock you can feel: one painted material for every rock out in the world (canyon walls, islands,
// drifting boulders, ore, belts). The bumps, craters and cracks come from one shared sheet laid on
// from three sides (so any shape takes it without seams), lit in three storybook steps by the same
// far-off sun as the planets, with a little of the ship's own lamplight on top.
import * as THREE from "three";
import { toonGradient } from "../../three/kit";
import { rockSheet } from "../../three/noise";

/** The sun of far-off things, as the camera sees it (upper left, a little toward us). */
export const SUN_VIEW = "normalize(vec3(-0.72, 0.5, 0.42))";

export interface RockOpts {
  /** Meters one sheet covers (big = big features). */
  size?: number;
  /** How deep the bumps read. */
  bump?: number;
  /** The shadow side's colour. */
  night?: number;
  /** How much of the ship's lamplight it takes. */
  lamp?: number;
  /** Molten cracks: their colour (0 = dark cracks). */
  molten?: number;
  emissive?: number;
  emissiveIntensity?: number;
}

const cache = new Map<string, THREE.MeshToonMaterial>();
export function rock(color: number, o: RockOpts = {}) {
  const { size = 5, bump = 1, night = 0x2c2636, lamp = 0.35, molten = 0, emissive = 0, emissiveIntensity = 1 } = o;
  const key = [color, size, bump, night, lamp, molten, emissive, emissiveIntensity].join("|");
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), emissive, emissiveIntensity });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRock: { value: rockSheet() }, uTile: { value: 1 / size }, uBump: { value: bump }, uNight: { value: new THREE.Color(night) }, uLamp: { value: lamp }, uMolten: { value: new THREE.Color(molten) } });
    sh.vertexShader = sh.vertexShader
      .replace("void main() {", "varying vec3 vRp;\nvarying vec3 vRn;\nvoid main() {")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      vec3 rs = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
      vRp = position * rs;
      vRn = normal / rs;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", `uniform sampler2D uRock;
      uniform float uTile;
      uniform float uBump;
      uniform vec3 uNight;
      uniform float uLamp;
      uniform vec3 uMolten;
      uniform mat4 modelViewMatrix;
      varying vec3 vRp;
      varying vec3 vRn;
      void main() {`)
      .replace("#include <opaque_fragment>", `{
        vec3 rn = normalize(vRn);
        vec3 w = pow(abs(rn), vec3(4.0));
        w /= w.x + w.y + w.z;
        vec3 q = vRp * uTile;
        vec4 a = texture2D(uRock, q.zy + 0.31), b = texture2D(uRock, q.xz), c = texture2D(uRock, q.xy + 0.67);
        vec2 sa = a.rg * 2.0 - 1.0, sb = b.rg * 2.0 - 1.0, sc = c.rg * 2.0 - 1.0;
        vec3 slope = vec3(0.0, sa.g, sa.r) * w.x + vec3(sb.r, 0.0, sb.g) * w.y + vec3(sc.r, sc.g, 0.0) * w.z;
        vec3 bn = normalize(rn - slope * uBump * 1.6);
        vec3 vn = normalize(normalize(modelViewMatrix[0].xyz) * bn.x + normalize(modelViewMatrix[1].xyz) * bn.y + normalize(modelViewMatrix[2].xyz) * bn.z);
        float tone = a.b * w.x + b.b * w.y + c.b * w.z;
        float crack = a.a * w.x + b.a * w.y + c.a * w.z;
        float sd = dot(vn, ${SUN_VIEW});
        float day = smoothstep(0.1, 0.17, sd), full = smoothstep(0.6, 0.66, sd);
        vec3 base = diffuseColor.rgb * (0.84 + 0.2 * smoothstep(0.42, 0.47, tone) + 0.14 * smoothstep(0.62, 0.67, tone));
        vec3 dark = base * mix(uNight * 2.2, vec3(0.42), 0.35);
        vec3 col = mix(dark, base * mix(0.8, 1.22, full), day);
        col *= 1.0 - 0.6 * smoothstep(0.25, 0.6, crack);
        // The ship's own light, held down so a rock close by never outshines the hull.
        vec3 lampC = outgoingLight - totalEmissiveRadiance;
        float mx = max(max(lampC.r, lampC.g), max(lampC.b, 0.001));
        col += lampC * min(1.0, 0.45 / mx) * uLamp;
        float hot = step(0.001, uMolten.r);
        col = mix(col, col + uMolten * 0.12, hot * smoothstep(0.0, 0.3, crack));
        col = mix(col, uMolten * mix(1.0, 2.6, smoothstep(0.55, 0.9, crack)), hot * smoothstep(0.2, 0.34, crack));
        outgoingLight = col + totalEmissiveRadiance;
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "rock";
  cache.set(key, m);
  return m;
}
