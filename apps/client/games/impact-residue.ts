import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { plumeNoise, plumeStream } from "../gallery/rendering/plume-stream";
import { residueFragment, residueVertex, slots } from "./residue-shader";

type Point = Readonly<{ x: number; y: number; z: number }>;
/** Presentation input in inertial world coordinates. Size is an authored
 * visual radius, never a constraint or a source of gameplay events. */
interface Plume {
  readonly position: Point;
  readonly direction: Point;
  readonly velocity?: Point;
  readonly size: number;
  readonly burst?: boolean;
  /** A small non-luminous puff from an independently verified aperture. */
  readonly quiet?: boolean;
}
const finite = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

/** @param scene - Owner of this session's transient draw.
 * @returns Fixed slots of drifting residue. One depth-tested stream combines
 * obscuring gas and luminous filaments. No object IDs, extra render targets,
 * gameplay queries, per-effect lights, timers or independently ticking scene. */
export function impactResidue(scene: Scene) {
  const mesh = plumeStream(scene, 0, slots, [8, 3, 1], "Drifting impact residue");
  const material = new ShaderMaterial(
    "Impact residue",
    scene,
    { vertexSource: residueVertex, fragmentSource: residueFragment },
    {
      attributes: ["position", "uv"],
      uniforms: ["view", "projection", "centres", "flows", "ages"],
      samplers: ["eddies"],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
  material.setTexture("eddies", plumeNoise(scene));
  const centres = new Array<number>(slots * 4).fill(0);
  const flows = new Array<number>(slots * 4).fill(0);
  const ages = new Array<number>(slots * 4).fill(-1);
  material.setArray4("centres", centres);
  material.setArray4("flows", flows);
  material.setArray4("ages", ages);
  mesh.material = material;

  // Keep world-space centres as doubles until *after* subtracting the
  // current flight origin. Capture source motion by value at admission.
  const live = Array.from({ length: slots }, (_, index) => ({
    i: 4 * index,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: -1,
    span: 1,
    hot: 1,
    burst: false,
    quiet: false,
  }));
  let sequence = 0,
    active = 0,
    disposed = false;
  function reset() {
    active = sequence = 0;
    for (const p of live) p.age = -1;
    ages.fill(-1);
    if (!disposed) mesh.setEnabled(false);
  }
  return {
    get active() {
      return active;
    },
    /** @param cue - Acknowledged visual contact, not speculative input.
     * Prefer to recycle the most faded small puff, preserving long bursts. */
    emit(cue: Plume) {
      const { position, direction, velocity, size, burst = false, quiet = false } = cue;
      const len = Math.hypot(direction.x, direction.y, direction.z);
      if (
        disposed ||
        !finite(position) ||
        (velocity && !finite(velocity)) ||
        !Number.isFinite(len) ||
        len < 1e-8 ||
        !(size > 0) ||
        !Number.isFinite(size)
      )
        return;
      let slot = live[0],
        score = -Infinity;
      for (const p of live) {
        if (p.age < 0) {
          slot = p;
          break;
        }
        const fade = p.age / p.span - (p.burst ? 0.75 : 0);
        if (fade > score) {
          slot = p;
          score = fade;
        }
      }
      if (!slot) return;
      if (slot.age < 0) active++;
      slot.age = 0;
      slot.burst = burst;
      slot.quiet = quiet && !burst;
      slot.span = burst ? 7.6 : quiet ? 2.85 : 4.8;
      slot.hot = burst ? 1.85 : 1.1;
      slot.x = position.x;
      slot.y = position.y;
      slot.z = position.z;
      slot.vx = velocity?.x ?? 0;
      slot.vy = velocity?.y ?? 0;
      slot.vz = velocity?.z ?? 0;
      const i = slot.i;
      centres[i + 3] = size;
      flows[i] = direction.x / len;
      flows[i + 1] = direction.y / len;
      flows[i + 2] = direction.z / len;
      flows[i + 3] = 1 + (sequence++ % 4093);
    },
    /** @param camera - Local scene camera; zoom and resize need no new buffers.
     * @param origin - Current world origin of the rebased scene.
     * @param dt - Elapsed simulation seconds. Zero still refreshes the origin. */
    frame(camera: TargetCamera, origin: Point, dt: number) {
      if (!active || disposed) return;
      const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
      let visible = false;
      for (const p of live) {
        if (p.age < 0) continue;
        const i = p.i;
        ages[i] = -1;
        p.age += step;
        if (p.age >= p.span) {
          p.age = -1;
          active--;
          continue;
        }
        const x = p.x - origin.x + p.vx * p.age;
        const y = p.y - origin.y + p.vy * p.age;
        const z = p.z - origin.z + p.vz * p.age;
        // Skip distant, already-clipped clouds without pausing their clocks.
        const limit = camera.maxZ + 6 * Number(centres[i + 3]);
        if (
          camera.maxZ > 0 &&
          Math.max(
            Math.abs(x - camera.position.x),
            Math.abs(y - camera.position.y),
            Math.abs(z - camera.position.z),
          ) >
            limit * 2
        )
          continue;
        centres[i] = x;
        centres[i + 1] = y;
        centres[i + 2] = z;
        ages[i] = p.age / p.span;
        ages[i + 1] = p.age / p.hot;
        ages[i + 2] = p.quiet ? -1 : Number(p.burst);
        ages[i + 3] = p.age;
        visible = true;
      }
      mesh.setEnabled(visible);
    },
    reset,
    dispose() {
      if (disposed) return;
      reset();
      disposed = true;
      mesh.dispose(false, true);
    },
  };
}
