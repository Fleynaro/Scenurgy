import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import { proposeGroundedDistrictRoads } from "@scenurgy/settlement-pack/transport/grounded-district";
import type { GroundedDistrictRequest } from "@scenurgy/settlement-pack/transport/grounded-district";

const id = (name: string) => parseDurableId("grounded:" + name, "");
function survey() {
  const frame = id("measured-district"),
    old = id("old-port"),
    next = id("town-port");
  const bad = id("lower-price"),
    good = id("backed-alternative");
  const x0 = -12500,
    x1 = 2500,
    z0 = 5500,
    y = -500;
  const bedId = id("registered-bedding");
  const makeLayer = (drop: number, second: boolean) => ({
    positions: Float32Array.from(
      [x0, y, z0 - 1250, x0, y, z0 + 1250, x1, y + drop, z0 + 1250, x1, y, z0 - 1250],
      (m) => m / 1000,
    ),
    indices: Uint16Array.from(second ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]),
  });
  const ground = (drop = 0) => ({
    id: bedId,
    frame,
    kind: "soil" as const,
    geometry: makeLayer(0, false),
    collision: makeLayer(drop, true),
  });
  function station(id: typeof old, x: number) {
    const atMm: Vec3 = [x, 0, z0];
    return { id, candidates: [{ atMm, cost: 0 }] };
  }
  const request: GroundedDistrictRequest = {
    frame,
    junctions: [],
    stations: [station(old, x0), station(next, x1)],
    required: [{ from: old, to: next }],
    widthMm: 2500,
    headroomMm: 3500,
    gradePermille: 75,
    thicknessMm: 500,
    topologyLimit: 8,
    placementLimit: 20,
    corridors: [bad, good].map((name, cost) => ({
      lane: { id: name, from: old, to: next, mode: "level", traffic: "forward" },
      cost,
      required: false,
    })),
  };
  return { request, ground, bad, good, bedId };
}

it("won't pick a cheaper lane with a native-only shoulder gap", () => {
  const { request, ground, bad, good, bedId } = survey();
  const tried: string[] = [];
  const result = proposeGroundedDistrictRoads(request, {
    admits: () => true,
    candidates: () => [],
    beds(lane: RoadNetworkDemand["links"][number]) {
      tried.push(lane.id);
      return [ground(lane.id === bad ? -125 : 0)];
    },
  });
  expect(tried).toEqual([bad, good]);
  expect(result).toMatchObject({
    kind: "Proposed",
    topologies: 2,
    beds: [{ road: good, bed: bedId }],
    supports: [],
  });
  if (result.kind !== "Proposed") throw Error("Missing physically seated district");
  expect(result.value.network.links.map((l) => l.id)).toEqual([good]);
});

it("lets an unpinned lane use its validated source but never invents a substitute for an exact bed pin", () => {
  const { request, ground, bad, good, bedId } = survey();
  const measured = {
    admits: () => true,
    candidates: () => [],
    beds: (lane: RoadNetworkDemand["links"][number]) => (lane.id === good ? [ground()] : []),
  };
  expect(
    proposeGroundedDistrictRoads({ ...request, bedPins: [{ lane: good, bed: bedId }] }, measured),
  ).toMatchObject({ kind: "Proposed", topologies: 1, beds: [{ road: good, bed: bedId }] });
  expect(
    proposeGroundedDistrictRoads({ ...request, bedPins: [{ lane: bad, bed: bedId }] }, measured),
  ).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
  expect(proposeGroundedDistrictRoads(request, { ...measured, beds: () => [] })).toMatchObject({
    kind: "Unknown",
    reason: "SearchExhausted",
  });
});

