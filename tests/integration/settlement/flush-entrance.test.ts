import { parseDurableId } from "@scenurgy/contracts";
import { verifyFlushEntrance } from "@scenurgy/settlement-pack";
import type { FlushEntranceReadback } from "@scenurgy/settlement-pack";
import { describe, expect, it } from "vitest";

const frame = parseDurableId("test:frontage", "");
const threshold = { xMm: 2000, yMm: 500, zMm: -4000 };
const west: FlushEntranceReadback = {
  exteriorFrame: frame,
  connector: { from: { ...threshold, xMm: -6000 }, to: threshold, halfWidthMm: 750 },
  aperture: {
    frame,
    outward: "-x",
    threshold,
    clearWidthMm: 1500,
    clearHeightMm: 2100,
    interiorReachMm: 1000,
  },
  profile: { widthMm: 1500, heightMm: 2100, interiorReachMm: 1000 },
};

describe("Independent flush frontage projection", () => {
  it("proves exact boundary contact for two perpendicular provider ports", () => {
    expect(verifyFlushEntrance(west)).toBe(1500);
    // Change architecture and frame direction without changing the seam operation.
    expect(
      verifyFlushEntrance({
        ...west,
        connector: { ...west.connector, from: { ...threshold, zMm: -2000 } },
        aperture: { ...west.aperture, outward: "+z" },
      }),
    ).toBe(1500);
  });

  it("refuses a bad frame, approach reversal, 1 mm step, and insufficient profile", () => {
    for (const connector of [
      { ...west.connector, from: { ...threshold, xMm: 8000 } },
      { ...west.connector, to: { ...threshold, yMm: 499 } },
      { ...west.connector, halfWidthMm: 749 },
    ])
      expect(verifyFlushEntrance({ ...west, connector })).toBeUndefined();
    expect(
      verifyFlushEntrance({
        ...west,
        exteriorFrame: parseDurableId("test:other", ""),
      }),
    ).toBeUndefined();
    expect(
      verifyFlushEntrance({
        ...west,
        aperture: { ...west.aperture, interiorReachMm: 999 },
      }),
    ).toBeUndefined();
  });
});
