import { describe, expect, it } from "vitest";
import { clampTerrainFocus, terrainWindowAt } from "../../apps/client/terrain/rendering/terrain-camera";
import type { TerrainWindowX } from "../../apps/client/terrain/rendering/terrain-camera";

describe("bounded terrain camera", () => {
  it("projects to legal window centres without wrapping or inventing a cell", () => {
    // A world-space projection cannot translate an invalid pose into a west
    // or east generation request. Both public functions reject nonfinite input.
    expect([-Number.MAX_VALUE, -0, 0.25, 32, 64, Number.MAX_VALUE].map(clampTerrainFocus)).toEqual([
      0, 0, 0.25, 32, 64, 64,
    ]);
    for (const x of [NaN, Infinity, -Infinity]) {
      expect(() => clampTerrainFocus(x)).toThrow(RangeError);
      expect(() => terrainWindowAt(x, -1)).toThrow(RangeError);
    }
  });

  it("retains either window inside the deadband and switches on the thresholds", () => {
    // Trace a complete approach, reversal, jitter and return. The initial
    // and final positions agree even after overshooting both legal centres.
    const path = [-10, 24, 32, 39.999, 40, 39.999, 32, 24.001, 24, 100, 0];
    let previous: TerrainWindowX = -1;
    const windows = path.map((x) => (previous = terrainWindowAt(x, previous)));
    expect(windows).toEqual([-1, -1, -1, -1, 0, 0, 0, 0, -1, 0, -1]);
    // Quantify over both histories: the deadband is memory, not rounding to
    // a single preferred cell. Reapplying an unchanged pose is idempotent.
    for (const history of [-1, 0] as const) {
      for (let tenth = -640; tenth <= 1280; tenth++) {
        const position = tenth / 10;
        const demand = terrainWindowAt(position, history);
        const expected = position <= 24 ? -1 : position >= 40 ? 0 : history;
        expect(demand).toBe(expected);
        expect(terrainWindowAt(position, demand)).toBe(demand);
      }
    }
  });
});