it("does not truncate a long list of registered sources into a false positive", () => {
  const { request, ground } = survey();
  expect(
    proposeGroundedDistrictRoads(request, {
      admits: () => true,
      candidates: () => [],
      beds: () =>
        Array.from({ length: 9 }, (_, i) => ({ ...ground(), id: id("excess-" + String(i)) })),
    }),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
});

it.each([false, true])(
  "cannot ground a turning plaza using only the two backed streets (%s)",
  (turned) => {
    const frame = id("junction-bedding");
    const upper = 3250;
    const at = (x: number, y: number, z: number): Vec3 =>
      turned ? [z + 2375, y - 750, -x - 1125] : [x - 13250, y, z + 7750];
    const start = id("orchard-entry"),
      end = id("storehouse-exit"),
      west = id("entry-rim"),
      north = id("exit-rim"),
      hub = id("turning-square"),
      bed = id("graded-square");
    const through = [{ from: start, to: end }];
    const request: GroundedDistrictRequest = {
      frame,
      stations: [
        { id: start, candidates: [{ atMm: at(-14500, upper, 0), cost: 0 }] },
        { id: end, candidates: [{ atMm: at(0, upper, -16500), cost: 0 }] },
      ],
      junctions: [
        {
          id: hub,
          candidates: [{ atMm: at(0, upper, 0), cost: 0 }],
          sideMm: 7000,
          ports: [
            { id: west, edge: turned ? "south" : "west", traffic: "in" },
            { id: north, edge: turned ? "west" : "north", traffic: "out" },
          ],
          movements: [{ from: west, to: north }],
        },
      ],
      required: through,
      widthMm: 2500,
      headroomMm: 2700,
      thicknessMm: 500,
      gradePermille: 85,
      topologyLimit: 3,
      placementLimit: 12,
      corridors: [
        {
          lane: { id: id("street-a"), from: start, to: west, mode: "level", traffic: "forward" },
          required: true,
          cost: 0,
        },
        {
          lane: { id: id("street-b"), from: north, to: end, mode: "level", traffic: "forward" },
          required: true,
          cost: 0,
        },
      ],
    };
    const slab = (
      name: typeof bed,
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      hole = false,
    ) => {
      const y = upper - request.thicknessMm;
      const positions = Float32Array.from(
        [at(x0, y, z0), at(x0, y, z1), at(x1, y, z1), at(x1, y, z0)].flat(),
        (v) => v / 1000,
      );
      return {
        id: name,
        kind: "soil" as const,
        frame,
        geometry: { positions, indices: Uint16Array.of(0, 1, 2, 0, 2, 3) },
        collision: {
          positions: positions.slice(),
          indices: hole ? Uint16Array.of(0, 1, 3) : Uint16Array.of(0, 1, 3, 1, 2, 3),
        },
      };
    };
    const a = slab(id("west-cut"), -14500, -1250, -3500, 1250);
    const b = slab(id("north-cut"), -1250, -16500, 1250, -3500);
    const survey = {
      admits: () => true,
      candidates: () => [],
      beds: ({ id: lane }: RoadNetworkDemand["links"][number]) =>
        lane === id("street-a") ? [a] : [b],
    };
    expect(proposeGroundedDistrictRoads(request, survey)).toMatchObject({
      kind: "Unknown",
      reason: "SearchExhausted",
    });
    const full = slab(bed, -3500, -3500, 3500, 3500);
    const torn = slab(bed, -3500, -3500, 3500, 3500, true);
    expect(
      proposeGroundedDistrictRoads(request, { ...survey, junctionBeds: () => [torn] }),
    ).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
    expect(
      proposeGroundedDistrictRoads(request, { ...survey, junctionBeds: () => [full] }),
    ).toMatchObject({
      kind: "Proposed",
      junctionBeds: [{ road: hub, bed }],
      value: { evidence: { paths: [[id("street-a"), hub, id("street-b")]] } },
    });
    expect(
      proposeGroundedDistrictRoads(
        {
          ...request,
          junctionBedPins: [{ junction: hub, bed: id("authored-quarry") }],
        },
        { ...survey, junctionBeds: () => [full] },
      ),
    ).toMatchObject({
      kind: "Unknown",
      reason: "SearchExhausted",
    });
  },
);
