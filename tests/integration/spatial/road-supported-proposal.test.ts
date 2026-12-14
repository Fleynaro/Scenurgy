import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import type { RoadProposalRequest } from "@scenurgy/settlement-pack/transport/proposal";
import { proposeDistrictRoads } from "@scenurgy/settlement-pack/transport/district-proposal";
import type { DistrictRoadRequest } from "@scenurgy/settlement-pack/transport/district-proposal";
import { proposeGroundedDistrictRoads } from "@scenurgy/settlement-pack/transport/grounded-district";
import { proposeSupportedRoadNetwork } from "@scenurgy/settlement-pack/transport/supported-proposal";
import { expect, it } from "vitest";

function networkFixture(yaw: number, off: number, name: string) {
  const id = (part: string) => parseDurableId("test:" + name + "-" + part, "");
  const upper = id("ridge-arterial"),
    lower = id("neighbourhood");
  const at = (x: number, y: number, z: number): Vec3 =>
    yaw === 0
      ? [x + off, y, z - off]
      : yaw === 1
        ? [-z + off, y, x - off]
        : yaw === 2
          ? [-x + off, y, -z - off]
          : [z + off, y, -x - off];
  const make = (end: string, x: number, z: number, high: boolean) => ({
    id: id(end),
    candidates: (high ? [5500, 7000] : [0]).map((h, cost) => ({ atMm: at(x, h, z), cost })),
  });
  const left = make("ridge-west", -12000, 0, true),
    right = make("ridge-east", 12000, 0, true),
    south = make("floor-south", 0, 9000, false),
    north = make("floor-north", 0, -9000, false);
  const request: RoadProposalRequest = {
    frame: id("frame"),
    stations: [right, north, left, south],
    lanes: [
      { id: lower, from: south.id, to: north.id, mode: "level", traffic: "both" },
      { id: upper, from: left.id, to: right.id, mode: "level", traffic: "both" },
    ],
    junctions: [],
    required: [
      { from: left.id, to: right.id },
      { from: south.id, to: north.id },
    ],
    widthMm: 2500,
    headroomMm: 3500,
    gradePermille: 60,
    thicknessMm: 500,
    limit: 48,
  };
  const candidates = (network: RoadNetworkDemand, pinned = false): readonly BearingCandidate[] => {
    const support = (name: string, x: number, upperY: number, cost: number, badSoil: boolean) => {
      const ground = (y: number) => ({
        positions: Float32Array.from(
          [
            at(x - 750, y, -750),
            at(x - 750, y, 750),
            at(x + 750, y, 750),
            at(x + 750, y, -750),
          ].flat(),
          (v) => v / 1000,
        ),
        indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
      });
      const foundation = id(name + "-registered-soil");
      return {
        cost,
        pinned: pinned && x === 0,
        request: {
          frame: request.frame,
          id: id(name),
          deckId: upper,
          foundationId: foundation,
          kind: "column" as const,
          fromMm: at(x - 500, upperY - 500, 0),
          toMm: at(x + 500, upperY - 500, 0),
          widthMm: 1000,
          groundMm: 0,
        },
        foundation: {
          id: foundation,
          frame: request.frame,
          kind: "soil" as const,
          geometry: ground(0),
          collision: ground(badSoil ? 125 : 0),
        },
      };
    };
    const y = network.stops.find((p) => p.id === left.id)?.atMm[1];
    if (y === undefined) throw Error("Unresolved test source");
    return [
      support("lower-lane-collision", 0, y, 0, false),
      support("ridge-ledge", -6000, y, 2, y < 7000),
      support("orchard-ledge", 6000, y, 2, false),
    ];
  };
  return { request, candidates, upper, id, left };
}

