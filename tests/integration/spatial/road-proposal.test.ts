import { parseDurableId } from "@scenurgy/contracts";
import { verifyDirectedRoadNetwork } from "@scenurgy/generation/routes/road-network";
import type { Point } from "@scenurgy/generation/routes/mesh";
import { proposeDistrictRoads } from "@scenurgy/settlement-pack/transport/district-proposal";
import { proposeRoadNetwork } from "@scenurgy/settlement-pack/transport/proposal";
import type { RoadProposalRequest } from "@scenurgy/settlement-pack/transport/proposal";
import { expect, it } from "vitest";

const id = (slug: string) => parseDurableId("test:" + slug, "");

function makeSurvey(prefix: string, transposed: boolean, shift: number) {
  const name = (slot: string) => id(prefix + "-" + slot);
  const point = (x: number, y: number, z: number): Point =>
    transposed ? [z - shift, y, x + shift] : [x + shift, y, z - shift];
  const fixed = (slot: string, x: number, y: number, z: number) => ({
    id: name(slot),
    candidates: [{ atMm: point(x, y, z), cost: 0 }],
  });
  const free = (slot: string, x: number, z: number) => ({
    id: name(slot),
    candidates: [
      { atMm: point(x, 2750, z), cost: 0 },
      { atMm: point(x, 4500, z), cost: 1 },
    ],
  });
  const request: RoadProposalRequest = {
    frame: name("survey"),
    stations: [
      fixed("old-landing", 2500, 0, 47000),
      free("northern-street", 2500, -16000),
      free("corner-street", -9000, -5000),
      fixed("service-west", -10000, 0, 4000),
      fixed("service-east", 12000, 0, 4000),
    ],
    junctions: [
      {
        ...free("landing-square", 2500, -5000),
        sideMm: 6000,
        ports: [
          { id: name("ascend"), edge: transposed ? "east" : "south", traffic: "in" },
          { id: name("north"), edge: transposed ? "west" : "north", traffic: "out" },
          { id: name("side"), edge: transposed ? "north" : "west", traffic: "out" },
        ],
        movements: [
          { from: name("ascend"), to: name("north") },
          { from: name("ascend"), to: name("side") },
        ],
      },
    ],
    lanes: [
      {
        id: name("climb"),
        from: name("old-landing"),
        to: name("ascend"),
        mode: "ramp",
        traffic: "forward",
      },
      {
        id: name("street-n"),
        from: name("north"),
        to: name("northern-street"),
        mode: "level",
        traffic: "forward",
      },
      {
        id: name("street-w"),
        from: name("side"),
        to: name("corner-street"),
        mode: "level",
        traffic: "forward",
      },
      {
        id: name("service"),
        from: name("service-west"),
        to: name("service-east"),
        mode: "level",
        traffic: "both",
      },
    ],
    required: [
      { from: name("old-landing"), to: name("northern-street") },
      { from: name("old-landing"), to: name("corner-street") },
      { from: name("service-west"), to: name("service-east") },
    ],
    widthMm: 2000,
    headroomMm: 3000,
    gradePermille: 100,
    thicknessMm: 500,
    limit: 128,
  };
  return { name, request, point };
}

it.each([
  { prefix: "school", transposed: false, shift: 1125 },
  { prefix: "maker", transposed: true, shift: -2875 },
  { prefix: "park", transposed: false, shift: 6500 },
])(
  "selects the higher permitted platform with an independently measured underpass: $prefix",
  ({ prefix, transposed, shift }) => {
    const { name, request } = makeSurvey(prefix, transposed, shift);
    const observed: number[] = [];
    const result = proposeRoadNetwork(request, ({ junctions }) => {
      observed.push(junctions?.[0]?.demand.centreMm[1] ?? -1);
      return true;
    });
    expect(observed).toEqual([2750, 4500]);
    if (result.kind !== "Proposed") throw Error(JSON.stringify(result));
    expect(result.value.network.junctions?.[0]?.demand.centreMm[1]).toBe(4500);
    const expected = {
      kind: "Verified",
      paths: [
        [name("climb"), name("landing-square"), name("street-n")],
        [name("climb"), name("landing-square"), name("street-w")],
        [name("service")],
      ],
    };
    expect(verifyDirectedRoadNetwork(result.value.network)).toEqual(expected);
    expect(result.value.evidence).toEqual(expected);
    const permuted = proposeRoadNetwork(
      {
        ...request,
        stations: request.stations
          .map((s) => ({ ...s, candidates: [...s.candidates].reverse() }))
          .reverse(),
        lanes: [...request.lanes].reverse(),
      },
      () => true,
    );
    expect(permuted.kind === "Proposed" && permuted.value.evidence).toEqual(expected);
  },
);

it("never removes a pin or widens an exclusion to manufacture an acceptable proposal", () => {
  const { request, name } = makeSurvey("turnstile", true, 2875);
  const outcome = proposeRoadNetwork(
    {
      ...request,
      junctions: request.junctions.map((junction) => ({
        ...junction,
        candidates: junction.candidates.slice(0, 1),
      })),
    },
    () => true,
  );
  expect(outcome).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
  expect(
    proposeRoadNetwork(
      request,
      (network) => !network.stops.some((s) => s.id === name("ascend") && s.atMm[1] > 4000),
    ),
  ).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
  expect(proposeRoadNetwork({ ...request, limit: 1 }, () => true)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
    attempts: 0,
    backtracks: 0,
  });
});

it("chooses a full directed fork and underpass, not an attractive one-way network missing an arm", () => {
  const { name, request } = makeSurvey("freight-exchange", true, 7625);
  const turn = request.lanes.find((lane) => lane.id === name("street-n"));
  if (!turn) throw Error("Missing arm");
  const proof = proposeDistrictRoads(
    {
      ...request,
      topologyLimit: 8,
      placementLimit: 256,
      corridors: [
        ...request.lanes.map((lane) => ({ lane, required: lane.id === name("service"), cost: 1 })),
        {
          lane: { ...turn, id: name("contrary-only"), from: turn.to, to: turn.from },
          required: false,
          cost: 0,
        },
      ],
    },
    { admits: () => true, candidates: () => [] },
  );
  if (proof.kind !== "Proposed") throw Error(JSON.stringify(proof));
  expect(proof.topologies).toBe(1);
  expect(proof.value.network.links).toHaveLength(4);
  expect(proof.value.network.stops.find(({ id }) => id === name("old-landing"))?.atMm[1]).toBe(0);
  expect(verifyDirectedRoadNetwork(proof.value.network)).toEqual({
    kind: "Verified",
    paths: [
      [name("climb"), name("landing-square"), name("street-n")],
      [name("climb"), name("landing-square"), name("street-w")],
      [name("service")],
    ],
  });
});
