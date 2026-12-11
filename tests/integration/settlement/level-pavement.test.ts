import { parseDurableId } from "@scenurgy/contracts";
import { materializeLevelPavement, verifyLevelPavement } from "@scenurgy/settlement-pack";
import { describe, expect, it } from "vitest";

const request = {
  frame: parseDurableId("surface:test", ""),
  footprint: { minXmm: 500, maxXmm: 2000, minZmm: -1500, maxZmm: 1500 },
  groundMm: 6500,
  thicknessMm: 125,
} as const;

describe("reusable finished level paving", () => {
  it("reads back the whole six-sided materialized slab, not a ground paint decal", () => {
    const road = materializeLevelPavement(request);
    expect(road).toBeDefined();
    if (!road) throw Error("A bounded dyadic slab must materialize");
    expect(verifyLevelPavement(request, structuredClone(road))).toBe(true);
    // Welding eight solid corners for native contact must not smooth across visual hard edges.
    expect(road.geometry.positions).toHaveLength(24 * 3);
    expect(road.collision.positions).toHaveLength(8 * 3);
    expect(road.geometry.indices).toHaveLength(36);
    expect(road.collision.indices).toHaveLength(36);
    for (const stream of [road.geometry, road.collision]) {
      const levels = new Set(Array.from(stream.indices).map((i) => stream.positions[i * 3 + 1]));
      expect(levels).toEqual(new Set([6.5, 6.625]));
    }
  });

  it.each(["geometry", "collision"] as const)(
    "rejects a lost face in just the %s stream",
    (stream) => {
      const road = materializeLevelPavement(request);
      if (!road) throw Error("Expected a complete slab before the negative control");
      // Repeating a previously accepted face leaves metadata, dimensions and face counts unchanged.
      // The face boundary no longer closes as the requested rectangular solid.
      const indices = road[stream].indices.slice();
      indices.copyWithin(3, 0, 3);
      expect(
        verifyLevelPavement(request, { ...road, [stream]: { ...road[stream], indices } }),
      ).toBe(false);
      expect(verifyLevelPavement({ ...request, groundMm: 6000 }, road)).toBe(false);
      expect(
        verifyLevelPavement({ ...request, frame: parseDurableId("surface:other", "") }, road),
      ).toBe(false);
    },
  );

  it("declines zero width/thickness and elevations that Float32 cannot carry exactly", () => {
    expect(materializeLevelPavement({ ...request, thicknessMm: 0 })).toBeUndefined();
    expect(
      materializeLevelPavement({ ...request, footprint: { ...request.footprint, minXmm: 2000 } }),
    ).toBeUndefined();
    expect(materializeLevelPavement({ ...request, groundMm: 6501 })).toBeUndefined();
  });
});
