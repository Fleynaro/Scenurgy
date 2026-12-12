import { expect, it } from "vitest";
import { decodeCommercial, type Commercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { towers, podium } from "@scenurgy/buildings-pack/commercial/massing";
import { edges } from "@scenurgy/buildings-pack/apartments/massing";

it("preserves core corners, entrance and bridge bearings under unrelated deformations", () => {
  const plans: Commercial["footprint"][] = [
    "rectangle",
    "chamfer",
    "round",
    "soft",
    "polygon",
    "oval",
    "lens",
  ];
  for (let j = 0; j < 140; j++) {
    const p = decodeCommercial({
      floors: 3 + (j % 8),
      footprint: plans[j % 7],
      asymmetry: (j % 7) / 10,
      twist: ((j * 53) % 449) - 224,
      taper: ((j * 13) % 129) / 100 - 0.64,
      driftX: (j % 41) - 20,
      driftZ: 19 - (j % 40),
      facets: 2 + (j % 6),
      wave: 0.7,
      belly: -0.7,
      cantilever: 5,
      towers: 2,
      bridges: 3,
      podiumFloors: j % 3,
      doorWidth: 3.2,
    });
    const site = towers(p);
    const [west, east] = site;
    if (!west || !east) throw Error("missing core");
    expect(west.right).toEqual(east.left);
    const maxX = Math.max(...west.rings.flat().map((v) => v[0])) + west.x;
    const minX = Math.min(...east.rings.flat().map((v) => v[0])) + east.x;
    expect(minX - maxX).toBeCloseTo(p.gap + 2 * p.wallThickness);
    for (const wing of site) {
      const { width, depth } = wing.core;
      for (const [i, ring] of wing.rings.entries()) {
        const runs = edges(ring);
        for (const [a, b] of runs) {
          const x = a[1] - b[1],
            z = b[0] - a[0];
          if (
            Math.hypot(x, z) < 1e-6 ||
            x * a[0] + z * a[1] < (Math.abs(x) * width + Math.abs(z) * depth) / 2 - 1e-6
          )
            throw Error("core outside section");
        }
        if (!i)
          expect(runs.some(([a, b]) => a[1] === b[1] && a[0] <= -1.8 && b[0] >= 1.8)).toBe(true);
        if (west.right.has(i))
          expect(
            runs.some(
              ([a, b]) =>
                a[0] === b[0] &&
                a[0] * (wing === west ? 1 : -1) > 0 &&
                Math.min(a[1], b[1]) <= -2.4 &&
                Math.max(a[1], b[1]) >= 2.4,
            ),
            JSON.stringify({ j, i, ring }),
          ).toBe(true);
      }
    }
  }
});
it("forms joined returns independently of tower count and refuses excessive work before meshing", () => {
  for (const [composition, count] of Object.entries({ ell: 2, u: 3, comb: 5 })) {
    const p = decodeCommercial({ composition });
    const row = towers(p);
    expect(row).toHaveLength(count);
    expect(podium(p)).toBe(1);
    expect(row[0]?.right.has(0)).toBe(true);
  }
  expect(() => towers(decodeCommercial({ towers: 5, floors: 120 }))).toThrow();
});
