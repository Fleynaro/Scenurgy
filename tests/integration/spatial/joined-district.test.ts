import { expect, it } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import type { RetainedRoadTerminal } from "@scenurgy/settlement-pack/transport/terminal-joins";
import { proposeGroundedDistrictRoads } from "@scenurgy/settlement-pack/transport/grounded-district";
import {
  proposeJoinedRoadDistrict,
  type JoinedDistrictRequest,
  type JoinedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/joined-district";

const id = (name: string) => parseDurableId("whole-road:" + name, "");

function route() {
  const frame = id("survey"),
    lane = id("new-link"),
    roadY = 1250,
    z = -3625,
    widthMm = 2500,
    thicknessMm = 375;
  function at(x: number, y = roadY, dz = 0): Vec3 {
    return [x, y, z + dz];
  }
  const from = { id: id("west"), atMm: at(-7500) };
  const to = { id: id("east"), atMm: at(8250) };
  const anchorA = { id: id("entry"), atMm: at(-15500) },
    anchorB = { id: id("exit"), atMm: at(17500) };
  const stock = (fromMm: Vec3, toMm: Vec3, widthMm: number) =>
    buildPlanarRoadDeck({ frame, fromMm, toMm, widthMm, thicknessMm });
  const snapshot = "saved occupied sector";
  const left: RetainedRoadTerminal = {
    id: id("unspecified-west"),
    owner: id("old-west"),
    source: "a".repeat(64),
    snapshot,
    stop: from,
    anchor: anchorA,
    edge: id("old-left-edge"),
    mode: "level",
    access: "enter",
    mesh: stock(anchorA.atMm, from.atMm, 3000),
  };
  const right: RetainedRoadTerminal = {
    id: id("unspecified-east"),
    owner: id("old-east"),
    source: "b".repeat(64),
    snapshot,
    stop: to,
    anchor: anchorB,
    edge: id("old-right-edge"),
    mode: "level",
    access: "exit",
    mesh: stock(to.atMm, anchorB.atMm, 3500),
  };
  const points = [
    at(-8000, roadY - thicknessMm, -1500),
    at(-8000, roadY - thicknessMm, 1500),
    at(9000, roadY - thicknessMm, 1500),
    at(9000, roadY - thicknessMm, -1500),
  ];
  const positions = Float32Array.from(points.flat(), (v) => v / 1000);
  const soil = {
    id: id("actual-flat-cut"),
    frame,
    kind: "soil" as const,
    geometry: { positions, indices: Uint16Array.of(0, 1, 2, 0, 2, 3) },
    collision: { positions: positions.slice(), indices: Uint16Array.of(0, 1, 3, 1, 2, 3) },
  };
  const preferred = at(-7750);
  const station = {
    id: from.id,
    candidates: [
      { atMm: preferred, cost: 0 },
      { atMm: from.atMm, cost: 1 },
    ],
  };
  const request: JoinedDistrictRequest = {
    frame,
    stations: [station, { id: to.id, candidates: [{ atMm: to.atMm, cost: 0 }] }],
    junctions: [],
    required: [{ from: from.id, to: to.id }],
    widthMm,
    thicknessMm,
    topologyLimit: 2,
    placementLimit: 20,
    gradePermille: 40,
    headroomMm: 2200,
    corridors: [
      {
        lane: { id: lane, from: from.id, to: to.id, mode: "level", traffic: "forward" },
        cost: 0,
        required: true,
      },
    ],
    trips: [{ from: left.id, to: right.id }],
  };
  const survey: JoinedDistrictSurvey = {
    snapshot,
    admits: () => true,
    candidates: () => [],
    beds: () => [soil],
    terminals: () => [left, right],
  };
  return { request, survey, preferred, from, lane, left, right, soil };
}

it("uses a more expensive exact join even though both detached choices have a valid direct bed", () => {
  const { request, survey, preferred, from, lane, left, right, soil } = route();
  const standalone = proposeGroundedDistrictRoads(request, survey);
  if (standalone.kind !== "Proposed")
    throw Error("The first candidate should have its own direct bed");
  expect(standalone.value.network.stops.find((s) => s.id === from.id)?.atMm).toEqual(preferred);
  const joined = proposeJoinedRoadDistrict(request, survey);
  if (joined.kind !== "Proposed") throw Error(JSON.stringify(joined));
  expect(joined.value.network.stops.find((s) => s.id === from.id)?.atMm).toEqual(from.atMm);
  expect(joined.beds).toMatchObject([{ road: lane, bed: soil.id }]);
  expect(joined.terminalEvidence.trips).toMatchObject([
    { from: left.id, to: right.id, links: [left.edge, lane, right.edge] },
  ]);
});

it("does not move an explicit wrong pin or read terminal geometry after host scope refusal", () => {
  const { request, survey, from } = route();
  const fixed = {
    ...request,
    stations: request.stations.map((s) =>
      s.id === from.id ? { ...s, candidates: s.candidates.slice(0, 1) } : s,
    ),
  };
  expect(proposeJoinedRoadDistrict(fixed, survey)).toMatchObject({
    kind: "Unknown",
    reason: "SearchExhausted",
  });
  expect(
    proposeJoinedRoadDistrict(request, {
      ...survey,
      admits: () => false,
      terminals() {
        throw Error("Denied stock must not be read");
      },
    }),
  ).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
});
