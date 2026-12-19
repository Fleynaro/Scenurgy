import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import { verifyStreetWalkUps } from "./street-walk-up";

type Axis = 0 | 1 | 2;
type V = [number, number, number];
export type WalkUpTread = {
  readonly id: string;
  readonly min: V;
  readonly max: V;
  readonly start: number;
  readonly end: number;
};
/** One exterior entrance strip in building-local metres. Only the extension
 * on its measured outward side is removed from the original obstruction. */
export type WalkUpStrip = {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  /** -Z-facing courtyard stair; omitted for the original +Z street steps. */
  readonly outward?: -1;
  /** Retained inside cut on the local Z axis, signed even for a rear door. */
  readonly lowFront: number;
  readonly cut: number;
};
type WalkUpContact = {
  /** True tops, indexed in the original material batches. */
  readonly byMesh: ReadonlyMap<ProjectedMesh, readonly WalkUpTread[]>;
} & (
  | {
      readonly mode: "continuous";
      /** The physically capped front of the main body below the porch roof. */
      readonly lowFront: number;
      readonly highFront: number;
      readonly cut: number;
    }
  | { readonly mode: "strips"; readonly strips: readonly WalkUpStrip[] }
);
const tread = "russia:StairTread", landing = "russia:StairLanding";
const seal = 0.0001; // native Float32 packing budget; not a movement tolerance
const cache = new WeakMap<Instance["meshes"], { key: string; contact: WalkUpContact | null }>();
const axes: readonly Axis[] = [0, 1, 2];

/**
 * Bind a small, complete native walk-up entrance inventory (not string-shaped
 * authored metadata). A taller plinth, an unrecognized range, a missing
 * threshold or any noncontiguous flight keeps the old conservative proxy.
 * The cached contact never allocates a second copy of the meshes.
 * @param item - Complete native installed instance (not an authored pin).
 * @returns Bounded staging checkpoints and the proved contact, if any.
 */
export function* walkUpContact(
  item: Instance,
): Generator<undefined, WalkUpContact | undefined> {
  // Physical interiors register removable deck boxes with ResidentGround.
  // Never leave an independent, indestructible triangle under such a tread.
  if (item.classId !== "apartment" || item.params?.interior===true) return;
  const provider = item.providerId;
  if (provider !== "russia.khrushchyovka" &&
      provider !== "russia.stalinka" && provider !== "russia.brezhnevka") return;
  const p = item.params;
  const rear = provider === "russia.khrushchyovka" && p?.entranceSide === "rear";
  const key = [provider, p?.sections, p?.plinth, p?.stairRise, p?.depth, p?.step, p?.steps, p?.groundShop, rear].join(":");
  const known = cache.get(item.meshes);
  if (known?.key === key) return known.contact ?? undefined;
  const retailWalkUp = provider === "russia.khrushchyovka" &&
    (p?.groundShop === "left" || p?.groundShop === "right");
  const result = provider === "russia.khrushchyovka" && !retailWalkUp && !rear
    ? yield* verify(item)
    : yield* verifyStreetWalkUps(item, provider === "russia.stalinka", retailWalkUp, rear);
  cache.set(item.meshes, { key, contact: result ?? null });
  return result;
}

