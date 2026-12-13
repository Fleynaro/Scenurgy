import type { SiteGeometry } from "@scenurgy/settlement-pack";

/** @param mesh - Actual transformed stock, not nominal envelope metadata.
 * @param knownPart - When present only the pack's named structural base can bear.
 * @returns Whether the local datum has observable bearing area under the
 * centre of mass. A hanging ornament or a low vertex cannot prove support. */
export function bearsSiteDatum(mesh: SiteGeometry, knownPart?: string) {
  if (mesh.bounds.min[1] < -0.002 || mesh.bounds.min[1] > 0.00001) return false;
  let area = 0;
  let left = Infinity,
    right = -Infinity,
    front = -Infinity,
    back = Infinity;
  for (const { indices, positions, parts } of mesh.batches) {
    const spans =
      knownPart === undefined
        ? [[0, indices.length]]
        : parts
            .filter((part) => part.part === knownPart)
            .map((part) => [part.firstFace * 3, (part.firstFace + part.faceCount) * 3]);
    for (const [start, end] of spans) {
      if (start === undefined || end === undefined) throw Error("Unknown support face span");
      for (let i = start; i < end; i += 3) {
        const point = (n: number) => {
          const k = indices[n];
          if (k === undefined) throw RangeError("Unmeasured homeware triangle");
          const x = positions[k * 3],
            y = positions[k * 3 + 1],
            z = positions[k * 3 + 2];
          if (x === undefined || y === undefined || z === undefined)
            throw RangeError("Missing homeware corner");
          return { x, y, z };
        };
        const a = point(i),
          b = point(i + 1),
          c = point(i + 2);
        if (Math.max(Math.abs(a.y), Math.abs(b.y), Math.abs(c.y)) > 0.00001) continue;
        area += Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
        left = Math.min(left, a.x, b.x, c.x);
        right = Math.max(right, a.x, b.x, c.x);
        front = Math.max(front, a.z, b.z, c.z);
        back = Math.min(back, a.z, b.z, c.z);
      }
    }
  }
  return area > 0.0005 && left < 0 && right > 0 && back < 0 && front > 0;
}
