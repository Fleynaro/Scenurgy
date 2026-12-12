import { outwardTriangle, type GalleryMesh } from "@scenurgy/asset-sdk";

/** Each source owner can carry several layers and its own measured depth. */
export type LayerDepths = ReadonlyMap<string, ReadonlySet<number>>;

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
        for (let k = i; k < i + 3; k++) flagged.add(t[k] ?? -1);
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
