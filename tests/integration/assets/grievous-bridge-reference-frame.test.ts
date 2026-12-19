import { describe, expect, it } from "vitest";
import {
  grievousReferenceDirection,
  grievousReferencePoint,
} from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/reference-frame";

describe("The surveyed Grievous bridge coordinate frame", () => {
  it("uses the authored aft threshold, centre line and bow without stretching source axes", () => {
    expect(grievousReferencePoint([8168, -6912, -76])).toEqual([0, 0, -10.125]);
    expect(grievousReferencePoint([8816, -6912, -76])).toEqual([0, 0, 0]);
    expect(grievousReferencePoint([8880, -6848, -12])).toEqual([1, 1, 1]);
    expect(grievousReferencePoint([9468, -6976, -76])).toEqual([0, -1, 10.1875]);
  });

  it("preserves unit normals but reverses the basis orientation once", () => {
    expect(grievousReferenceDirection([1, 0, 0])).toEqual([0, 0, 1]);
    expect(grievousReferenceDirection([0, 1, 0])).toEqual([0, 1, 0]);
    expect(grievousReferenceDirection([0, 0, 1])).toEqual([1, 0, 0]);
    const n = grievousReferenceDirection([0.6, 0.8, 0]);
    expect(Math.hypot(...n)).toBeCloseTo(1, 12);
  });
});
