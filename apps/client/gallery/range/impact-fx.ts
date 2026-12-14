import { Engine } from "@babylonjs/core/Engines/engine";
import { Light } from "@babylonjs/core/Lights/light";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "@scenurgy/contracts";
import { burstSlots, impactFragment, impactVertex } from "./impact-shader";

import { plumeStream, plumeNoise } from "../rendering/plume-stream";

/** Maximum active lifetime, including the last fleck's stagger and a
 * small rounding margin. The caller may stop requesting frames afterwards. */
const duration = 2.13;

/** @param scene - Existing local range. A spare fourth light is optional.
 * @param group - Model rendering group; orbital previews use 1.
 * @returns One disposable effect controller. The host supplies elapsed time
 * and reset notifications. This code never writes to the damage session. */
export function createImpactFx(scene: Scene, group = 1) {
  const mesh = plumeStream(scene, group, burstSlots, [10, 40, 1], "Impact plumes and sparks");
  const material = new ShaderMaterial(
    "Impact vapour",
    scene,
    { vertexSource: impactVertex, fragmentSource: impactFragment },
    {
      attributes: ["position", "uv"],
      uniforms: ["view", "projection", "origins", "directions", "clocks"],
      samplers: ["eddies"],
      needAlphaBlending: true,
    },
  );
  const origins = new Array<number>(burstSlots * 4).fill(0);
  const directions = new Array<number>(burstSlots * 4).fill(0);
  const clocks = new Array<number>(burstSlots * 4).fill(-1);
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Engine.ALPHA_PREMULTIPLIED_PORTERDUFF;
  material.setTexture("eddies", plumeNoise(scene));
  material.setArray4("origins", origins);
  material.setArray4("directions", directions);
  material.setArray4("clocks", clocks);
  mesh.material = material;
  // Keep the same shader variant between hits, even when the practical has
  // faded to zero. A busy stage retains all its existing lighting instead.
  const lamp =
    scene.lights.length < 4 ? new PointLight("Impact practical", Vector3.Zero(), scene) : undefined;
  if (lamp) {
    lamp.intensity = 0;
    lamp.falloffType = Light.FALLOFF_GLTF;
    lamp.intensityMode = Light.INTENSITYMODE_LUMINOUSINTENSITY;
    lamp.specular = lamp.diffuse;
  }
  let sequence = 0,
    disposed = false,
    flash = 0,
    peak = 0;

  /** Clear all slots and the pool cursor so replay has the same particle
   * pattern. No source arrays or world materials are owned here. */
  function reset() {
    clocks.fill(-1);
    sequence = flash = peak = 0;
    if (disposed) return;
    mesh.setEnabled(false);
    if (lamp) lamp.intensity = 0;
  }

  return {
    /** @param point - Actual selected surface position in scene coordinates.
     * @param outward - Nonzero surface normal; oriented toward free space.
     * @param radius - Positive visual footprint supplied by the damage result.
     * @param intensity - Unitless art control, clamped to [0,1].
     * @param cool - Cyan plasma instead of the amber profile. Malformed event
     * data is ignored and cannot consume a valid event's slot. */
    burst(point: Vec3, outward: Vec3, radius: number, intensity: number, cool = false) {
      const len = Math.hypot(...outward);
      if (
        disposed ||
        !Number.isFinite(len) ||
        len < 1e-8 ||
        !point.every(Number.isFinite) ||
        !(radius > 0) ||
        !Number.isFinite(radius) ||
        !Number.isFinite(intensity)
      )
        return;
      const gain = Math.max(0, Math.min(1, intensity));
      if (gain === 0) return;
      const i = 4 * (sequence % burstSlots);
      for (let k = 0; k < 3; k++) {
        origins[i + k] = point[k] ?? 0;
        directions[i + k] = (outward[k] ?? 0) / len;
      }
      origins[i + 3] = radius;
      clocks[i] = 0;
      clocks[i + 1] = gain;
      clocks[i + 2] = 1 + (sequence % 4093);
      clocks[i + 3] = Number(cool);
      sequence++;
      mesh.setEnabled(true);
      if (lamp) {
        // One live flash can colour the existing PBR surface. The reach and
        // display scale follow the model, never the current zoom level.
        const lift = (0.64 * radius) / len;
        lamp.position.set(
          point[0] + lift * outward[0],
          point[1] + lift * outward[1],
          point[2] + lift * outward[2],
        );
        if (cool) lamp.diffuse.set(0.11, 0.56, 1);
        else lamp.diffuse.set(1, 0.32, 0.06);
        lamp.radius = 0.15 * radius;
        lamp.range = radius * 4;
        peak = (0.75 + 2.85 * gain) * radius * radius;
        flash = 1;
        lamp.intensity = peak;
      }
    },
    /** @param dtSeconds - Time since the previous paint in seconds, not ms.
     * @returns Whether to keep the host awake. No timers or independent
     * render loop survive a pause, reset or departure from the range. */
    update(dtSeconds: number): boolean {
      if (disposed || !mesh.isEnabled()) return false;
      const step = Number.isFinite(dtSeconds) && dtSeconds > 0 ? dtSeconds : 0;
      let active = false;
      for (let i = 0; i < clocks.length; i += 4) {
        const age = clocks[i] ?? -1;
        if (age < 0) continue;
        const next = age + step * (clocks[i + 3] === 1 ? 1.3 : 1);
        if (next >= duration) clocks[i] = -1;
        else {
          clocks[i] = next;
          active = true;
        }
      }
      if (lamp && flash > 0) {
        flash = Math.max(0, flash - step / 0.54);
        lamp.intensity = peak * flash * flash * flash;
      }
      if (!active) mesh.setEnabled(false);
      return active;
    },
    reset,
    /** Release only this controller's resources. Safe on repeated exit. */
    dispose() {
      if (disposed) return;
      disposed = true;
      lamp?.dispose();
      mesh.dispose(false, true);
    },
  };
}
