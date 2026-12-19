import type { GalleryMesh } from "@scenurgy/asset-sdk";

type Corner = [number, number, number];
type Surface = NonNullable<GalleryMesh["surfaces"]>[number];
const bars = /^panel\.\d+\.(rail|picket)\.\d+$/;

/** @param mesh - Native static fence draw in the orthogonal lot frame.
 * @param range - One physical, unskinned rectangular beam. @returns Its
 * exact local extents, or an unrecognised/sloped stock sentinel. These
 * dimensions are inferred from indexed vertices, not from control labels. */
function limits(mesh: GalleryMesh, range: Surface): [Corner, Corner] | undefined {
  const low: Corner = [Infinity, Infinity, Infinity], high: Corner = [-Infinity, -Infinity, -Infinity];
  for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
    const base = 3 * Number(mesh.indices[i]);
    for (const k of [0, 1, 2] as const) {
      const v = Number(mesh.positions[base + k]);
      low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v);
    }
  }
  const x = high[0] - low[0], y = high[1] - low[1], z = high[2] - low[2];
  if (!Number.isFinite(x + y + z) || Math.min(x, y, z) < 0.002) return;
  const vertical = range.part.includes(".picket.");
  // The enclosing brick or a diagonal brace is never the replacement
  // target. Return the same unmodified member on unfamiliar proportions.
  if (vertical ? (y < 0.45 || Math.max(x, z) > 0.42 || Math.min(x, z) > 0.08)
    : (y > 0.1 || Math.min(x, z) > 0.08 || Math.max(x, z) < 0.7)) return;
  return [low, high];
}

/** @param mesh - One validated native draw, after removal of duplicate
 * corner piers. @returns Ordered construction ranges with solid square
 * rail/picket sections. Only the sub-centimetre factory bevel is replaced;
 * every board, cross-section extent, aperture, finish and actual anchor
 * remains. Existing hard-sided native posts and other parts are copied
 * vertex-for-vertex. The 8 cm cross-section guard caps the native
 * corner cut at 0.16 × 0.04 m; even at Near, only this small return
 * stock is eligible.
 * @param keepTop - Preserve the conspicuous native top rail profile
 * at Near. The lower rail and thin pickets keep their full silhouette. */
export function privateFenceRectangular(mesh: GalleryMesh, keepTop: boolean): GalleryMesh {
  if (!mesh.surfaces?.length || !mesh.normals || mesh.colors || mesh.surfaceMap || mesh.flow || mesh.skin) return mesh;
  const sourceNormals = mesh.normals;
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const native = new Map<number, number>();
  const surfaces = mesh.surfaces.map(s => {
    const start = indices.length;
    const top = s.part.includes(".rail.") && !s.part.endsWith(".rail.0");
    const l = bars.test(s.part) && !(keepTop && top) ? limits(mesh, s) : undefined;
    if (l) {
      const [low, high] = l;
      for (const axis of [0, 1, 2] as const) for (const sign of [-1, 1]) {
        const u = ((axis + 1) % 3) as 0 | 1 | 2, v = ((axis + 2) % 3) as 0 | 1 | 2;
        const normal: Corner = [0, 0, 0]; normal[axis] = sign;
        const seat = (sign > 0 ? high : low)[axis], first = positions.length / 3;
        // e(u) × e(v) = e(axis), so negative exterior faces reverse the
        // index order instead of flipping already-colored normal data.
        for (const [right, up] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          const p: Corner = [0, 0, 0];
          p[axis] = seat; p[u] = (right ? high : low)[u]; p[v] = (up ? high : low)[v];
          positions.push(...p); normals.push(...normal);
        }
        indices.push(...(sign > 0 ? [first, first + 1, first + 2, first, first + 2, first + 3]
          : [first, first + 2, first + 1, first, first + 3, first + 2]));
      }
    } else for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
      const k = Number(mesh.indices[i]);
      let target = native.get(k);
      if (target === undefined) {
        target = positions.length / 3; native.set(k, target);
        for (let c = 0; c < 3; c++) {
          positions.push(Number(mesh.positions[3 * k + c]));
          normals.push(Number(sourceNormals[3 * k + c]));
        }
      }
      indices.push(target);
    }
    return { ...s, firstIndex: start, indexCount: indices.length - start };
  });
  return { ...mesh, positions: new Float32Array(positions), normals: new Float32Array(normals),
    indices: positions.length / 3 <= 65536 ? new Uint16Array(indices) : new Uint32Array(indices), surfaces };
}
