import { inspectRouteStrip } from "@scenurgy/asset-sdk/geometry-evidence/strip";
import type { RouteStrip } from "@scenurgy/asset-sdk/geometry-evidence/strip";
import { readFaces } from "@scenurgy/asset-sdk/geometry-evidence/mesh";
import type { Face, Point } from "@scenurgy/asset-sdk/geometry-evidence/mesh";
import { expect, it } from "vitest";

/** Test the actual indexed triangles. The owner map is an installed witness, not a builder label. */
function faces(corners: readonly Point[]): readonly Face[] {
  const result = readFaces(
    {
      positions: new Float32Array(corners.flat()),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    },
    [0, 0, 0],
  );
  if (typeof result === "string") throw new Error(result);
  return result;
}

function floor(x0: number, x1: number, h: number) {
  return faces([
    [x0, h, -0.25],
    [x0, h, 0.25],
    [x1, h, 0.25],
    [x1, h, -0.25],
  ]);
}

type Owner = "measured:floor" | "measured:riser" | "separate:cover";
const strip: RouteStrip<Owner> = {
  support: {
    owner: "measured:floor",
    patch: { normal: 1, sign: 1, plane: 250, u: 0, v: 2, u0: 0, u1: 2000, v0: -500, v1: 500 },
  },
  riser: {
    owner: "measured:riser",
    patch: { normal: 0, sign: -1, plane: 0, u: 2, v: 1, u0: -500, u1: 500, v0: 0, v1: 250 },
  },
  clearance: { min: [0, 250, -500], max: [2000, 3750, 500], omitUpperX: false },
};
const correctRiser = faces([
  [0, 0, -0.25],
  [0, 0, 0.25],
  [0, 0.125, 0.25],
  [0, 0.125, -0.25],
]);

it("proves a step from independent positive physical witnesses, not their owner names", () => {
  const stock = new Map<Owner, readonly Face[]>([
    ["measured:floor", floor(0, 1, 0.125)],
    ["measured:riser", correctRiser],
  ]);
  expect(inspectRouteStrip(stock, strip)).toBeUndefined();
  const changed = new Map(stock);
  changed.set("separate:cover", stock.get("measured:floor") ?? []);
  changed.set("measured:floor", floor(0, 0.75, 0.125));
  expect(inspectRouteStrip(changed, strip)).toBe("MissingSupport");
  changed.set("measured:floor", floor(0, 1, 0.125));
  changed.delete("measured:riser");
  expect(inspectRouteStrip(changed, strip)).toBe("MissingRiser");
});

it("rejects a zero-thickness cap from a different owner in either independently checked stream", () => {
  const stock = new Map<Owner, readonly Face[]>([
    ["measured:floor", floor(0, 1, 0.125)],
    ["measured:riser", correctRiser],
  ]);
  const visual = new Map(stock);
  const collision = new Map(stock);
  collision.set("separate:cover", floor(0.5, 0.75, 1));
  expect(inspectRouteStrip(visual, strip)).toBeUndefined();
  expect(inspectRouteStrip(collision, strip)).toBe("Obstruction");
  collision.set("separate:cover", floor(0.5, 0.75, 2));
  expect(inspectRouteStrip(collision, strip)).toBeUndefined();
});
