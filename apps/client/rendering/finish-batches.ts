import type { QualifiedSymbol } from "@scenurgy/contracts";
import type { PreviewMesh, PreviewSurface } from "../assets/preview/asset-preview-protocol";

/**
 * Concatenate compatible uploaded streams in provider order. Surface ranges
 * stay separate even if every triangle now uses just one native material.
 * @param group - Nonempty, independently verified batches of one local asset.
 * @returns One mesh with the first stable draw ID and exact per-face attribution.
 */
function concatenate(group: readonly PreviewMesh[]): PreviewMesh {
  const first = group[0];
  if (!first) throw Error("Empty finish group");
  if (group.length === 1) return first;
  const floats = group.reduce((n, m) => n + m.positions.length, 0);
  const count = group.reduce((n, m) => n + m.indices.length, 0);
  const positions = new Float32Array(floats),
    normals = new Float32Array(floats);
  // A vertex consumes 24 bytes before indices. The validated 1 MiB envelope
  // bounds the total to fewer than 65,536 vertices, even after concatenation.
  const indices = new Uint16Array(count);
  const surfaces: PreviewSurface[] = [];
  let offset = 0,
    cursor = 0;
  for (const mesh of group) {
    positions.set(mesh.positions, offset);
    normals.set(mesh.normals, offset);
    const base = offset / 3;
    for (const range of mesh.surfaces)
      surfaces.push({ ...range, firstIndex: range.firstIndex + cursor });
    for (const index of mesh.indices) indices[cursor++] = base + index;
    offset += mesh.positions.length;
  }
  return { id: first.id, positions, normals, indices, surfaces };
}

/**
 * @param source - Checked, position/normal-only streams in the same asset-local
 * frame. This function runs in the worker before any transfer or Babylon upload.
 * @param byteLimit - Maximum output allocation including independent buffer owners.
 * @returns One draw per common opaque finish and untouched multi-finish batches.
 * Shared backing stores can make a packed copy larger than the original. Keep
 * the checked representation if the replacement cannot fit the same budget.
 */
export function packPreviewFinishes(
  source: readonly PreviewMesh[],
  byteLimit: number,
): readonly PreviewMesh[] {
  const shared = new Map<QualifiedSymbol, PreviewMesh[]>();
  const groups: PreviewMesh[][] = [];
  let bytes = 0,
    vertices = 0;
  for (const mesh of source) {
    for (const stream of [mesh.positions, mesh.normals, mesh.indices]) {
      // One untouched subview retains its complete backing store. Count that
      // store even when a neighbouring view will be copied out of it.
      bytes += stream.buffer.byteLength;
    }
    vertices += mesh.positions.length / 3;
    if (bytes > byteLimit || vertices > 65536) return source;
    const finish = mesh.surfaces[0]?.appearance;
    if (!finish || mesh.surfaces.some((r) => r.appearance !== finish)) {
      // A single indexed stream may share vertices across material boundaries.
      // Preserve it to avoid splitting vertices or changing visible winding.
      groups.push([mesh]);
      continue;
    }
    const group = shared.get(finish);
    if (group) group.push(mesh);
    else {
      const created = [mesh];
      groups.push(created);
      shared.set(finish, created);
    }
  }
  return groups.length === source.length ? source : groups.map(concatenate);
}
