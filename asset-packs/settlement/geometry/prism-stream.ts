import { readSolid } from "./prism-readback";
import type { SolidReadback, Soup } from "./prism-readback";
import type { ArchitecturalPrism, PrismPose, PrismCounts } from "./prism-mesh";

/** Narrow structured-clone data without invoking geometry iterators supplied by a provider. */
export const prismRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object";
const array = (value: unknown): value is readonly unknown[] => Array.isArray(value);

/** @param shell - Worker buffers. @param render - Split normal/slot stream, or welded physical topology.
 * @param request - Placement accepted by the caller. @returns Read-back solids, or undefined on a format
 * or physical failure. @param recipe - Ordered installed convex solids. @param counts - Fixed buffer budgets.
 * @param drawId - Installed SDK geometry identity. Exact count checks precede all bulk reads and all O(n) allocations. */
export function readPrismStream(
  shell: Readonly<Record<string, unknown>>,
  render: boolean,
  request: PrismPose,
  recipe: readonly ArchitecturalPrism[],
  counts: PrismCounts,
  drawId: string,
): Map<string, SolidReadback> | undefined {
  const raw = render ? shell.geometry : shell.collision;
  if (!prismRecord(raw)) return;
  const ranges = render ? shell.parts : raw.solids,
    positions = raw.positions,
    indices = raw.indices,
    vertices = render ? counts.renderVertices : counts.contactVertices;
  if (
    !(positions instanceof Float32Array) ||
    !(indices instanceof Uint16Array) ||
    !(positions.buffer instanceof ArrayBuffer) ||
    !(indices.buffer instanceof ArrayBuffer) ||
    positions.length !== 3 * vertices ||
    indices.length !== counts.indices ||
    !array(ranges) ||
    ranges.length !== recipe.length
  )
    return;
  let soup: Soup = { positions, indices },
    surfaces: readonly unknown[] | undefined;
  if (render) {
    const normals = raw.normals,
      mapping = raw.mapping;
    if (
      !(normals instanceof Float32Array) ||
      !(normals.buffer instanceof ArrayBuffer) ||
      normals.length !== positions.length ||
      raw.id !== drawId ||
      !prismRecord(mapping) ||
      mapping.kind !== "triplanar" ||
      mapping.metresPerUnit !== 1 ||
      !array(raw.surfaces) ||
      raw.surfaces.length !== ranges.length
    )
      return;
    soup = { positions, indices, normals };
    surfaces = raw.surfaces;
  }
  const recovered = new Map<string, SolidReadback>(),
    used = new Uint8Array(vertices);
  let first = 0;
  for (const [i, src] of recipe.entries()) {
    const range = ranges[i],
      count = 12 * (src.section.length - 1);
    if (
      !prismRecord(range) ||
      range.id !== src.id ||
      range.firstIndex !== first ||
      range.indexCount !== count
    )
      return;
    if (surfaces) {
      const bound = surfaces[i];
      if (
        !prismRecord(bound) ||
        range.slot !== src.slot ||
        bound.slot !== src.slot ||
        bound.firstIndex !== first ||
        bound.indexCount !== count
      )
        return;
    }
    const solid = readSolid(request, src, soup, { firstIndex: first, indexCount: count }, used);
    if (!solid) return;
    recovered.set(src.id, solid);
    first += count;
  }
  return used.includes(0) ? undefined : recovered;
}
