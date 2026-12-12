import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import {
  verifyGradeSeparatedCrossing,
  type CrossingDeck,
  type CrossingDemand,
} from "@scenurgy/generation/routes/overpass";
import { expect, it } from "vitest";
import { withNativeContacts, type ContactQueries } from "../physics/native-contact-chamber";

type Block = readonly [
  xMin: number,
  yMin: number,
  zMin: number,
  xMax: number,
  yMax: number,
  zMax: number,
];
type Frame = (x: number, y: number, z: number) => Vec3;
type Stream = "geometry" | "collision";
const frame = parseDurableId("metro:interchange", ""),
  trunk = parseDurableId("metro:trunk", ""),
  flyover = parseDurableId("metro:flyover", "");

/** Closed solids in local metres; each face winds outwards, including the
 * soffit. No road graph or production projection is used to produce a triangle.
 * @param place - Rigid, orientation-preserving map into the shared survey.
 * @param blocks - Solid pavement, piers or an independently owned replacement.
 * @param stream - Exercise both legal index layouts without sharing storage. */
function mesh(place: Frame, blocks: readonly Block[], stream: Stream): RouteMesh {
  const xyz: number[] = [],
    indices: number[] = [];
  for (const [a, b, c, x, y, z] of blocks) {
    const base = xyz.length / 3;
    for (const h of [b, y])
      xyz.push(...place(a, h, c), ...place(x, h, c), ...place(x, h, z), ...place(a, h, z));
    // Bottom ring then top ring; preserve the vertical edges between them.
    for (const [i, j, k, l] of [
      [0, 1, 2, 3],
      [4, 7, 6, 5],
      [0, 3, 7, 4],
      [1, 5, 6, 2],
      [0, 4, 5, 1],
      [3, 2, 6, 7],
    ] as const) {
      indices.push(base + i, base + j, base + k, base + i, base + k, base + l);
    }
  }
  return {
    positions: new Float32Array(xyz),
    indices: stream === "geometry" ? new Uint32Array(indices) : new Uint16Array(indices),
  };
}

/** The lower through lane is 4 m wide. A pier normally stands on its shoulder,
 * outside the requested body. All coordinates are binary fractions so a change
 * of frame cannot manufacture an invalid Float32 observation.
 * @param rotated - Translate and interchange the two road axes.
 * @param fault - Disturb only one physical stream; the other remains valid. */
function junction(rotated: boolean, fault?: "pier" | "owner") {
  const place: Frame = rotated
    ? (x, y, z) => [12.25 - z, 1.5 + y, -9.5 + x]
    : (x, y, z) => [-9.25 + x, -1.5 + y, 3 + z];
  const [x0, y0, z0] = place(0, 0, 0);
  const demand: CrossingDemand = {
    frame,
    atMm: [1000 * x0, 1000 * z0],
    lower: { widthMm: 4000, headroomMm: 4000, reachMm: 9000 },
    upper: { widthMm: 3000, headroomMm: 3500, reachMm: 7000 },
  };
  // An exact 125 mm transverse slice can be reassigned without opening even a
  // hairline physical gap. A ray or union coverage alone cannot catch the swap.
  const road: Block = [-10, -0.5, -2.5, 10, 0, 2.5];
  const sliver: Block = [3.5, -0.5, -2.5, 3.625, 0, 2.5];
  const lower: CrossingDeck = {
    id: trunk,
    frame,
    axis: rotated ? "z" : "x",
    floorMm: y0 * 1000,
    geometry: mesh(place, [road], "geometry"),
    collision: mesh(
      place,
      fault === "owner"
        ? [
            [-10, -0.5, -2.5, 3.5, 0, 2.5],
            [3.625, -0.5, -2.5, 10, 0, 2.5],
          ]
        : [road],
      "collision",
    ),
  };
  const bridge: Block = [-2, 5.5, -8, 2, 6, 8];
  const left: Block = [0.75, 0, -2.5, 1.25, 5.5, -2.25];
  const right: Block = [0.75, 0, 2.25, 1.25, 5.5, 2.5];
  const fouled: Block = [0.75, 0, 1.875, 1.25, 5.5, 2.125];
  const upper: CrossingDeck = {
    id: flyover,
    frame,
    axis: rotated ? "x" : "z",
    floorMm: (y0 + 6) * 1000,
    geometry: mesh(place, [bridge, left, fault === "pier" ? fouled : right], "geometry"),
    collision: mesh(
      place,
      fault === "owner" ? [bridge, left, right, sliver] : [bridge, left, right],
      "collision",
    ),
  };
  return { place, lower, upper, demand };
}

