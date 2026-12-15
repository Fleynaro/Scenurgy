import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "./formation";

// An additive second pass over existing panel geometry. Local distance
// from the impact, not distance to the centre of a spherical primitive,
// supplies the disturbance. Hull recesses, open bays and fins stay intact.
const vertexSource = `
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec3 strike;
uniform float radius;
varying vec3 offset;
void main(){
 offset=(position-strike)/radius;
 gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec3 offset;
uniform float phase;
void main(){
 float d=length(offset);
 float wave=0.12+phase*0.94;
 if(d>wave+0.18)discard;
 float ring=1.-smoothstep(0.015,0.12,abs(d-wave));
 float second=1.-smoothstep(0.01,0.055,abs(d-wave*0.66));
 float core=exp(-d*d*13.)*(1.-phase);
 float flicker=0.83+0.17*sin(42.*d-21.*phase);
 float fade=(1.-smoothstep(.26,1.,phase))*flicker;
 vec3 colour=mix(vec3(.02,.26,1.),vec3(.32,.89,1.),ring+0.18*core);
 gl_FragColor=vec4(colour,fade*(.17+ring*.77+.53*second+.78*core));
}`;

/** @param scene - Owner of this transient draw pass.
 * @param meshes - Already mounted hull draws with the same authoring frame.
 * @param size - Measured circumradius. No generated sphere or copied texture.
 * @returns One pulse per hull. A new flash refreshes the oldest local effect;
 * shared vertex/index buffers and only nearby pages contribute. */
export function shieldLayer(scene: Scene, meshes: readonly Mesh[], size: number) {
  const shader = new ShaderMaterial(
    "fleet.field",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position"],
      uniforms: ["worldViewProjection", "strike", "radius", "phase"],
      needAlphaBlending: true,
    },
  );
  shader.backFaceCulling = false;
  shader.alphaMode = Constants.ALPHA_ADD;
  shader.disableDepthWrite = true;
  shader.zOffset = -2;
  const radius = size * 0.32;
  const point = new Vector3();
  shader.setFloat("radius", radius);
  const draws = meshes.flatMap((source) => {
    const geometry = source.geometry;
    if (!geometry) return [];
    const draw = new Mesh("fleet.field.surface", scene);
    draw.parent = source.parent;
    draw.isPickable = false;
    geometry.applyToMesh(draw);
    draw.material = shader;
    draw.setEnabled(false);
    return [{ draw, box: source.getBoundingInfo().boundingBox }];
  });
  let age = 1;
  return {
    /** @param local - Builder-local flash point. Keep it attached throughout drift. */
    pulse(local: Vec3) {
      point.copyFromFloats(local.x, local.y, local.z);
      shader.setVector3("strike", point);
      shader.setFloat("phase", 0);
      for (const { draw, box } of draws) {
        const { minimum: a, maximum: b } = box;
        const distance = Math.hypot(
          Math.max(a.x - point.x, 0, point.x - b.x),
          Math.max(a.y - point.y, 0, point.y - b.y),
          Math.max(a.z - point.z, 0, point.z - b.z),
        );
        draw.setEnabled(distance < radius * 1.25);
      }
      age = 0;
    },
    /** @param dt - Simulated seconds; zero while paused.
     * @param clear - Death or reset ends even an already mounted flash. */
    frame(dt: number, clear: boolean) {
      if (age >= 1) return;
      age = clear ? 1 : Math.min(1, age + dt / 0.86);
      if (age === 1) for (const { draw } of draws) draw.setEnabled(false);
      else shader.setFloat("phase", age);
    },
    dispose() {
      for (const { draw } of draws) draw.dispose();
      shader.dispose();
    },
  };
}
