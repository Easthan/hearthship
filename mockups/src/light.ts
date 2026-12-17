// 2D lighting: lights are drawn additively into a light map (ambient + lamps), and the lit layer is
// multiplied by it. The ship really sits in the dark; only what a lamp reaches shows its color.
import { Filter, GlProgram, RenderTexture, Texture } from "pixi.js";

const vertex = /* glsl */ `
in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vScreen;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

void main(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  vScreen = position;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
}
`;

const fragment = /* glsl */ `
in vec2 vTextureCoord;
in vec2 vScreen;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uLight;
uniform vec4 uMap;
uniform float uBoost;

void main(void) {
  vec4 c = texture(uTexture, vTextureCoord);
  vec2 uv = (vScreen - uMap.xy) / uMap.zw;
  vec3 l = texture(uLight, uv).rgb;
  // Lights can push a little past 1.0 for a warm "hot" look near lamps.
  vec3 lit = c.rgb * l * uBoost;
  finalColor = vec4(lit, c.a);
}
`;

export function createLightFilter(map: RenderTexture | Texture) {
  return new Filter({
    glProgram: GlProgram.from({ vertex, fragment, name: "hearthship-light" }),
    resources: {
      lightUniforms: {
        uMap: { value: new Float32Array([0, 0, 1920, 1080]), type: "vec4<f32>" },
        uBoost: { value: 1.18, type: "f32" },
      },
      uLight: map.source,
    },
  });
}