type Fixture = ReturnType<typeof junction>;

/** The two decks are present simultaneously. Native sweeps below measure slim
 * columns through the road, not a claim that a capsule represents a vehicle.
 * The production proof separately checks the full rectangular prism.
 * @param local - Complete fixture in one frame. @param stream - Which real meshes to install.
 * @param check - Independent native probes in the same transformed frame. */
async function inspect(local: Fixture, stream: Stream, check: (queries: ContactQueries) => void) {
  await withNativeContacts(
    {
      frame,
      covered: { min: [-32, -8, -32], max: [32, 20, 32] },
      bodies: [local.upper, local.lower].map((deck) => ({ owner: deck.id, contact: deck[stream] })),
      profile: { radius: 0.25, height: 3, maxDistance: 32, endpointError: 1e-5 },
    },
    check,
  );
}

it.each([false, true])(
  "keeps real passages separate through both streams; exchanged axes: %s",
  async (rotated) => {
    const scene = junction(rotated),
      { place: p, demand, lower, upper } = scene;
    expect(verifyGradeSeparatedCrossing(lower, upper, demand)).toEqual({
      kind: "Verified",
      relation: "independent",
      riseMm: 6000,
    });
    for (const stream of ["geometry", "collision"] as const)
      await inspect(scene, stream, ({ ray, sweep }) => {
        for (const high of [false, true]) {
          const owner = high ? flyover : trunk;
          const profile = high ? demand.upper : demand.lower;
          const run = profile.reachMm / 1000;
          const edge = profile.widthMm / 2000 - 0.25;
          const at = (along: number, h: number, across: number) =>
            high ? p(across, 6 + h, along) : p(along, h, across);
          for (const side of [-edge, 0, edge]) {
            // Ten millimetres of separation keep the swept body off its own floor.
            const a = at(-run, 1.51, side),
              b = at(run, 1.51, side);
            expect(sweep(a, b)).toMatchObject({ kind: "Clear" });
            expect(sweep(b, a)).toMatchObject({ kind: "Clear" });
            for (let s = -run; s <= run; s += 0.25) {
              const hit = ray(at(s, 0.125, side), at(s, -0.125, side));
              if (
                hit.kind !== "Hit" ||
                hit.owner !== owner ||
                Math.abs(hit.position[1] - at(s, 0, side)[1]) > 1e-4
              )
                throw Error(JSON.stringify({ stream, owner, s, side, hit }));
            }
          }
        }
        const underside = ray(p(0.25, 0.125, 0.375), p(0.25, 5.875, 0.375));
        expect(underside).toMatchObject({ kind: "Hit", owner: flyover });
        if (underside.kind === "Hit") expect(underside.position[1]).toBeCloseTo(p(0, 5.5, 0)[1], 4);
      });
  },
);

it("detects a 125 mm shoulder intrusion missed by both centrelines and the clean collider", async () => {
  const scene = junction(true, "pier"),
    { place: p, demand, lower, upper } = scene;
  expect(verifyGradeSeparatedCrossing(lower, upper, demand)).toEqual({
    kind: "Rejected",
    reason: "Obstruction",
    deck: "lower",
    stream: "geometry",
  });
  for (const stream of ["geometry", "collision"] as const)
    await inspect(scene, stream, ({ sweep }) => {
      const pass = (offset: number) => sweep(p(-7, 1.51, offset), p(7, 1.51, offset));
      expect(pass(0)).toMatchObject({ kind: "Clear" });
      expect(pass(1.75)).toMatchObject(
        stream === "geometry" ? { kind: "Blocked", owner: flyover } : { kind: "Clear" },
      );
    });
});

it("does not borrow an adjacent owner's pavement even when the physical union is seamless", async () => {
  const scene = junction(false, "owner"),
    { place: p, demand, lower, upper } = scene;
  expect(verifyGradeSeparatedCrossing(lower, upper, demand)).toEqual({
    kind: "Rejected",
    reason: "MissingSupport",
    deck: "lower",
    stream: "collision",
  });
  for (const stream of ["geometry", "collision"] as const)
    await inspect(scene, stream, ({ ray }) => {
      for (const x of [3.375, 3.5625, 3.75]) {
        const contact = ray(p(x, 0.25, 0.5), p(x, -0.25, 0.5));
        const owner = x === 3.5625 && stream === "collision" ? flyover : trunk;
        expect(contact).toMatchObject({ kind: "Hit", owner });
        if (contact.kind === "Hit") expect(contact.position[1]).toBeCloseTo(p(0, 0, 0)[1], 4);
      }
    });
});
