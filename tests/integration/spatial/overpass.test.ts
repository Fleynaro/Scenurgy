import { parseDurableId } from "@scenurgy/contracts";
import { verifyGradeSeparatedCrossing } from "@scenurgy/generation/routes/overpass";
import type { CrossingDeck, CrossingDemand } from "@scenurgy/generation/routes/overpass";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { expect, it } from "vitest";

const frame = parseDurableId("test:metropolitan-frame", "");

/** Independent, closed deck bodies. The bottom may move without changing the advertised road
 * datum, so a centreline-height or one-ray check cannot pass the underside negative. */
function deck(x: number, z: number, bottom: number, top: number): RouteMesh {
  return {
    positions: new Float32Array([
      -x,
      top,
      -z,
      -x,
      top,
      z,
      x,
      top,
      z,
      x,
      top,
      -z,
      -x,
      bottom,
      -z,
      -x,
      bottom,
      z,
      x,
      bottom,
      z,
      x,
      bottom,
      -z,
    ]),
    indices: new Uint16Array([
      0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3,
      7, 4, 3, 4, 0,
    ]),
  };
}

const lowerMesh = deck(6, 2.5, -0.25, 0);
const upperMesh = deck(2.5, 6, 4.5, 5);
const lower: CrossingDeck = {
  id: parseDurableId("test:trunk", ""),
  frame,
  axis: "x",
  floorMm: 0,
  geometry: lowerMesh,
  collision: lowerMesh,
};
const upper: CrossingDeck = {
  id: parseDurableId("test:connector", ""),
  frame,
  axis: "z",
  floorMm: 5000,
  geometry: upperMesh,
  collision: upperMesh,
};
const demand: CrossingDemand = {
  frame,
  atMm: [0, 0],
  lower: { widthMm: 4000, headroomMm: 4000, reachMm: 4000 },
  upper: { widthMm: 4000, headroomMm: 4000, reachMm: 4000 },
};

it("certifies both real through strips without inferring a turn from their XZ crossing", () => {
  expect(verifyGradeSeparatedCrossing(lower, upper, demand)).toEqual({
    kind: "Verified",
    relation: "independent",
    riseMm: 5000,
  });
});

it("rejects low physical underside clearance despite unchanged nominal road elevations", () => {
  const thick = { ...upper, collision: deck(2.5, 6, 3.5, 5) };
  expect(verifyGradeSeparatedCrossing(lower, thick, demand)).toMatchObject({
    kind: "Rejected",
    deck: "lower",
    stream: "collision",
    reason: "Obstruction",
  });
});

it("never borrows a supporting surface from another owner, stream, or frame", () => {
  expect(
    verifyGradeSeparatedCrossing({ ...lower, geometry: deck(2.5, 2.5, -0.25, 0) }, upper, demand),
  ).toEqual({ kind: "Rejected", deck: "lower", stream: "geometry", reason: "MissingSupport" });
  expect(
    verifyGradeSeparatedCrossing(
      lower,
      { ...upper, frame: parseDurableId("test:another-frame", "") },
      demand,
    ),
  ).toEqual({ kind: "Rejected", reason: "InvalidCrossing" });
  expect(verifyGradeSeparatedCrossing(lower, { ...upper, id: lower.id }, demand)).toEqual({
    kind: "Rejected",
    reason: "InvalidCrossing",
  });
});
