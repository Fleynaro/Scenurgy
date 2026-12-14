import { describe, expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { projectFramedPlanarEvidence } from "@scenurgy/generation";

const frame = parseDurableId("test:plane", "");
const scope = { frame, min: [-10, -3, -10], max: [10, 6, 10] } as const;

describe("verified planar evidence projection", () => {
  it("transfers the actual closed rectangle without expanding its endpoints", () => {
    const region = projectFramedPlanarEvidence(scope, { frame, min: [-10, -0.035], max: [2, 10] });
    // Fractional metre values and exact contact with two scope edges survive; this adapter
    // does not discretize measurements into a brush grid or accept only their centre.
    expect(region).toEqual({
      kind: "region",
      vertices: [
        [-10, -0.035],
        [2, -0.035],
        [2, 10],
        [-10, 10],
      ],
    });
    expect(Object.isFrozen(region)).toBe(true);
  });

  it("does not reinterpret coordinates from a foreign frame or clip an invalid proof", () => {
    for (const measured of [
      { frame: parseDurableId("test:elsewhere", ""), min: [-1, -1], max: [1, 1] },
      { frame, min: [-10.001, 0], max: [1, 1] },
      { frame, min: [0, 1], max: [3, 1] },
      { frame, min: [Number.NaN, 0], max: [3, 1] },
    ] as const)
      expect(projectFramedPlanarEvidence(scope, measured)).toBeUndefined();
  });
});
