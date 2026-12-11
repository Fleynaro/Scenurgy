import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import type { ProtectedRect } from "@scenurgy/settlement-pack";
import type { restoreRiverHouseSite } from "./river-site-generation";

type HouseSite = NonNullable<Awaited<ReturnType<typeof restoreRiverHouseSite>>>;
type Buffers = Pick<GeometryBatch, "positions" | "normals" | "indices">;

/** Draw the *union* of the straight verified road sweeps, then append the actual connector faces.
 * These are only surface markings: material depth bias prevents z-fighting without moving the
 * route upward in world space. Overlapping neighboring square caps must not double-cover a face.
 * The finite edition certifies one eastbound, fixed-width, horizontal run; a bend or new elevation
 * profile needs its own projection, rather than silently drawing unverified pavement through it.
 * @param rectangles - Ordered road sweeps, in closed millimetres, ending at the frontage.
 * @param yM - Physical walk surface elevation in frame metres.
 * @param connector - The separately emitted, verified two-triangle walk from the road to the doorway.
 * @returns The road marking and connector with a common native index buffer; no artificial step.
 */
export function pavement(
  rectangles: readonly ProtectedRect[],
  yM: number,
  connector: HouseSite["house"]["siting"]["connector"],
): Buffers {
  const first = rectangles[0];
  if (!first || rectangles.length > 33 || !Number.isFinite(yM))
    throw new Error("Unsupported river house pavement");
  const { minXmm, minZmm, maxZmm } = first;
  let maxXmm = minXmm;
  for (const r of rectangles) {
    if (
      ![r.minXmm, r.maxXmm, r.minZmm, r.maxZmm].every(Number.isSafeInteger) ||
      r.minXmm < minXmm ||
      r.minXmm > maxXmm ||
      r.maxXmm <= r.minXmm ||
      minZmm >= maxZmm ||
      r.minZmm !== minZmm ||
      r.maxZmm !== maxZmm
    )
      throw new Error("Cannot display a broken or non-collinear pavement as one strip");
    maxXmm = Math.max(maxXmm, r.maxXmm);
  }
  const x0 = minXmm / 1000,
    x1 = maxXmm / 1000,
    z0 = minZmm / 1000,
    z1 = maxZmm / 1000;
  if (
    connector.positionsMm.length !== 12 ||
    connector.indices.length !== 6 ||
    !connector.indices.every((i) => Number.isInteger(i) && i >= 0 && i <= 3) ||
    !connector.positionsMm.every(Number.isSafeInteger) ||
    connector.footprint.minXmm !== maxXmm ||
    connector.footprint.minZmm !== minZmm ||
    connector.footprint.maxZmm !== maxZmm
  )
    throw new Error("Detached or invalid river house entrance geometry");
  return {
    positions: new Float32Array([
      x0,
      yM,
      z0,
      x0,
      yM,
      z1,
      x1,
      yM,
      z1,
      x1,
      yM,
      z0,
      ...connector.positionsMm.map((n) => n / 1000),
    ]),
    normals: new Float32Array([
      0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0,
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3, ...connector.indices.map((i) => i + 4)]),
  };
}

/** The CPU recipe groups triangles by semantic construction part. Babylon can batch by material
 * without touching a vertex, changing a winding or losing that identity: this compact index-only
 * permutation carries its inverse for picking. A cottage with 27 solids still has only FOUR shell
 * material draws, independent of how often adjacent construction parts alternate between finishes.
 * @param batch - Accepted render batch in authoritative part order; no externally granted authority.
 * @param rangeLimit - Bounded admission profile (128 cottage ranges, or up to 256 for a two-storey
 * hall with individual window piers and stairwell guard pieces). Does not change triangle limits.
 * @returns Fresh palette-ordered Uint16 indices, exact picked->original triangle ids, four or fewer draws.
 */
export function packHouseSurfaces(batch: GeometryBatch, rangeLimit = 128) {
  type Slot = "stone" | "timber" | "plaster" | "slate";
  const bySlot = new Map<Slot, SurfaceRange[]>();
  const count = batch.indices.length;
  if (
    !(batch.indices instanceof Uint16Array) ||
    !count ||
    count % 3 ||
    count > 3 * 16_384 ||
    !batch.surfaces.length ||
    !Number.isSafeInteger(rangeLimit) ||
    rangeLimit < 1 ||
    rangeLimit > 256 ||
    batch.surfaces.length > rangeLimit
  )
    throw new RangeError("Invalid or oversized house review partition");
  let read = 0;
  for (const range of batch.surfaces) {
    const slot: string = range.slot;
    if (slot !== "stone" && slot !== "timber" && slot !== "plaster" && slot !== "slate")
      throw new Error("No river house review finish for " + slot);
    if (
      range.firstIndex !== read ||
      !Number.isSafeInteger(range.indexCount) ||
      range.indexCount < 3 ||
      range.indexCount % 3 ||
      range.indexCount > count - read
    )
      throw new Error("Overlapping, truncated or invalid house surfaces");
    read += range.indexCount;
    const group = bySlot.get(slot);
    if (group) group.push(range);
    else bySlot.set(slot, [range]);
  }
  if (read !== count) throw new Error("Unbound house triangles");
  const indices = new Uint16Array(count),
    sourceFaces = new Uint16Array(count / 3),
    groups: { slot: Slot; firstIndex: number; indexCount: number }[] = [];
  let write = 0;
  for (const [slot, ranges] of bySlot) {
    const firstIndex = write;
    for (const { firstIndex: from, indexCount: n } of ranges) {
      indices.set(batch.indices.subarray(from, from + n), write);
      for (let offset = 0; offset < n; offset += 3)
        sourceFaces[(write + offset) / 3] = (from + offset) / 3;
      write += n;
    }
    groups.push({ slot, firstIndex, indexCount: write - firstIndex });
  }
  return { indices, sourceFaces, groups };
}
