import { siteRangeBehavior } from "./optics";
import type { SiteBatch, SiteGeometry } from "./stream";

/** Existing full ordinary resident page reservation, not a per-owner cap. */
export const densePageBytes = 3 * 1024 * 1024;
/** Encoded address, coverage, one bound owner and up to ten material draws. */
export const frontierHeaderBytes = 4096;
// Each additional owner can carry 512 UTF-16 units, six 64-bit box limits
// and its record fields even when most synthesized IDs are much shorter.
const extraOwnerHeaderBytes = 2 * 512 + 6 * 8 + 80;

/** @param owners - Exact signed page owner count. @returns Encoded fields,
 * not an estimate of JS, Wasm or GPU bookkeeping. */
export function frontierOwnerHeaderBytes(owners: number): number {
  return frontierHeaderBytes + Math.max(0, owners - 1) * extraOwnerHeaderBytes;
}

/** @param batches - Actual attributed streams. @returns Typed arrays and
 * bounded per-part wire metadata, not GPU copies or runtime object headers. */
export function geometryBytes(batches: readonly SiteBatch[]): number {
  return batches.reduce(
    (n, b) =>
      n +
      b.positions.byteLength +
      b.normals.byteLength +
      b.colors.byteLength +
      b.indices.byteLength +
      b.parts.reduce((sum, p) => sum + 40 + p.part.length * 2 + (p.owner?.length ?? 0) * 2, 0),
    0,
  );
}

/** @param geometry - Full signed page, absent over retained stock only.
 * @returns The transport charge under the unchanged singleton layout. */
export function frontierPacketBytes(geometry: SiteGeometry | undefined): number {
  return (
    frontierOwnerHeaderBytes(geometry?.owners.length ?? 0) +
    (geometry ? geometryBytes(geometry.batches) : 0)
  );
}

/** @param geometry - Drawn or retained-only block. @returns Encoded resident
 * key allowance; drawn pages use a 64-unit SHA-256 hex string. */
export function frontierDisplayKeyBytes(geometry: SiteGeometry | undefined): number {
  return (geometry ? 64 : "retained".length) * 2;
}

/** @param vertices - Measured per-owner contact vertices across every
 * material, or a conservative upper bound. The actual page cooker chooses
 * its index stride after remapping each owner independently. No render
 * stream, sibling lot, seam or terrain contact can donate index space.
 * @returns A width in bytes. If the upper bound is not known, never
 * assume a narrow encoding. */
export function frontierContactIndexBytes(vertices: number): 2 | 4 {
  return Number.isSafeInteger(vertices) && vertices >= 0 && vertices <= 65535 ? 2 : 4;
}

interface Contact {
  vertices: number;
  corners: number;
  bearing: boolean;
}

/** Measure the actual V2 solid input without allocating a second mesh. A
 * draw can share a vertex across index runs, but never shares it with another
 * native owner or material batch. The receiver independently cooks these
 * same ranges, and still probes the live body it actually bound.
 * @param geometry - Already checked block-local near stream.
 * @param grades - Exact expected owner grades in metres (terrain is implicit).
 * @returns Bytes required by all separate solid inputs, or no proof if any
 * owner lacks an elevated upward face or the ground is absent. */
export function frontierContactBytes(
  geometry: SiteGeometry,
  grades: ReadonlyMap<string, number>,
): number | undefined {
  const newContact = (): Contact => ({ vertices: 0, corners: 0, bearing: false });
  const groups = new Map<string | null, Contact>([[null, newContact()]]);
  for (const id of grades.keys()) groups.set(id, newContact());
  for (const b of geometry.batches) {
    const { positions: p, indices } = b;
    const vertices = new Map<string | null, Set<number>>();
    for (const run of b.parts) {
      if (!siteRangeBehavior(b, run).solid) continue;
      const group = groups.get(run.owner);
      if (!group) return;
      let seen = vertices.get(run.owner);
      if (!seen) vertices.set(run.owner, (seen = new Set()));
      const grade = run.owner === null ? undefined : grades.get(run.owner);
      const end = (run.firstFace + run.faceCount) * 3;
      group.corners += run.faceCount * 3;
      for (let j = run.firstFace * 3; j < end; j += 3) {
        const a = indices[j],
          c = indices[j + 1],
          d = indices[j + 2];
        if (a === undefined || c === undefined || d === undefined) return;
        seen.add(a);
        seen.add(c);
        seen.add(d);
        if (group.bearing || grade === undefined) continue;
        const i = 3 * a,
          k = 3 * c,
          m = 3 * d;
        // Same oriented projected area and rise floor as the viewer's native
        // bearing probe. A slab coplanar with the graded pad cannot certify a
        // distinct building. Use the actual Float32 indexed provider corners.
        const x = Number(p[i]),
          z = Number(p[i + 2]);
        if (
          Math.min(Number(p[i + 1]), Number(p[k + 1]), Number(p[m + 1])) > grade + 0.1 &&
          (Number(p[k + 2]) - z) * (Number(p[m]) - x) -
            (Number(p[k]) - x) * (Number(p[m + 2]) - z) >
            0
        )
          group.bearing = true;
      }
    }
    for (const [id, seen] of vertices) {
      const group = groups.get(id);
      if (!group) return;
      group.vertices += seen.size;
    }
  }
  let bytes = 0;
  for (const [id, { vertices, corners, bearing }] of groups) {
    if (!vertices || !corners || (id !== null && !bearing)) return;
    // Native indices address the whole owner, across all contributing draws.
    bytes += vertices * 12 + corners * frontierContactIndexBytes(vertices);
  }
  return bytes;
}
