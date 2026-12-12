import { parseDurableId } from "@scenurgy/contracts";
import { inspectRouteStrip } from "@scenurgy/generation/routes/strip";
import { verifyWalkJoint } from "@scenurgy/generation/routes/joint";
import { readFaces } from "@scenurgy/generation/routes/mesh";
import { verifyTerrainWalk } from "@scenurgy/nature-pack";
import { expect, it } from "vitest";
import {
  buildHallShell,
  buildHallUpperPassage,
  measureHallUpperPassage,
} from "@scenurgy/settlement-pack/hall-shell";
import { buildHallStair } from "@scenurgy/settlement-pack/hall-stair";
import { verifyInteriorAscent } from "@scenurgy/settlement-pack/specialists/circulation/storey-route";
import { build, fixture } from "../nature/volume-fixture";

const frame = parseDurableId("test:surveyed-upper-floor", "");

it.each([-4375, -3500, 2500])(
  "reads the actual moved upper doorway on both streams at local centre %i",
  (centreMm) => {
    const request = {
      frame,
      westMm: -8000,
      floorMm: 250,
      centerZmm: 750,
      upperExit: { centreMm, widthMm: 1500, heightMm: 2250 },
    };
    const hall = buildHallUpperPassage(request);
    expect(measureHallUpperPassage(request, hall)).toMatchObject({
      at: [8000, 3250, 750 + centreMm],
      direction: 1,
      widthMm: 1250,
    });
    const sealed = buildHallShell(request);
    expect(
      measureHallUpperPassage(request, { ...hall, collision: sealed.collision }),
    ).toBeUndefined();
    expect(
      measureHallUpperPassage(request, { ...hall, geometry: sealed.geometry }),
    ).toBeUndefined();
  },
);

it("measures one supported path from the real stair landing across the east exit to a rock roof", () => {
  const request = {
    frame,
    westMm: -8000,
    floorMm: 250,
    centerZmm: 750,
    upperExit: { centreMm: -3500, widthMm: 1500, heightMm: 2250 },
  };
  const hall = buildHallUpperPassage(request);
  const stair = buildHallStair(request);
  const signal = new AbortController().signal;
  expect(verifyInteriorAscent({ anchor: request, shell: hall, stair }, signal).kind).toBe(
    "Verified",
  );
  const source = measureHallUpperPassage(request, hall, signal);
  if (!source) throw Error("Missing measured upper exit");
  const [x, y, z] = source.at;
  // The native ascent finishes at hall X=10.5m. Separately survey all the rest
  // of that upper corridor, not only the endpoint adjacent to the destination.
  for (const stream of ["geometry", "collision"] as const) {
    const faces = readFaces(hall[stream], [x * 2, y * 2, z * 2]);
    if (typeof faces === "string") throw Error(faces);
    expect(
      inspectRouteStrip(new Map([["hall", faces]]), {
        support: {
          owner: "hall",
          patch: { normal: 1, sign: 1, plane: 0, u: 0, v: 2, u0: -11000, u1: 0, v0: -700, v1: 700 },
        },
        clearance: { min: [-11000, 0, -700], max: [0, 3600, 700], omitUpperX: false },
      }),
    ).toBeUndefined();
  }
  const { q, p } = fixture();
  const rock = { ...q, frame, originMm: [x, y - 2000, z - 5500] as const };
  const surface = build(rock);
  const measured = verifyTerrainWalk(rock, { ...p, outsideCells: 5 }, surface);
  if (measured.kind !== "Verified") throw Error(measured.reason);
  expect(measured.fromMm).toEqual(source.at);
  const destination = {
    ...surface,
    at: measured.fromMm,
    direction: -1 as const,
    axis: "x" as const,
    widthMm: measured.metrics.clearWidthMm,
  };
  expect(
    verifyWalkJoint(source, destination, { widthMm: 700, heightMm: 1800, reachMm: 500 }, signal),
  ).toEqual({ kind: "Verified" });
});

it("refuses an exit extending outside the facade or requiring an unrepresentable half width", () => {
  const request = { frame, westMm: 0, floorMm: 0, centerZmm: 0 };
  expect(() =>
    buildHallUpperPassage({
      ...request,
      upperExit: { centreMm: 6750, widthMm: 1500, heightMm: 2250 },
    }),
  ).toThrow(RangeError);
  expect(() =>
    buildHallUpperPassage({
      ...request,
      upperExit: { centreMm: 0, widthMm: 1501, heightMm: 2250 },
    }),
  ).toThrow(RangeError);
});
