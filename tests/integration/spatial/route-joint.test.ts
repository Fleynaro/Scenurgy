import { parseDurableId } from "@scenurgy/contracts";
import { verifyWalkJoint } from "@scenurgy/generation/routes/joint";
import type { WalkMouth } from "@scenurgy/generation/routes/joint";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { verifyTerrainPortal } from "@scenurgy/nature-pack";
import { expect, it } from "vitest";
import { build, fixture } from "../nature/volume-fixture";

const walker = { widthMm: 700, heightMm: 1800, reachMm: 500 };
const frontIndices = new Uint16Array([0, 1, 2, 0, 2, 3]);

/** A separately authored paved apron in the same frame. It lies wholly on the near side of the
 * Nature stock and uses a different set of vertices. Coordinates are exact metre fractions. */
function pavement(
  at: WalkMouth["at"],
  axis: WalkMouth["axis"],
  outward: WalkMouth["direction"],
  short: boolean = false,
): RouteMesh {
  const [x, y, z] = at.map((v) => v / 1000) as [number, number, number];
  const side = short ? 0.25 : 1;
  const [near, far] = outward > 0 ? [-side, 0] : [0, side];
  const [x0, x1, z0, z1] =
    axis === "x" ? [x + near, x + far, z - 0.5, z + 0.5] : [x - 0.5, x + 0.5, z + near, z + far];
  return {
    positions: new Float32Array([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0]),
    indices: frontIndices,
  };
}

it.each([
  ["x", 1],
  ["x", -1],
  ["z", 1],
  ["z", -1],
] as const)("measures an independent paved approach to native rock, %s %i", (axis, direction) => {
  const { q, p } = fixture(axis, direction),
    terrain = build(q),
    portal = verifyTerrainPortal(q, { ...p, outsideCells: 5 }, terrain);
  if (portal.kind !== "Verified") throw Error(portal.reason);
  // The join is at the outer edge of surveyed rock, not at its inner cave mouth.
  // The Nature witness separately proves the route from that edge beneath the rock roof.
  const along = axis === "x" ? 0 : 2,
    across = axis === "x" ? 2 : 0;
  const station = q.originMm[along] + (direction === 1 ? 0 : q.size[along] * q.cellMm);
  const center = q.originMm[across] + (p.acrossMin + p.widthCells / 2) * q.cellMm;
  const at: WalkMouth["at"] =
    axis === "x" ? [station, portal.floorMm, center] : [center, portal.floorMm, station];
  const paved = pavement(at, axis, direction);
  const source = {
    frame: q.frame,
    at,
    axis,
    direction,
    widthMm: 1000,
    geometry: paved,
    collision: paved,
  };
  const destination = {
    ...terrain,
    at,
    axis,
    direction: direction > 0 ? (-1 as const) : (1 as const),
    widthMm: portal.clearWidthMm,
  };
  expect(verifyWalkJoint(source, destination, walker)).toEqual({ kind: "Verified" });
  expect(
    verifyWalkJoint(
      { ...source, collision: pavement(at, axis, direction, true) },
      destination,
      walker,
    ),
  ).toMatchObject({
    kind: "Rejected",
    reason: "MissingSupport",
    stream: "collision",
    side: "source",
  });
  expect(
    verifyWalkJoint(source, { ...destination, frame: parseDurableId("tests:other", "") }, walker),
  ).toMatchObject({ kind: "Rejected", reason: "MisalignedMouths" });
  expect(verifyWalkJoint(source, { ...destination, direction }, walker)).toMatchObject({
    kind: "Rejected",
    reason: "MisalignedMouths",
  });
});