it.each([
  { yaw: 0, off: 1250, name: "dry-estuary" },
  { yaw: 1, off: -1125, name: "fourth-block" },
  { yaw: 2, off: 2750, name: "new-port" },
  { yaw: 3, off: -6000, name: "city-green" },
])(
  "jointly chooses measured raised supports without blocking the lower corridor: $name",
  ({ yaw, off, name }) => {
    const { request, candidates, upper, id, left } = networkFixture(yaw, off, name);
    const wanted = [{ lane: upper, minCount: 2, maxGapMm: 11000 }];
    const result = proposeSupportedRoadNetwork(request, wanted, {
      admits: () => true,
      candidates: (_lane, network) => candidates(network),
    });
    if (result.kind !== "Proposed") throw Error(JSON.stringify(result));
    expect(result.value.network.stops.find((point) => point.id === left.id)?.atMm[1]).toBe(7000);
    expect(
      result.supports.flatMap(({ proof }) => proof.bearings.map((x) => x.evidence.bearing)),
    ).toEqual([id("ridge-ledge"), id("orchard-ledge")]);
    expect(
      proposeSupportedRoadNetwork(request, wanted, {
        admits: () => true,
        candidates: (_lane, network) => [...candidates(network)].reverse(),
      }),
    ).toEqual(result);
  },
);

it("never loosens a pinned pier or accepts a floating fallback when a path is topologically valid", () => {
  const { request, candidates, upper } = networkFixture(1, 3500, "locked-spine");
  const wanted = [{ lane: upper, minCount: 2, maxGapMm: 11000 }];
  const result = proposeSupportedRoadNetwork(request, wanted, {
    admits: () => true,
    candidates: (_lane, network) => candidates(network, true),
  });
  expect(result).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
  expect(
    proposeSupportedRoadNetwork(request, wanted, {
      admits: () => true,
      candidates: () => [],
    }),
  ).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
});

it.each([
  { yaw: 1, off: 9750, name: "moraine-corridor" },
  { yaw: 3, off: -14875, name: "trench-market" },
])(
  "retries a different surveyed corridor when the cheaper grade separation has no real supports: $name",
  ({ yaw, off, name }) => {
    const { request, candidates, upper, id, left } = networkFixture(yaw, off, name);
    const high = request.lanes.find(({ id }) => id === upper);
    const floor = request.lanes.find(({ id }) => id !== upper);
    if (!high || !floor) throw Error("Missing district connector opportunities");
    const cheap = id("weathered-viaduct");
    const columns = { minCount: 2, maxGapMm: 11000 };
    const district: DistrictRoadRequest = {
      ...request, // local lane construction boilerplate shared; corridor selection is new
      placementLimit: 48,
      topologyLimit: 4,
      corridors: [
        { lane: high, cost: 4, required: false, grounding: columns },
        { lane: floor, cost: 0, required: true },
        { lane: { ...high, id: cheap }, cost: 0, required: false, grounding: columns },
      ],
    };
    const visits: string[] = [];
    const survey = {
      admits: () => true,
      candidates(lane: RoadNetworkDemand["links"][number], network: RoadNetworkDemand) {
        visits.push(lane.id);
        return lane.id === cheap
          ? candidates(network).map((part) => ({
              ...part,
              request: { ...part.request, deckId: cheap },
              pinned: part.cost === 0,
            }))
          : candidates(network);
      },
    };
    const result = proposeDistrictRoads(district, survey);
    if (result.kind !== "Proposed") throw Error(JSON.stringify(result));
    expect(result.topologies).toBe(2);
    expect(result.value.network.links.map(({ id }) => id)).toEqual([floor.id, upper].sort());
    expect(result.value.network.stops.find(({ id }) => id === left.id)?.atMm[1]).toBe(7000);
    expect(result.supports.map(({ lane, proof }) => [lane, proof.bearings.length])).toEqual([
      [upper, 2],
    ]);
    expect(visits[0]).toBe(cheap);
    expect(
      proposeDistrictRoads({ ...district, corridors: [...district.corridors].reverse() }, survey),
    ).toEqual(result);
    expect(proposeDistrictRoads({ ...district, topologyLimit: 1 }, survey)).toMatchObject({
      kind: "Unknown",
      reason: "BudgetExceeded",
      topologies: 1,
    });
    // A fixed surveyed bridge stays in the demand even if a second lawful corridor exists.
    expect(
      proposeDistrictRoads(
        {
          ...district,
          corridors: district.corridors.map((c) =>
            c.lane.id === cheap ? { ...c, required: true } : c,
          ),
        },
        survey,
      ),
    ).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
  },
);

