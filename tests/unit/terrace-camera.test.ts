import { expect, it } from "vitest";
import { terraceTier } from "../../apps/client/player/capabilities/terrace-camera";

it.each([125, 500, 2000])(
  "uses the closest point of a signed elongated boundary at %i mm, with hysteresis",
  (cellMm) => {
    const grid = { originMm: [-50000, 3000, -4500], size: [30, 6, 11], cellMm } as const;
    const xyz = (x: number, y: number, z: number) => ({
      x: (grid.originMm[0] + x * cellMm) / 1000,
      y: (grid.originMm[1] + y * cellMm) / 1000,
      z: (grid.originMm[2] + z * cellMm) / 1000,
    });
    // The same eye at the boundary must have near detail even tens of
    // metres away from the middle of a long profile.
    for (const near of [xyz(0, 0, 0), xyz(34, 4, 5), xyz(29, 10, 7), xyz(4, 2, -4)]) {
      expect(terraceTier(grid, near, "patches")).toBe("cells");
    }
    for (const mid of [xyz(-4.5, 0, 4), xyz(35, 2, 4), xyz(1, -6, 0), xyz(0, 8, 15)]) {
      for (const live of ["cells", "patches"] as const)
        expect(terraceTier(grid, mid, live)).toBe(live);
    }
    for (const far of [xyz(-7, 4, 7), xyz(35, 11, 8), xyz(1, 2, 18), xyz(9, -8, 3)]) {
      expect(terraceTier(grid, far, "cells")).toBe("patches");
    }
    for (const t of ["cells", "patches"] as const) {
      expect(terraceTier(grid, xyz(Number.NaN, 0, 0), t)).toBe(t);
      expect(terraceTier(grid, xyz(0, Infinity, 0), t)).toBe(t);
    }
  },
);
