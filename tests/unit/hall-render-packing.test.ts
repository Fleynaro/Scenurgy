import { describe, expect, it } from "vitest";
import { parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { packHouseSurfaces } from "../../apps/client/river-house-render-batches";

const stone = parseLocalId("stone", ""),
  timber = parseLocalId("timber", "");

/** Lightweight alternating material partition for testing a profile's boundary, not hall shape.
 * @param n - Number of independent construction ranges, each containing one distinct triangle.
 * @returns Actual SDK batch whose source index triplets identify the original face unequivocally. */
function splitRanges(n: number): GeometryBatch {
  const positions = Float32Array.from({ length: 9 * n }, (_, i) => {
    const face = Math.floor(i / 9);
    return [face, 0, 0, face, 0, 1, face + 1, 0, 0][i % 9] ?? 0;
  });
  return {
    id: parseLocalId("packing-fixture", ""),
    positions,
    normals: Float32Array.from({ length: 9 * n }, (_, i) => Number(i % 3 === 1)),
    indices: Uint16Array.from({ length: 3 * n }, (_, i) => i),
    surfaces: Array.from({ length: n }, (_, i) => ({
      firstIndex: i * 3,
      indexCount: 3,
      slot: i % 2 ? timber : stone,
    })),
    mapping: { kind: "triplanar", metresPerUnit: 1 },
  };
}

describe("bounded hall material batching", () => {
  it("keeps the original cottage budget and preserves every winding and part beyond 128 ranges", () => {
    const part155 = splitRanges(155);
    // The new hall profile is opt-in. It raises only the bounded number of source parts, NOT
    // triangle capacity or material draws. Default callers still reject 129+ source ranges.
    expect(() => packHouseSurfaces(part155)).toThrow(RangeError);
    const packed = packHouseSurfaces(part155, 256);
    expect(packed.groups.map((group) => group.slot)).toEqual(["stone", "timber"]);
    for (const [i, original] of packed.sourceFaces.entries()) {
      const truth = part155.indices.subarray(3 * original, 3 * original + 3);
      expect(packed.indices.subarray(3 * i, 3 * i + 3)).toEqual(truth);
    }
    expect(new Set(packed.sourceFaces).size).toBe(155);
  });

  it("bounds before allocating even when every submitted range is otherwise valid", () => {
    // Excessively fragmented material data is not silently truncated into missing triangles.
    expect(() => packHouseSurfaces(splitRanges(256), 256)).not.toThrow();
    expect(() => packHouseSurfaces(splitRanges(257), 256)).toThrow(RangeError);
    expect(() => packHouseSurfaces(splitRanges(1), Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
