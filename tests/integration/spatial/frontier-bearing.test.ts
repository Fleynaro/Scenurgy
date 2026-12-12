import { expect, it } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import {
  solveSite,
  verifySite,
  type Cell,
  type SiteRequest,
  type SiteSample,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import { habitatSitePack, installSiteProviders } from "@scenurgy/settlement-pack/specialists";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  planSiteFrontier,
  supportsFrontierArms,
  observeFrontierRoadMouth,
} from "@scenurgy/settlement-pack/frontier";
import {
  buildRoadBearing,
  verifyRoadBearing,
  type RoadBearingRequest,
  type RoadBearingSurvey,
} from "@scenurgy/settlement-pack/transport/bearing";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import {
  verifyLiteralRoadSeam,
  type LiteralRim,
} from "@scenurgy/settlement-pack/transport/literal-seam";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import {
  proposeDistrictRoads,
  type DistrictRoadRequest,
} from "@scenurgy/settlement-pack/transport/district-proposal";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const id = (key: string) => parseDurableId("bench:" + key, "");
const frame = id("work"),
  upper = id("elevated"),
  lower = id("existing");
const pitch = 6;
const signal = new AbortController().signal;
type Land = RoadBearingSurvey["foundation"];

/** @param yaw - Quarter turns of the XZ grid: positive X becomes negative Z.
 * @returns The same right-handed rotation for survey stations and metric stock. */
function orientation(yaw: number) {
  const rotate = (u: number, v: number): Cell => {
    for (let k = 0; k < yaw; k++) [u, v] = [v, -u];
    return [u, v];
  };
  const grid = (x: number, z: number): Cell => {
    const [u, v] = rotate(x - 10, z - 10);
    return [u + 10, v + 10];
  };
  const axes = (x: number, y: number, z: number): Vec3 => {
    const [u, v] = rotate(x, z);
    return [u, y, v];
  };
  return { grid, axes };
}
type Turn = ReturnType<typeof orientation>;

/** @param mesh - Registered indexed stock. @param shift - Block to road origin in metres.
 * @returns Whole mesh in the new frame. Never reconstruct Y from the station recipe. */
function translated(mesh: RouteMesh, shift: Cell): RouteMesh {
  return {
    positions: mesh.positions.map((n, i) =>
      i % 3 === 0 ? n + shift[0] : i % 3 === 2 ? n + shift[1] : n,
    ),
    indices: mesh.indices.slice(),
  };
}

/** @param geometry - Actual emitted render batches, not the contact reader's buffers.
 * @returns The visible ground triangles, preserving winding and all vertices. */
function visible(geometry: SiteGeometry): RouteMesh {
  const positions: number[] = [];
  for (const b of geometry.batches)
    for (const p of b.parts) {
      if (p.owner !== null || p.part !== "ground") continue;
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const offset = 3 * Number(b.indices[i]);
        positions.push(...b.positions.subarray(offset, offset + 3));
      }
    }
  return {
    positions: Float32Array.from(positions),
    indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i),
  };
}

/** @param turn - Both the paint and the observation basis rotate.
 * @param tilt - Opposite height edits (metres) at the ends of one 6 m interval.
 * @returns The registered signed block containing the footprints. The three
 * existing path mouths remain real, dry and unchanged, even in the failing cases. */
