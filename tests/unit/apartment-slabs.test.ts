import { expect, it } from "vitest";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { floorPlan } from "@scenurgy/buildings-pack/apartments/interior";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { outlines, edges } from "@scenurgy/buildings-pack/apartments/massing";
import { hull, offset, slab, type Bearing } from "@scenurgy/buildings-pack/apartments/slab";

it("subtracts both wells from each swept plate, in triangles and in contact", () => {
  for (let i = 0; i < 100; i++) {
    const p = decodeApartment({
      floors: 3,
      twist: i * 3 - 150,
      footprint: ["soft", "bar", "oval", "round"][i % 4],
      taper: (i % 9) / 10 - 0.4,
      driftX: (i % 11) - 5,
      stairSide: i % 2 ? "left" : "right",
    });
    const [a, b] = outlines(p);
    if (!a || !b) throw Error("Missing adjacent floors");
    const plan = floorPlan(p, 1, b),
      ring = offset(hull([...a, ...b]), 0.35);
    const d = new Draft(0),
      bars: Bearing[] = [];
    slab(d, p, "test", 1, ring, plan.holes, bars);
    const area = (points: typeof a) =>
      Math.abs(edges(points).reduce((sum, [[x, z], [u, v]]) => sum + x * v - z * u, 0)) / 2;
    const visible = d.shapes
      .filter((s) => s.outward?.[1] === 1)
      .reduce((sum, s) => sum + area(s.points?.map(([x, , z]) => [x, z]) ?? []), 0);
    expect(plan.holes).toHaveLength(2);
    expect(visible).toBeCloseTo(
      area(ring) - plan.holes.reduce((v, h) => v + (h.x1 - h.x0) * (h.z1 - h.z0), 0),
      3,
    );
    for (const h of plan.holes)
      expect(
        bars.some(
          ({ center: [x, , z], size: [w, , l] }) =>
            x + w / 2 > h.x0 + 1e-6 &&
            x - w / 2 < h.x1 - 1e-6 &&
            z + l / 2 > h.z0 + 1e-6 &&
            z - l / 2 < h.z1 - 1e-6,
        ),
      ).toBe(false);
  }
});