it("does not materialize a falsely reversible one-way chain or reuse cancelled proof", () => {
  const { request } = networkFixture(0, -4000, "quay");
  const corridors = request.lanes.map((lane) => ({
    lane: { ...lane, traffic: "forward" as const },
    required: false,
    cost: 1,
  }));
  const pairing = request.required[0];
  if (!pairing) throw Error("Missing one-way requirement");
  const { from, to } = pairing;
  const district: DistrictRoadRequest = {
    ...request,
    corridors,
    required: [{ from: to, to: from }],
    placementLimit: 20,
    topologyLimit: 4,
  };
  let measured = 0;
  const survey = {
    admits: () => {
      measured++;
      return true;
    },
    candidates: () => [],
  };
  expect(proposeDistrictRoads(district, survey)).toEqual({
    kind: "Rejected",
    reason: "Topology",
    topologies: 0,
  });
  expect(measured).toBe(0);
  expect(() => proposeDistrictRoads(district, survey, AbortSignal.abort())).toThrow();
  expect(measured).toBe(0);
});

it("keeps two real load paths in one signed network: bedded lower route and independently seated elevated deck", () => {
  const { request, candidates, upper, id } = networkFixture(3, -6500, "seated-switch");
  const district = {
    ...request,
    topologyLimit: 4,
    placementLimit: 96,
    corridors: request.lanes.map((lane) => ({
      lane,
      required: true,
      cost: 0,
      ...(lane.id === upper && { grounding: { minCount: 2, maxGapMm: 11000 } }),
    })),
  };
  const soil = id("lower-land");
  const survey = {
    admits: () => true,
    candidates: (lane: RoadNetworkDemand["links"][number], network: RoadNetworkDemand) =>
      lane.id === upper ? candidates(network) : [],
    beds(lane: RoadNetworkDemand["links"][number], network: RoadNetworkDemand) {
      const a = network.stops.find(({ id }) => id === lane.from)?.atMm;
      const b = network.stops.find(({ id }) => id === lane.to)?.atMm;
      if (!a || !b || lane.id === upper)
        throw Error("Only the lower road has a continuous direct bed");
      const hw = network.widthMm / 2,
        x = -Math.sign(b[2] - a[2]) * hw,
        z = Math.sign(b[0] - a[0]) * hw;
      const at = (p: Vec3, direction: number): Vec3 => [
        p[0] + direction * x,
        p[1] - request.thicknessMm,
        p[2] + direction * z,
      ];
      const positions = Float32Array.from(
        [at(a, -1), at(a, 1), at(b, 1), at(b, -1)].flat(),
        (n) => n / 1000,
      );
      return [
        {
          id: soil,
          kind: "soil" as const,
          frame: network.frame,
          geometry: { positions, indices: Uint16Array.of(0, 1, 2, 0, 2, 3) },
          collision: { positions: positions.slice(), indices: Uint16Array.of(0, 1, 3, 1, 2, 3) },
        },
      ];
    },
  };
  const proof = proposeGroundedDistrictRoads(district, survey);
  if (proof.kind !== "Proposed") throw Error(JSON.stringify(proof));
  expect(proof.beds).toMatchObject([{ road: id("neighbourhood"), bed: soil }]);
  expect(proof.supports.map(({ lane, proof }) => [lane, proof.bearings.length])).toEqual([
    [upper, 2],
  ]);
  expect(proposeGroundedDistrictRoads(district, { ...survey, candidates: () => [] })).toMatchObject(
    { kind: "Unknown", reason: "SearchExhausted" },
  );
});