function* verify(item: Instance): Generator<undefined, WalkUpContact | undefined> {
  const sections = Number(item.params?.sections), plinth = Number(item.params?.plinth);
  const rise = Number(item.params?.stairRise), front = Number(item.params?.depth) / 2;
  if (!Number.isInteger(sections) || sections < 1 || sections > 8 ||
      !(plinth >= 0.36 && plinth <= 0.6 && rise >= 0.12 && rise <= 0.21) ||
      !(front >= 3 && front <= 9)) return;
  const steps = Math.ceil(plinth / rise);
  if (steps < 2 || steps > 5) return;
  const cut = plinth + 1.92;
  let lowFront = -Infinity, highFront = -Infinity, triangleBudget = 0, untilYield = 1024;
  const byMesh = new Map<ProjectedMesh, WalkUpTread[]>();
  const parts = new Map<string, WalkUpTread>();
  for (const mesh of item.meshes) {
    const { positions, indices, surfaces } = mesh;
    if (!surfaces?.length || (triangleBudget += indices.length) > 300_000) return;
    let next = 0;
    for (const { part, partType, firstIndex, indexCount } of surfaces) {
      // No unaccounted geometry may disappear from the old conservative box.
      if (firstIndex !== next || !Number.isInteger(indexCount) || indexCount < 3 ||
          indexCount % 3 || (next += indexCount) > indices.length) return;
      if (partType === tread || partType === landing) {
        if (indexCount !== 36) return; // six native prism faces, each in two triangles
        const match = /^front\.s(\d+)\.f1\.core\.entrance\.(landing|step(\d+))$/.exec(part);
        if (!match || Number(match[1]) >= sections || parts.has(part) ||
            (partType === landing) !== (match[2] === "landing") ||
            (partType === tread && !(Number(match[3]) >= 1 && Number(match[3]) < steps))) return;
        const min: V = [Infinity, Infinity, Infinity], max: V = [-Infinity, -Infinity, -Infinity];
        for (let k = firstIndex; k < next; k++) {
          const i = 3 * Number(indices[k]);
          for (const d of axes) {
            const v = Number(positions[i + d]);
            if (!Number.isFinite(v)) return;
            min[d] = Math.min(min[d], v);
            max[d] = Math.max(max[d], v);
          }
        }
        // Native stair treads are independent solid prisms, not just
        // horizontal decals or floating geometry above the foundation.
        if (!(max[0] - min[0] >= 1.5 && max[2] - min[2] >= 0.18 &&
              Math.abs(min[1]) <= seal && max[1] > seal &&
              min[2] >= front - seal && max[2] < front + 3.45)) return;
        const row = { id: part, min, max, start: firstIndex, end: next };
        parts.set(part, row);
        const rows = byMesh.get(mesh);
        if (rows) rows.push(row);
        else byMesh.set(mesh, [row]);
        continue;
      }
      for (let k = firstIndex; k < next; k += 3) {
        const a = 3 * Number(indices[k]), b = 3 * Number(indices[k + 1]);
        const c = 3 * Number(indices[k + 2]);
        const near = Math.min(
          Number(positions[a + 1]), Number(positions[b + 1]), Number(positions[c + 1]),
        );
        const reach = Math.max(
          Number(positions[a + 2]), Number(positions[b + 2]), Number(positions[c + 2]),
        );
        if (!Number.isFinite(near + reach)) return;
        highFront = Math.max(highFront, reach);
        // Keep the entire slanted triangle if even one end penetrates
        // headroom, e.g. a structural brace. Never cut a real sloping wall.
        if (near <= cut) lowFront = Math.max(lowFront, reach);
        if (--untilYield === 0) {
          untilYield = 1024;
          yield undefined;
        }
      }
    }
    if (next !== indices.length) return;
  }
  if (parts.size !== sections * steps || !Number.isFinite(lowFront + highFront) ||
      lowFront < front - seal || lowFront > front + 0.35) return;
  let precedingRight = -Infinity;
  for (let i = 0; i < sections; i++) {
    const stem = "front.s" + String(i) + ".f1.core.entrance.";
    const land = parts.get(stem + "landing");
    if (!land || land.min[0] <= precedingRight ||
        Math.abs(land.min[2] - front) > seal || Math.abs(land.max[1] - plinth) > seal) return;
    precedingRight = land.max[0];
    let previous = land;
    for (let n = 1; n < steps; n++) {
      const next = parts.get(stem + "step" + String(n));
      if (!next || Math.abs(next.min[2] - previous.max[2]) > seal ||
          next.min[0] < land.min[0] - seal || next.max[0] > land.max[0] + seal ||
          !(previous.max[1] - next.max[1] > 0 && previous.max[1] - next.max[1] <= 0.21 + seal)) return;
      previous = next;
    }
    if (previous.max[1] > 0.21 + seal || previous.max[2] - lowFront < 1.10) return;
  }
  return { mode: "continuous", byMesh, lowFront, highFront, cut };
}