async function generate(turn: Turn, tilt: number, measureMouth = false): Promise<Land> {
  const { grid } = turn;
  const kit = await installSiteProviders([habitatSitePack]);
  const samples: SiteSample[] = [];
  const height = (x: number, z: number, y: number) =>
    samples.push({ at: grid(x, z), layer: "height", value: y / 8 });
  // Offset the 45 mm dry path lift so all three station surfaces land exactly
  // on the 125 mm road lattice, independently of the hostile terrain change.
  const roads = [
    [6, 7],
    [10, 0.125],
    [14, 7],
  ] as const;
  for (const [x, top] of roads)
    for (let z = 0; z <= 20; z++) {
      height(x, z, top - 0.045);
      samples.push({ at: grid(x, z), layer: "road", value: 1 });
    }
  for (const [x, y] of [
    [8, 2 - tilt],
    [9, 2 + tilt],
    [11, 2],
    [12, 2],
  ] as const)
    height(x, 0, y);
  const request: SiteRequest = {
    size: 21,
    cellSize: pitch,
    seed: 2060252729,
    style: { hue: 77, richness: 0.6, period: 0.58 },
    relief: 8,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    samples,
    items: [],
    links: [],
  };
  const result = solveSite(request, { stock: kit.stock });
  if (result.kind !== "Witness") throw Error(result.detail);
  const plan = result.plan;
  expect(verifySite(request, plan, kit.stock)).toBe(true);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  const cellAt = (x: number): Cell => {
    const [u, v] = grid(x, -1);
    return [Math.floor(u / frontierSide), Math.floor(v / frontierSide)];
  };
  for (const [x, top] of roads) {
    const [u, v] = grid(x, 0);
    const [dx, dz] = grid(x, -1);
    const port = field.ports.find(
      (p) =>
        p.kind === "road" &&
        p.at[0] === u &&
        p.at[1] === v &&
        p.out[0] === dx - u &&
        p.out[1] === dz - v,
    );
    if (!port) throw Error("Missing terminal arm");
    expect(port.y + 0.045).toBe(top);
    const cell = cellAt(x);
    const { geometry } = buildFrontierBlock(field, cell);
    if (!geometry) throw Error("Missing signed street");
    expect(supportsFrontierArms(field, cell, geometry)).toBe(true);
    if (measureMouth && x === 10) {
      const streams = await readSiteSurfaces(
        geometry,
        { size: frontierSide, cellSize: pitch, placed: [] },
        signal,
      );
      const source = streams?.contacts.find((o) => o.owner === null);
      if (!source) throw Error("Missing indexed ownerless contacts");
      const contact = { ...source, owner: null };
      const mouth = observeFrontierRoadMouth(field, cell, port.id, geometry, contact);
      if (!mouth) throw Error("The admitted signed road lacks a literal two-stream mouth");
      expect(mouth).toMatchObject({ id: port.id, cell, station: port.at, out: port.out });
      const [left, , right] = mouth.retainedRim;
      const exactWidthMm = 1000 * Math.hypot(right[0] - left[0], right[2] - left[2]);
      expect(exactWidthMm).toBeCloseTo(2964, 1);
      expect(exactWidthMm).not.toBe(2964);
      // An actual nonlattice old shoulder can still contain a narrower declared
      // sleeve, without rewriting any retained coordinate or emitting new ground.
      const middle = mouth.retainedRim[1],
        travel = port.out[0] === 0 ? 2 : 0;
      const edge = (offset: number): Vec3 =>
        travel === 0
          ? [middle[0], middle[1], middle[2] + offset]
          : [middle[0] + offset, middle[1], middle[2]];
      const candidate: LiteralRim = [edge(-1.25), middle, edge(1.25)];
      const old = { geometry: mouth.retainedRim, collision: mouth.retainedRim };
      const newProfile = { geometry: candidate, collision: candidate };
      expect(verifyLiteralRoadSeam(old, newProfile, travel, 2.5)).toEqual({
        kind: "Verified",
        widthMetres: 2.5,
      });

      const faces = [];
      for (let i = 0; i < source.indices.length; i += 3) {
        const face = [...source.indices.subarray(i, i + 3)];
        if (
          face.some((v) => [0, 1, 2].every((axis) => source.positions[v * 3 + axis] === left[axis]))
        )
          continue;
        faces.push(...face);
      }
      expect(faces.length).toBeLessThan(contact.indices.length);
      expect(
        observeFrontierRoadMouth(field, cell, port.id, geometry, {
          ...contact,
          indices: Uint32Array.from(faces),
        }),
      ).toBeUndefined();
      // Conversely keep the original physical layer and move a literal displayed
      // corner. A valid collider alone cannot attest visible approach geometry.
      let changed = 0;
      const displaced = {
        ...geometry,
        batches: geometry.batches.map((batch) => {
          const positions = batch.positions.slice();
          for (let i = 0; i < positions.length; i += 3) {
            if (
              positions[i] === left[0] &&
              positions[i + 1] === left[1] &&
              positions[i + 2] === left[2]
            ) {
              positions[i + 1] = left[1] + 0.125;
              changed++;
            }
          }
          return { ...batch, positions };
        }),
      };
      expect(changed).toBeGreaterThan(0);
      expect(observeFrontierRoadMouth(field, cell, port.id, displaced, contact)).toBeUndefined();
      expect(
        observeFrontierRoadMouth(field, cell, port.id + "-foreign", geometry, contact),
      ).toBeUndefined();
    }
  }
  // The first exterior half-quad spans z=-1..-0.5. Both shoes lie
  // completely within it, 1.5 m from either rim at their centres.
  const cell = cellAt(8.5);
  expect(cellAt(11.5)).toEqual(cell);
  const { geometry } = buildFrontierBlock(field, cell);
  if (!geometry) throw Error("Missing signed land");
  const surfaces = await readSiteSurfaces(
    geometry,
    { size: frontierSide, cellSize: pitch, placed: [] },
    signal,
  );
  const collision = surfaces?.contacts.find((p) => p.owner === null);
  if (!collision) throw Error("Missing signed land contacts");
  const [x, z] = grid(10, -0.75);
  const [ox, oz] = frontierOrigin(plan, cell);
  const shift: Cell = [ox - (x - 10) * pitch, oz - (z - 10) * pitch];
  return {
    id: parseDurableId(["frontier", ...cell].join(":"), ""),
    frame,
    kind: "soil",
    geometry: translated(visible(geometry), shift),
    collision: translated(collision, shift),
  };
}

