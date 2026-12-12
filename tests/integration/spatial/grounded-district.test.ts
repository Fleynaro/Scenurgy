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
