import { expect, it } from "vitest";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { mesh, slot } from "@scenurgy/buildings-pack/houses/mesh";
import { halls, type Bearing } from "@scenurgy/buildings-pack/industrial/plan";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { services } from "@scenurgy/buildings-pack/industrial/services";

it("keeps engineering plots outside the shell and retains the exact skin of each surviving feature", () => {
  for (const tower of ["lattice", "clock", "cooling", "stair"]) {
    const p = decodeIndustrial({
      tower,
      stacks: 2,
      silos: 3,
      tanks: 2,
      stackPattern: "striped",
      pipes: 3,
      stackGallery: true,
    });
    const seen = new Set<string>();
    let previous = Infinity;
    for (const level of [0, 1, 2]) {
      const d = new Draft(level),
        bearings: Bearing[] = [];
      services(d, halls(p), p, bearings);
      expect(bearings.length > 0).toBe(!level);
      expect(d.groups.size).toBe(9);
      for (const s of d.shapes) {
        if (!level) seen.add(slot(s));
        else if (!seen.has(slot(s))) throw Error("Unexpected slot " + slot(s));
        if (s.center[2] > -p.depth / 2) throw Error("Utility crosses rear wall");
      }
      const batches = mesh(d);
      const indices = batches.reduce((n, b) => n + b.indices.length, 0);
      expect(indices).toBeLessThan(previous);
      previous = indices;
    }
  }
  const d = new Draft(0),
    p = decodeIndustrial({ pipes: 0, stacks: 0 });
  services(d, halls(p), p);
  expect(d.shapes).toEqual([]);
});
