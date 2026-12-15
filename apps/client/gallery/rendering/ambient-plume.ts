import type { GalleryPlumeOutlet } from "@scenurgy/asset-sdk";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { plumeNoise, plumeStream } from "./plume-stream";

export type AmbientOutlet = GalleryPlumeOutlet;

const limit = 16;
const puffs = 10;
const valid = (o: AmbientOutlet) =>
  o.part &&
  Array.isArray(o.origin) && o.origin.length === 3 &&
  o.origin.every(Number.isFinite) &&
  Number.isFinite(o.radius) &&
  o.radius > 0 &&
  o.radius <= 25 &&
  Number.isInteger(o.seed) &&
  o.seed >= 0 &&
  o.seed <= 0xffffffff &&
  Number.isFinite(o.rate) &&
  o.rate > 0 &&
  o.rate <= 1 &&
  Number.isFinite(o.shade) &&
  o.shade >= 0 &&
  o.shade <= 1 &&
  Number.isFinite(o.drift) &&
  Math.abs(o.drift) <= 8;

const vertex = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view;
uniform mat4 projection;
uniform vec4 sources[${limit}];
uniform vec4 motion[${limit}];
uniform float seconds;
uniform float night;
varying vec2 corner;
varying vec3 form;
void main() {
  int slot = int(uv.x + 0.5);
  vec4 source = sources[slot];
  vec4 state = motion[slot];
  corner = position.xy;
  if (source.w <= 0.0 || state.x <= 0.0) {
    form = vec3(0.0);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float phase = (uv.y + 0.4) / float(${puffs});
  float cycle = seconds * (0.08 + state.x * 0.06) + phase + state.y;
  float t = fract(cycle);
  float seed = fract(state.y + (uv.y + 2.0 * floor(cycle)) * 0.618034);
  float r = source.w;
  vec3 offset = vec3(
    state.w * t * t * (0.85 + 1.20 * r) + sin(seed * 33.0) * t * r * 0.75,
    r * (0.14 + 4.50 * t + 2.2 * t * t),
    sin(seed * 49.0) * t * r * 0.68
  );
  vec4 centre = view * vec4(source.xyz + offset, 1.0);
  centre.xy += position.xy * r * (0.55 + t * (1.55 + 0.25 * seed));
  gl_Position = projection * centre;
  float alpha = smoothstep(0.01, 0.095, t) * (1.0 - smoothstep(0.37, 1.0, t));
  form = vec3(state.x * alpha * 0.28, mix(state.z, 1.0, night * 0.55), seed + t * 0.12);
}`;

const fragment = `
precision highp float;
uniform sampler2D eddies;
varying vec2 corner;
varying vec3 form;
void main() {
  vec2 g = corner * 0.5 + vec2(form.z, -form.z) + 0.5;
  float turbulence = texture2D(eddies, g).g * 0.64 +
    texture2D(eddies, g * 2.7 + 0.41).b * 0.36;
  float distance = length(corner) + (turbulence - 0.48) * 0.35;
  float alpha = form.x * (1.0 - smoothstep(0.38, 0.96, distance));
  float grey = mix(0.88, 0.46, form.y) * (0.86 + turbulence * 0.21);
  gl_FragColor = vec4(vec3(grey, grey * 1.01, grey * 1.025) * alpha, alpha);
}`;

/** One owner per scene. Rebind only on asset mount or streamed page changes;
 * runtime animation is analytic in time rather than a per-emitter particle
 * system. The host passes origins in its *current render frame*. */
export function ambientPlume(scene: Scene, group: number) {
  let active = 0;
  let draws: ReturnType<typeof plumeStream> | undefined;
  let material: ShaderMaterial | undefined;
  const sources = new Array<number>(limit * 4).fill(0),
    motion = new Array<number>(limit * 4).fill(0);
  function allocate() {
    draws = plumeStream(scene, group, limit, [puffs], "Ambient exhaust");
    material = new ShaderMaterial(
      "Ambient exhaust",
      scene,
      { vertexSource: vertex, fragmentSource: fragment },
      {
        attributes: ["position", "uv"],
        uniforms: [
          "view",
          "projection",
          "seconds",
          "night",
          "sources",
          "motion",
        ],
        samplers: ["eddies"],
        needAlphaBlending: true,
      },
    );
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    material.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
    material.setTexture("eddies", plumeNoise(scene));
    draws.material = material;
    return material;
  }
  return {
    set(outlets: readonly AmbientOutlet[]) {
      active = 0;
      sources.fill(0);
      motion.fill(0);
      for (const o of outlets) {
        if (!o || !valid(o)) continue;
        const i = active * 4;
        sources.splice(i, 4, ...o.origin, o.radius);
        motion.splice(
          i,
          4,
          o.rate,
          ((o.seed >>> 0) % 8191) / 8191,
          o.shade,
          o.drift,
        );
        if (++active === limit) break;
      }
      if (!active) {
        draws?.setEnabled(false);
        return;
      }
      const shader = material ?? allocate();
      shader.setArray4("sources", sources);
      shader.setArray4("motion", motion);
      draws?.setEnabled(true);
    },
    get active() {
      return active;
    },
    frame(seconds: number, night: number) {
      if (!active || !material) return;
      // A bounded clock stays precise even during a long editing session.
      material.setFloat(
        "seconds",
        Number.isFinite(seconds) ? seconds % 8192 : 0,
      );
      material.setFloat(
        "night",
        Number.isFinite(night) ? Math.max(0, Math.min(1, night)) : 0,
      );
    },
    dispose() {
      active = 0;
      draws?.dispose();
      material?.dispose(false, true);
      draws = undefined;
      material = undefined;
    },
  };
}
