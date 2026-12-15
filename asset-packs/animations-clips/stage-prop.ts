import type { AssetRig, GalleryMesh } from "@scenurgy/asset-sdk";
import type { ClipId } from "./retarget";
import { direction, minus, type XYZ } from "./rotation";

// Donor FK for the authored outward pulse uses the anatomical left arm.
export const stagePalm = "leftHand";
const cues: ReadonlySet<ClipId> = new Set([
  "relaxed-stage-prop",
  "stage-prop-pulse",
  "stage-prop-enter",
  "stage-prop-exit",
]);
export function usesStageProp(id: ClipId): boolean {
  return cues.has(id);
}

/** Decorative cue only. Not a projectile, contact, targeting or gameplay event. */
export function pulseAt(id: ClipId, phase: number): number {
  if (id !== "stage-prop-pulse" || phase < 0.23 || phase > 0.66) return 0;
  const t = (phase - 0.23) / 0.43;
  return 0.85 * Math.sin(Math.PI * t) ** 2;
}

function cross([a, b, c]: XYZ, [x, y, z]: XYZ): XYZ {
  return [b * z - c * y, c * x - a * z, a * y - b * x];
}

/**
 * Closed solid foam mock prop and coloured indicator, skinned wholly to the
 * displayed actor's palm. No moving mechanism, real design or physical proxy.
 * Use actual target hand pivots, not the donor mannequin's coordinates.
 */
function mount(rig: AssetRig) {
  const j = rig.joints.findIndex(({ id }) => id === stagePalm);
  const wrist = rig.joints[j]?.at;
  const knuckle = rig.joints.find(({ id }) => id === "leftMiddle1")?.at;
  if (!wrist || !knuckle) return undefined;
  const forward = direction(minus(knuckle, wrist));
  const side = direction(cross(Math.abs(forward[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1], forward));
  const up = cross(forward, side);
  const centre: XYZ = [
    wrist[0] + forward[0] * 0.075 + up[0] * 0.006,
    wrist[1] + forward[1] * 0.075 + up[1] * 0.006,
    wrist[2] + forward[2] * 0.075 + up[2] * 0.006,
  ];
  return { j, wrist, forward, side, up, centre };
}

/** Same local emitter datum for the harmless glowing tile and game-stage FX. */
export function stageEmitter(rig: AssetRig): XYZ | undefined {
  const m = mount(rig);
  if (!m) return undefined;
  return [
    m.centre[0] + m.forward[0] * 0.197 - m.wrist[0],
    m.centre[1] + m.forward[1] * 0.197 - m.wrist[1],
    m.centre[2] + m.forward[2] * 0.197 - m.wrist[2],
  ];
}
export function stageProp(rig: AssetRig): readonly GalleryMesh[] {
  const m = mount(rig);
  if (!m) return [];
  const { j, forward, side, up, centre } = m;
  const box = (
    key: string,
    midpoint: number,
    depth: number,
    width: number,
    thickness: number,
    color: XYZ,
    emission = 0,
  ): GalleryMesh => {
    const positions = new Float32Array(24);
    for (let i = 0; i < 8; i++) {
      const x = (i & 1 ? 0.5 : -0.5) * width,
        y = (i & 2 ? 0.5 : -0.5) * thickness;
      const z = midpoint + (i & 4 ? 0.5 : -0.5) * depth;
      positions.set(
        [
          centre[0] + x * side[0] + y * up[0] + z * forward[0],
          centre[1] + x * side[1] + y * up[1] + z * forward[1],
          centre[2] + x * side[2] + y * up[2] + z * forward[2],
        ],
        i * 3,
      );
    }
    const joints = new Float32Array(32),
      weights = new Float32Array(32);
    for (let i = 0; i < 8; i++) {
      joints[i * 4] = j;
      weights[i * 4] = 1;
    }
    return {
      part: "stage-prop",
      material: key,
      color,
      emission,
      roughness: 0.68,
      positions,
      indices: new Uint16Array([
        0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1,
        3, 5, 3, 7, 5,
      ]),
      skin: { indices: joints, weights, morphs: [] },
    };
  };
  return [
    box("stage-foam", 0.065, 0.23, 0.034, 0.026, [0.18, 0.32, 0.52]),
    box("stage-light-cap", 0.187, 0.02, 0.034, 0.032, [0.17, 0.85, 1], 0.21),
  ];
}
