import type { Cell, SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import { expect } from "vitest";
import { fingerprint } from "../settlement/wet-rim";

/** @param geometry - The real draw stream. @returns All attribution,
 * topology, XZ, normals and pigment, and the complete Y stream except
 * for signed vegetation and stone. No crust/river exception is allowed. */
export function fixed(geometry: SiteGeometry) {
  return fingerprint({
    ...geometry,
    batches: geometry.batches.map((b) => {
      const positions = b.positions.slice();
      for (const p of b.parts) {
        if (p.owner || !(p.part.startsWith("plant:") || p.part.startsWith("outcrop:"))) continue;
        for (let k = 3 * p.firstFace; k < 3 * (p.firstFace + p.faceCount); k++)
          positions[3 * Number(b.indices[k]) + 1] = 0;
      }
      return { ...b, positions };
    }),
  });
}

/** @param plan - Metric scale of the original survey.
 * @param mesh - Delivered terrain. @param seams - Directed edges across all pages.
 * @param offset - Signed block translation. Its incident triangles must
 * run in the reverse direction to the retained ones. The two half-edges
 * ending in a corner are individual witnesses, not one coarse strip. */
export function collectRim(
  plan: SitePlan,
  mesh: SiteGeometry,
  seams: Map<string, string>,
  offset?: Cell,
) {
  const r = (plan.cellSize * plan.size) / 2,
    dx = offset?.[0] ?? 0,
    dz = offset?.[1] ?? 0;
  // Maximum station coordinate is below 60 m in these two surveys.
  // Allow two Float32 space roundings only in translated horizontal units.
  const epsilon = 0.00001;
  for (const b of mesh.batches) {
    const x = (i: number) => Number(b.positions[3 * i]) + dx;
    const z = (i: number) => Number(b.positions[3 * i + 2]) + dz;
    const attributes = (i: number) =>
      [
        b.positions[3 * i + 1],
        ...b.normals.subarray(3 * i, 3 * i + 3),
        ...b.colors.subarray(4 * i, 4 * i + 4),
      ].join(",");
    for (const p of b.parts) {
      if (p.owner || p.part !== "ground") continue;
      for (let k = 3 * p.firstFace; k < 3 * (p.firstFace + p.faceCount); k++) {
        const i = Number(b.indices[k]),
          j = Number(b.indices[k % 3 === 2 ? k - 2 : k + 1]);
        if (Math.abs(Math.abs(x(i)) - r) > epsilon && Math.abs(Math.abs(z(i)) - r) > epsilon)
          continue;
        for (const axis of ["x", "z"] as const) {
          const normal = axis === "x" ? x : z,
            along = axis === "x" ? z : x;
          if (
            Math.abs(Math.abs(normal(i)) - r) > epsilon ||
            Math.abs(normal(i) - normal(j)) > epsilon ||
            Math.max(Math.abs(along(i)), Math.abs(along(j))) > r + epsilon
          )
            continue;
          const half = (n: number) => {
            const index = Math.round(((along(n) + r) * 2) / plan.cellSize);
            expect(Math.abs((index * plan.cellSize) / 2 - r - along(n))).toBeLessThan(epsilon);
            return index;
          };
          const a = offset ? j : i,
            c = offset ? i : j;
          const key = [axis, Math.sign(normal(i)), half(a), half(c)].join(":");
          if (seams.has(key)) throw Error("Repeated side " + key);
          seams.set(key, attributes(a) + "|" + attributes(c));
        }
      }
    }
  }
}