/** @param turn - Road basis in the signed local frame. @param soil - Authored
 * terrain owner. @returns One fixed topology and two exact bearing claims.
 * This compares the local physical proposals, not authorization to build
 * a perpendicular junction, replace existing roads or publish a district. */
function crossing(turn: Turn, soil: Land) {
  const { axes: mm } = turn;
  const widthMm = 2500,
    thicknessMm = 500;
  const from = mm(-24000, 7000, 0),
    to = mm(24000, 7000, 0);
  const deck = {
    ...buildPlanarRoadDeck({ frame, fromMm: from, toMm: to, widthMm, thicknessMm }),
    id: upper,
  };
  const pier = (name: string, x: number): RoadBearingRequest => ({
    frame,
    id: id(name),
    deckId: upper,
    foundationId: soil.id,
    kind: "column",
    fromMm: mm(x - 500, 6500, 0),
    toMm: mm(x + 500, 6500, 0),
    groundMm: 2000,
    widthMm: 1000,
  });
  const west = pier("lee", -9000),
    east = pier("wind", 9000);
  const station = (name: string, atMm: Vec3) => ({ id: id(name), candidates: [{ atMm, cost: 0 }] });
  const lanes = [
    { id: lower, from: id("south"), to: id("north"), mode: "level", traffic: "both" },
    { id: upper, from: id("west"), to: id("east"), mode: "level", traffic: "both" },
  ] as const;
  const profile: DistrictRoadRequest = {
    frame,
    stations: [
      station("west", from),
      station("east", to),
      station("south", mm(0, 125, 9000)),
      station("north", mm(0, 125, -9000)),
    ],
    junctions: [],
    required: lanes.map(({ from, to }) => ({ from, to })),
    corridors: [
      { lane: lanes[0], cost: 0, required: true },
      { lane: lanes[1], cost: 0, required: true, grounding: { minCount: 2, maxGapMm: 17000 } },
    ],
    widthMm,
    headroomMm: 3500,
    gradePermille: 60,
    thicknessMm,
    placementLimit: 48,
    topologyLimit: 4,
  };
  const candidate = (request: RoadBearingRequest, source: Land) => {
    const sample = extractBearingSource(request, source);
    if (sample.kind !== "Patch") throw Error(JSON.stringify(sample));
    return { request, foundation: sample.foundation, cost: 0, pinned: true };
  };
  const contact = (request: RoadBearingRequest, source: Land) => {
    const { foundation } = candidate(request, source);
    return verifyRoadBearing(request, buildRoadBearing(request), {
      deck,
      foundation,
      clearances: [],
    });
  };
  const propose = (source: Land) =>
    proposeDistrictRoads(profile, {
      admits: (network) =>
        network.stops.every((p) =>
          profile.stations.some(
            (s) =>
              s.id === p.id && s.candidates.some((c) => c.atMm.every((n, i) => n === p.atMm[i])),
          ),
        ),
      candidates: (lane) =>
        lane.id === upper ? [candidate(west, source), candidate(east, source)] : [],
    });
  return { west, east, contact, propose };
}

