import type { AssetRig, GalleryMesh } from "@scenurgy/asset-sdk";
import { rotate, type XYZ, type XYZW } from "./rotation";

interface WeightedPoint {
  readonly joint: number;
  readonly weight: number;
  readonly at: XYZ;
}
type Row = readonly WeightedPoint[];
export interface SoleProfile {
  readonly palette: AssetRig["joints"];
  readonly floor: readonly [number, number];
  readonly measure: (spin: readonly XYZW[], roots: readonly XYZ[]) => readonly [number, number];
}

/** Read actual shoe/bare-foot bind vertices on the current sculpt once. Lower
 * surfaces are grouped by their dominant side of the semantic skin; no
 * provider invariant depends on a shoe material name or donor mannequin. */
export function captureSoles(rig: AssetRig, meshes: readonly GalleryMesh[]): SoleProfile {
  const sides = ["left", "right"].map(
    (side) =>
      new Set(
        rig.joints.flatMap(({ id }, i) =>
          id === side + "Foot" || id === side + "Toes" ? [i] : [],
        ),
      ),
  );
  const feet: [{ y: number; row: Row }[], { y: number; row: Row }[]] = [[], []];
  for (const mesh of meshes) {
    const skin = mesh.skin;
    if (!skin) continue;
    for (let i = 0; i < mesh.positions.length / 3; i++) {
      const start = 4 * i;
      let l = 0,
        r = 0;
      for (let j = start; j < start + 4; j++) {
        const bone = skin.indices[j] ?? -1,
          w = skin.weights[j] ?? 0;
        if (sides[0]?.has(bone)) l += w;
        if (sides[1]?.has(bone)) r += w;
      }
      if (Math.max(l, r) < 0.66) continue;
      const x = mesh.positions[i * 3] ?? 0,
        y = mesh.positions[i * 3 + 1] ?? 0,
        z = mesh.positions[i * 3 + 2] ?? 0;
      const row: WeightedPoint[] = [];
      for (let j = start; j < start + 4; j++) {
        const joint = skin.indices[j] ?? -1,
          weight = skin.weights[j] ?? 0,
          bind = rig.joints[joint];
        if (weight > 0 && bind)
          row.push({ joint, weight, at: [x - bind.at[0], y - bind.at[1], z - bind.at[2]] });
      }
      feet[l > r ? 0 : 1].push({ row, y });
    }
  }
  const lower = (foot: (typeof feet)[0]) => Math.min(...foot.map(({ y }) => y));
  const floor: [number, number] = [lower(feet[0]), lower(feet[1])];
  if (!floor.every(Number.isFinite)) throw new RangeError("Missing actual sole witnesses");
  const strips = feet.map((foot, i) =>
    foot.filter(({ y }) => y <= (floor[i] ?? 0) + 0.038).map(({ row }) => row),
  );
  const sole = (rows: readonly Row[], spin: readonly XYZW[], roots: readonly XYZ[]) => {
    let low = Infinity;
    for (const row of rows) {
      let h = 0;
      for (const { joint, weight, at } of row) {
        const q = spin[joint],
          p = roots[joint];
        if (!q || !p) throw new RangeError("Incomplete sole witness pose");
        h += (p[1] + rotate(q, at)[1]) * weight;
      }
      low = Math.min(low, h);
    }
    return low;
  };
  return {
    palette: rig.joints,
    floor,
    measure(spin, roots) {
      return [sole(strips[0] ?? [], spin, roots), sole(strips[1] ?? [], spin, roots)];
    },
  };
}

/** A bounded offline correction for one actor's native palette. Blend
 * neighboring errors within the same donor stance with a short symmetric
 * temporal filter, then release support as that donor foot leaves ground.
 * Do not clamp the observed avatar to a scene floor at render time. */
export function contactCalibration(
  error: readonly (readonly [number, number])[],
  support: readonly (readonly [number, number])[],
  loop: boolean,
): Float32Array {
  const count = error.length;
  const result = new Float32Array(count);
  const at = (i: number) => {
    if (!loop) return Math.max(0, Math.min(count - 1, i));
    if (i >= 0 && i < count) return i;
    return ((i % (count - 1)) + count - 1) % (count - 1);
  };
  for (let i = 0; i < count; i++) {
    const [left, right] = support[i] ?? [0, 0];
    if (Math.max(left, right) === 0) continue; // No trace of correction in genuine flight.
    const goal = (side: 0 | 1) => {
      let value = 0,
        sum = 0;
      for (let k = -2; k <= 2; k++) {
        const j = at(i + k);
        const w = (support[j]?.[side] ?? 0) ** 3 * (3 - Math.abs(k));
        const offset = error[j]?.[side] ?? 0;
        sum += w;
        value += w * offset;
      }
      return Math.max(-0.095, Math.min(0.14, sum === 0 ? 0 : value / sum));
    };
    const a = goal(0),
      b = goal(1);
    const one = Math.max(left, right),
      shared = Math.min(left, right);
    const main = left >= right ? a : b,
      otherwise = left >= right ? b : a;
    // When legs actually share load, calibrate the lower sole. Taper the
    // secondary influence on entry/exit rather than hard-switching legs.
    const correction = main + Math.max(0, otherwise - main) * (shared / one) ** 3;
    result[i] = correction * one;
  }
  return result;
}
