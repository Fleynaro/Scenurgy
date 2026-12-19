import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildGrievousStructure } from "../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/structure";

/** Return true geometry intersections with an axis-parallel line in the room
 * frame, not metadata bounds. Looking along +Z uses XY as the projection;
 * vertical support uses XZ. Degenerate projected faces are not crossings. */
function hits(meshes: readonly GalleryMesh[], point: readonly [number, number], axis: 1 | 2) {
  const result: { y: number; finish: string }[] = [];
  for (const draw of meshes) {
    const c = draw.positions;
    for (let i = 0; i < draw.indices.length; i += 3) {
      const aa = 3 * draw.indices[i]!,
        bb = 3 * draw.indices[i + 1]!,
        cc = 3 * draw.indices[i + 2]!,
        v = 3 - axis;
      const a = c[aa]!,
        b = c[aa + v]!,
        fx = c[bb]! - a,
        fy = c[bb + v]! - b,
        sx = c[cc]! - a,
        sy = c[cc + v]! - b;
      const determinant = fx * sy - fy * sx;
      if (Math.abs(determinant) < 1e-8) continue;
      const x = point[0] - a,
        z = point[1] - b,
        u = (x * sy - z * sx) / determinant,
        w = (fx * z - fy * x) / determinant;
      if (u <= -1e-5 || w <= -1e-5 || u + w > 1.00001) continue;
      result.push({
        y:
          c[aa + axis]! + u * (c[bb + axis]! - c[aa + axis]!) + w * (c[cc + axis]! - c[aa + axis]!),
        finish: draw.material,
      });
    }
  }
  return result;
}
describe("Grievous bridge measured structural fabrication", () => {
  for (const lod of [0, 1, 2] as const)
    it(
      "keeps all four deck heights, the real two-tier glass and physical owners at LOD " + lod,
      () => {
        const draws = buildGrievousStructure(lod),
          floors = draws.filter((m) => /\.(deck|threshold)$/.test(m.material));
        for (const [x, z, height] of [
          [0.12, -8.1, 0],
          [4.7, -3.3, -0.5],
          [1.24, 3.8, -1],
          [0.12, 5.3, -1.5],
        ] as const) {
          expect(Math.max(...hits(floors, [x, z], 1).map((s) => s.y))).toBeCloseTo(height, 2);
        }
        const look = (x: number, y: number) =>
          hits(draws, [x, y], 2)
            .filter((s) => s.y > 3.9)
            .sort((a, b) => a.y - b.y)[0];
        expect(look(1, 0.65)?.finish).toMatch(/\.glass$/);
        expect(look(1, 0.65)?.y).toBeCloseTo(9.29, 1);
        expect(look(1, 1.8)?.finish).toMatch(/\.glass$/);
        expect(look(1, 1.3)?.finish).not.toMatch(/\.glass$/);
        expect(draws.find((m) => m.material.endsWith(".glass"))?.opacity).toBeLessThan(0.12);
        expect(draws.find((m) => m.material.endsWith(".projection"))?.nonSolid).toBe(true);
        const owners = new Set(draws.flatMap((m) => m.surfaces!.map((s) => s.part)));
        expect(owners.has("grievous.structure.door.leaf.port")).toBe(true);
        expect(owners.has("grievous.structure.door.leaf.starboard")).toBe(true);
        expect(draws.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBeLessThan(
          [28000, 15000, 9000][lod]!,
        );
        for (const m of draws) {
          expect(m.positions.every(Number.isFinite) && m.normals!.every(Number.isFinite)).toBe(
            true,
          );
          expect(m.surfaces!.reduce((sum, s) => sum + s.indexCount, 0)).toBe(m.indices.length);
          expect(m.indices.every((k) => k < m.positions.length / 3)).toBe(true);
        }
      },
    );
  it("does not accept an unrelated renderer LOD", () => {
    expect(() => buildGrievousStructure(9 as 0)).toThrow(/LOD/);
  });
});
