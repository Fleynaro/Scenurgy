import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";

/** Shared palette keys for the neutral construction review views, not a generator constraint. */
export const constructionReviewSlots = Object.freeze([
  "stone",
  "timber",
  "plaster",
  "slate",
] as const);

/** The CPU recipe groups triangles by semantic construction part. Babylon can batch by material
 * without touching a vertex, changing a winding or losing that identity: this compact index-only
 * permutation carries its inverse for picking. The number of groups is bounded by the supplied
 * palette even if hundreds of construction parts alternate between materials.
 * @param batch - Accepted render batch in authoritative part order; no externally granted authority.
 * @param palette - Allowed stable slot keys, owned by the render adapter.
 * @param rangeLimit - Bounded admission profile (128 cottage ranges, or up to 256 for a two-storey
 * hall with individual window piers and stairwell guard pieces). Does not change triangle limits.
 * @returns Fresh palette-ordered Uint16 indices, exact picked->original triangle ids, one draw per used palette entry.
 */
export function packMaterialSurfaces<const Slot extends string>(
  batch: GeometryBatch,
  palette: readonly Slot[],
  rangeLimit = 128,
) {
  const bySlot = new Map<Slot, SurfaceRange[]>();
  const count = batch.indices.length;
  if (
    !(batch.indices instanceof Uint16Array) ||
    !count ||
    count % 3 ||
    count > 3 * 16_384 ||
    !batch.surfaces.length ||
    palette.length < 1 ||
    palette.length > 16 ||
    new Set(palette).size !== palette.length ||
    !Number.isSafeInteger(rangeLimit) ||
    rangeLimit < 1 ||
    rangeLimit > 256 ||
    batch.surfaces.length > rangeLimit
  )
    throw new RangeError("Invalid or oversized material partition");
  let read = 0;
  for (const range of batch.surfaces) {
    const name: string = range.slot;
    const slot = palette.find((entry) => entry === name);
    if (slot === undefined) throw new Error("Unknown material slot " + name);
    if (
      range.firstIndex !== read ||
      !Number.isSafeInteger(range.indexCount) ||
      range.indexCount < 3 ||
      range.indexCount % 3 ||
      range.indexCount > count - read
    )
      throw new Error("Overlapping, truncated or invalid material surfaces");
    read += range.indexCount;
    const group = bySlot.get(slot);
    if (group) group.push(range);
    else bySlot.set(slot, [range]);
  }
  if (read !== count) throw new Error("Unbound render triangles");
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
