import { outwardTriangle, type GalleryMesh } from "@scenurgy/asset-sdk";

/** Each source owner can carry several layers and its own measured depth. */
export type LayerDepths = ReadonlyMap<string, ReadonlySet<number>>;

/**
 * @param samples - Scratch holding the three actual Float32 corners of a
 * folded face, followed by the same three corners at half the local depth.
 * @param nx - X component of the summed vertex normals.
 * @param ny - Y component of that normal. @param nz - Z component.
 * @returns Three contraction bits, or zero when no trial improves the face.
 *
 * At a tight joint the normals may oppose each other. Contracting *every*
 * vertex can undo the improvement at the other end of the same edge.
 * Compare the seven nonempty simultaneous moves with the unchanged face
 * using the signed area projected on its outward normal. This is only a
 * local proposal: shared vertices are resolved once, then every incident
 * triangle is checked again. Do not reverse indices or discard a face.
 */
function improvingCorners(samples: Float32Array, nx: number, ny: number, nz: number): number {
  let best = 0,
    choice = 0;
  for (let mask = 0; mask < 8; mask++) {
    const a = mask & 1 ? 9 : 0,
      b = mask & 2 ? 12 : 3,
      c = mask & 4 ? 15 : 6;
    const x = (samples[b] ?? NaN) - (samples[a] ?? NaN),
      y = (samples[b + 1] ?? NaN) - (samples[a + 1] ?? NaN),
      z = (samples[b + 2] ?? NaN) - (samples[a + 2] ?? NaN);
    const u = (samples[c] ?? NaN) - (samples[a] ?? NaN),
      v = (samples[c + 1] ?? NaN) - (samples[a + 1] ?? NaN),
      w = (samples[c + 2] ?? NaN) - (samples[a + 2] ?? NaN);
    const score = nx * (y * w - z * v) + ny * (z * u - x * w) + nz * (x * v - y * u);
    // Prefer the coherent full patch on equal improvements, never an
    // equal score to the unchanged face (which would only spend clearance).
    if (mask === 0 || score > best || (score === best && choice !== 0)) {
      best = score;
      choice = mask;
    }
  }
  return choice;
}

/** @param source - Whole checked body draw, BEFORE splitting by owner.
 * @param layers - Every requested offset on this draw's actual owners.
 * @returns A shared factor for each bind vertex. Concave seams can fold
 * over even though every input normal is a unit vector. When this happens,
 * contract the offending patch, not the entire garment. Halving is applied
 * synchronously once per vertex per round, so the result does not depend
 * on index order. Recheck neighbouring triangles after each change.
 *
 * Only indexed vertices participate, including those shared by adjacent
 * regions. The same factor multiplies all approved depths, preserving both
 * their relative order and same-depth seams. The caller must still verify
 * each actual cut against its own compression limit and Float32 winding. */
export function clearanceFactors(
  source: GalleryMesh,
  layers: LayerDepths,
): Float32Array | undefined {
  const { positions: p, normals: n, indices: t } = source;
  if (!n) throw Error("Missing fit normals");
  const intervals = source.surfaces ?? [{ part: source.part, firstIndex: 0, indexCount: t.length }];
  const jobs = intervals.flatMap((s) =>
    Array.from(layers.get(s.part) ?? [], (d) => ({
      start: s.firstIndex,
      end: s.firstIndex + s.indexCount,
      d,
    })),
  );
  if (!jobs.length) return;
  const scale = new Float32Array(p.length / 3).fill(1);
  const projected = new Float32Array(p.length);
  const flagged = new Set<number>();
  const last = new Float64Array(scale.length);
  const samples = new Float32Array(18);
  for (let pass = 0; pass < 9; pass++) {
    last.fill(-1);
    for (const { start, end, d } of jobs) {
      for (let i = start; i < end; i++) {
        const j = t[i] ?? -1;
        if (last[j] === d) continue;
        last[j] = d;
        const a = 3 * j,
          x = n[a] ?? NaN,
          y = n[a + 1] ?? NaN,
          z = n[a + 2] ?? NaN;
        const amount = (d * (scale[j] ?? NaN)) / Math.sqrt(x * x + y * y + z * z);
        projected[a] = (p[a] ?? NaN) + x * amount;
        projected[a + 1] = (p[a + 1] ?? NaN) + y * amount;
        projected[a + 2] = (p[a + 2] ?? NaN) + z * amount;
      }
      for (let i = start; i < end; i += 3) {
        if (outwardTriangle(projected, n, t, i)) continue;
        let nx = 0,
          ny = 0,
          nz = 0;
        for (let k = 0; k < 3; k++) {
          const j = t[i + k] ?? -1,
            a = 3 * j;
          const x = n[a] ?? NaN,
            y = n[a + 1] ?? NaN,
            z = n[a + 2] ?? NaN;
          nx += x;
          ny += y;
          nz += z;
          // Reproject from the source. Averaging two already rounded
          // vertices can change the winner on sub-millimetre triangles.
          const amount = (d * (scale[j] ?? NaN) * 0.5) / Math.sqrt(x * x + y * y + z * z);
          const q = 3 * k;
          samples[q] = projected[a] ?? NaN;
          samples[q + 1] = projected[a + 1] ?? NaN;
          samples[q + 2] = projected[a + 2] ?? NaN;
          samples[q + 9] = (p[a] ?? NaN) + x * amount;
          samples[q + 10] = (p[a + 1] ?? NaN) + y * amount;
          samples[q + 11] = (p[a + 2] ?? NaN) + z * amount;
        }
        const mask = improvingCorners(samples, nx, ny, nz);
        for (let k = 0; k < 3; k++) if (mask & (1 << k)) flagged.add(t[i + k] ?? -1);
      }
    }
    if (!flagged.size) return pass === 0 ? undefined : scale;
    for (const j of flagged) scale[j] = (scale[j] ?? NaN) * 0.5;
    flagged.clear();
  }
  // A rigid socket may only need the region's bounds, not a shell. Refuse
  // a remaining fold when a supplier actually requests those triangles.
  return scale;
}