/** @param turn - Direction of positive X on the unrotated survey.
 * @param source - Full registered land, with visible and physical data.
 * @param shoe - Fixed western footprint, strictly inside a larger half-quad.
 * @param tilt - Signed end-height change in metres.
 * Check the broad phase independently of the bearing result. Neither
 * triangle has a single vertex inside the shoe. A sampled patch or a
 * clipped, flattened quad must not replace those original triangles. */
function checkPlane(turn: Turn, source: Land, shoe: RoadBearingRequest, tilt: number) {
  const patch = extractBearingSource(shoe, source);
  if (patch.kind !== "Patch") throw Error(JSON.stringify(patch));
  const corners = [-1, 1].flatMap((s) =>
    [-1.5, 1.5].map((z) => turn.axes(-9 + 3 * s, 2 + s * tilt, z).join(",")),
  );
  for (const stream of ["geometry", "collision"] as const) {
    const mesh = patch.foundation[stream];
    expect(mesh.indices).toHaveLength(6);
    const seen = new Set<string>();
    for (const index of mesh.indices)
      seen.add(mesh.positions.slice(3 * index, 3 * index + 3).join(","));
    expect(seen).toEqual(new Set(corners));
  }
}

it.each([0, 1, 2, 3])(
  "keeps signed terminal arms without inventing a level bearing at yaw %i",
  async (yaw) => {
    const turn = orientation(yaw);
    const flat = await generate(turn, 0);
    const { west, east, contact, propose } = crossing(turn, flat);
    checkPlane(turn, flat, west, 0);
    const candidate = propose(flat);
    if (candidate.kind !== "Proposed") throw Error(JSON.stringify(candidate));
    expect(candidate.supports).toHaveLength(1);
    expect(candidate.supports[0]?.proof.bearings.map((b) => b.evidence.foundation)).toEqual([
      flat.id,
      flat.id,
    ]);
    for (const tilt of [0.125, -0.125]) {
      const slope = await generate(turn, tilt);
      expect(slope.id).toBe(flat.id);
      checkPlane(turn, slope, west, tilt);
      // The midpoint still reads exactly 2 m. Over each 0.5 m half-shoe
      // this 1:24 slope loses 20.83 mm at one rim and intrudes at the other.
      // Mixing the two real receipts only here isolates each stream's failure.
      expect(contact(east, slope).kind).toBe("Verified");
      expect(contact(west, slope)).toMatchObject({
        kind: "Rejected",
        reason: "Intrusion",
        stream: "geometry",
      });
      expect(contact(west, { ...flat, geometry: slope.geometry })).toMatchObject({
        kind: "Rejected",
        reason: "Intrusion",
        stream: "geometry",
      });
      expect(contact(west, { ...flat, collision: slope.collision })).toMatchObject({
        kind: "Rejected",
        reason: "Intrusion",
        stream: "collision",
      });
      expect(propose(slope)).toMatchObject({
        kind: "Unknown",
        reason: "SearchExhausted",
        topologies: 1,
      });
    }
  },
);

it.each([0, 1, 2, 3])(
  "reads the actual signed retained rim without rounding its width, yaw %s",
  async (yaw) => {
    await generate(orientation(yaw), 0, true);
  },
);
