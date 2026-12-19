import { it, expect } from "vitest";
import { Draft } from "../../asset-packs/buildings/houses/draft";
import { slab } from "../../asset-packs/buildings/apartments/slab";
import { closeDecks } from "../../asset-packs/buildings/apartments/interior/tiles";
import type { Point } from "../../asset-packs/buildings/apartments/massing";

it("keeps true deck area and wells under rectangular, chamfered and skew outlines", () => {
  for (let i = 0; i < 36; i++) {
    const d = new Draft(0);
    const x = i % 4,
      z = i % 3,
      ring: Point[] = [
        [-10, 7],
        [10, 7],
        [10 + x, -7 + z],
        [9 + x, -7],
        [-10, -7],
      ];
    const area = (pts: readonly Point[]) =>
      Math.abs(
        pts.reduce((a, [x, z], k) => {
          const q = pts[(k + 1) % pts.length];
          return q ? a + x * q[1] - z * q[0] : a;
        }, 0) / 2,
      );
    slab(d, { floors: 3, storeyHeight: 3, interior: true, fins: 0, bands: 0 }, "floor", 1, ring, [
      { x0: -2, x1: 1, z0: -1, z1: 3 },
    ]);
    closeDecks(d);
    let actual = 0;
    for (const s of d.shapes) {
      if (s.points) {
        if (s.outward?.[1] === 1) actual += area(s.points.map(([x, , z]) => [x, z]));
        continue;
      }
      const [x, y, z] = s.center,
        [w, h, t] = s.size;
      expect(y + h / 2).toBeCloseTo(3);
      expect(
        x + w / 2 <= -2 + 1e-6 ||
          x - w / 2 >= 1 - 1e-6 ||
          z + t / 2 <= -1 + 1e-6 ||
          z - t / 2 >= 3 - 1e-6,
      ).toBe(true);
      actual += w * t;
    }
    expect(actual).toBeCloseTo(area(ring) - 12, 4);
  }
});

it("fits timber and mineral stairs to identical holes without changing tread contacts", async () => {
  const { fitWell, flight } = await import("@scenurgy/buildings-pack/architecture");
  for (const [rise, depth] of [
    [3.65, 3.8],
    [4.4, 6],
    [7.2, 4.65],
  ] as const) {
    const well = fitWell(rise, depth, 2.1);
    const runs = [false, true].map((timber) => {
      const d = new Draft(1);
      flight(d, "landing", well, rise, (x, y, z) => [x, y, z], timber);
      const treads = d.shapes.filter((s) => s.type === "StairTread");
      expect(treads).toHaveLength(2 * well.steps);
      expect(treads.every((t) => t.finish === (timber ? "wood" : "stone"))).toBe(true);
      expect(Math.max(...treads.map((s) => s.center[1] + s.size[1] / 2))).toBeCloseTo(rise, 6);
      return treads.map((t) => [t.center, t.size]);
    });
    expect(runs[0]).toEqual(runs[1]);
  }
  expect(() => fitWell(7.2, 3.2)).toThrow(RangeError);
});
