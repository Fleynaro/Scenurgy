import { expect, it } from "vitest";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { wings, place, edges } from "@scenurgy/buildings-pack/apartments/massing";

it("inscribes the upright circulation reserve in 120 independently recombined towers", () => {
  for (let i = 0; i < 120; i++) {
    const p = decodeApartment({
      footprint: ["bar", "oval", "round", "soft"][i % 4],
      floors: 3 + (i % 10),
      width: 17 + (i % 25),
      depth: 13 + (i % 16),
      twist: ((i * 71) % 301) - 150,
      facets: 2 + (i % 6),
      driftZ: (i % 13) - 6,
      driftX: ((i * 7) % 13) - 6,
      taper: (i % 11) / 10 - 0.5,
      wave: 0.85,
      setbacks: i % 9,
    });
    const [tower] = wings(p);
    if (!tower) throw Error("Missing section");
    let worst = -Infinity;
    for (const ring of tower.rings)
      for (const [a, b] of edges(ring))
        for (const x of [-8.5, 8.5])
          for (const z of [-6.5, 6.5])
            worst = Math.max(worst, (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]));
    expect(worst).toBeLessThan(1e-8);
    expect(tower.rings[0]?.[0]?.[0]).toBeCloseTo(-(tower.rings[0]?.[1]?.[0] ?? 0));
  }
});
it("turns each entrance away from a courtyard and preserves its clear span", () => {
  const sections = wings(
    decodeApartment({ footprint: "courtyard", sections: 2, gap: 17, asymmetry: 1 }),
  );
  expect(sections.length).toBe(6);
  for (const w of sections) {
    const [x, z] = place([0, 1], w.yaw, [0, 0]);
    expect(x * w.center[0] + z * w.center[1]).toBeGreaterThan(0);
  }
  expect(Math.max(...sections.map((w) => w.p.floors))).toBeGreaterThan(
    Math.min(...sections.map((w) => w.p.floors)),
  );
});

it("fits folded doors on finely sampled fronts without inventing a wider first floor", () => {
  for (const footprint of ["oval", "soft", "round"])
    for (const interior of [true, false]) {
      const [wing] = wings(
        decodeApartment({
          footprint,
          interior,
          facets: 7,
          width: 17,
          depth: 13,
          roundness: 1,
          doorWidth: 1.85,
        }),
      );
      const ring = wing?.rings[0];
      if (!ring?.[0] || !ring[1]) throw Error("No street elevation");
      expect(ring[1][0] - ring[0][0]).toBeGreaterThanOrEqual(
        1.85 * (interior ? 2 : 1) + 0.36 - 1e-7,
      );
      expect(wing?.rings[1]).toEqual(ring);
      for (const [a, b] of edges(ring)) {
        // Every other point sits to the right of this directed wall.
        for (const [x, z] of ring) {
          if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) > 1e-9)
            throw Error("Concave entrance pier");
        }
      }
    }
});
