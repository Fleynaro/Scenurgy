import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import type { RoadProposalRequest } from "@scenurgy/settlement-pack/transport/proposal";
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
