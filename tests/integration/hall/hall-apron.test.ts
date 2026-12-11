import { parseDurableId } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import { buildHallApron } from "../../../apps/client/hall/apron";

describe("reference hall's real exterior apron", () => {
  it("installs a closed independent collider and actual upward support at the same threshold", () => {
    // Translating all three coordinates catches confusing a local west face with global X=0,
    // or reporting usable support from the render's visual offset instead of the contact mesh.
    const apron = buildHallApron({
      frame: parseDurableId("fixture:parallel-frame", ""),
      westMm: 7250,
      floorMm: 2125,
      centerZmm: -9250,
    });
    expect(apron.frame).toBe("fixture:parallel-frame");
    for (const mesh of [apron.geometry, apron.collision]) {
      const floorTriangles = [];
      for (let i = 0; i < mesh.indices.length; i += 3) {
        const [a, b, c] = Array.from(mesh.indices.slice(i, i + 3), (n) =>
          Array.from(mesh.positions.slice(n * 3, n * 3 + 3)),
        );
        if (!a || !b || !c || [a, b, c].some((v) => v.length !== 3))
          throw Error("Bad indexed triangle");
        if (a[1] !== 2.125 || b[1] !== 2.125 || c[1] !== 2.125) continue;
        // Right-handed XZ signed area with an upward Y normal. Area 6m² means the shared
        // diagonal did not create duplicate face coverage or leave a part of the entry unsupported.
        const area =
          ((b[2] ?? 0) - (a[2] ?? 0)) * ((c[0] ?? 0) - (a[0] ?? 0)) -
          ((b[0] ?? 0) - (a[0] ?? 0)) * ((c[2] ?? 0) - (a[2] ?? 0));
        expect(area).toBeGreaterThan(0);
        floorTriangles.push({ area: area / 2, points: [a, b, c] });
      }
      expect(floorTriangles).toHaveLength(2);
      expect(floorTriangles.reduce((acc, t) => acc + t.area, 0)).toBe(6);
      const x = floorTriangles.flatMap((t) => t.points.map((v) => v[0]));
      expect(x).toContain(5.25);
      expect(x).toContain(7.25);
    }
    expect(apron.collision.positions).toHaveLength(8 * 3);
    const edgeTally = new Map<string, number>();
    for (let i = 0; i < apron.collision.indices.length; i += 3) {
      const [a, b, c] = apron.collision.indices.slice(i, i + 3);
      if (a === undefined || b === undefined || c === undefined)
        throw Error("Missing collider face");
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ] as const) {
        const key = [Math.min(u, v), Math.max(u, v)].join(",");
        edgeTally.set(key, (edgeTally.get(key) ?? 0) + 1);
      }
    }
    // Every edge is paired in the welded native solid, including the cap around the threshold.
    expect(edgeTally.size).toBe(18);
    expect([...edgeTally.values()].every((n) => n === 2)).toBe(true);
  });
});
