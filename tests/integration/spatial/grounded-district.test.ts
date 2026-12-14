import { expect, it } from "vitest";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { canonicalHash, canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import { proposeGroundedDistrictRoads } from "@scenurgy/settlement-pack/transport/grounded-district";
import {
  captureRoadChoice,
  recoverRoadChoice,
} from "@scenurgy/settlement-pack/transport/road-choice";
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

it("skips a cheaper wrong-way lane before preparing its geometry, but never drops a pinned lane", () => {
  const { request, ground, bad, good, bedId } = survey();
  const forward = request.required[0];
  if (!forward) throw Error("Missing through trip");
  const reverse = { from: forward.to, to: forward.from };
  const forbidden = [reverse];
  const tried: string[] = [];
  const measured = {
    admits: () => true,
    candidates: () => [],
    beds(lane: RoadNetworkDemand["links"][number]) {
      tried.push(lane.id);
      return [ground()];
    },
  };
  const directed: GroundedDistrictRequest = {
    ...request,
    topologyLimit: 1,
    forbidden,
    corridors: request.corridors.map((corridor) => ({
      ...corridor,
      lane: { ...corridor.lane, traffic: corridor.lane.id === bad ? "both" : "forward" },
    })),
  };
  expect(proposeGroundedDistrictRoads(directed, measured)).toMatchObject({
    kind: "Proposed",
    topologies: 1,
    beds: [{ road: good, bed: bedId }],
  });
  expect(tried).toEqual([good]);
  expect(
    proposeGroundedDistrictRoads({ ...directed, bedPins: [{ lane: bad, bed: bedId }] }, measured),
  ).toEqual({ kind: "Rejected", reason: "Topology", topologies: 0 });
  expect(
    proposeGroundedDistrictRoads(
      { ...directed, forbidden: Array.from({ length: 32 }, () => reverse) },
      measured,
    ),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded", topologies: 0, attempts: 0 });
  expect(tried).toEqual([good]);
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
  "grounds a turning plaza independently and protects its lower through-road (%s)",
  async (turned) => {
    const frame = id("junction-bedding");
    const upper = 5750;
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

    // Remove the turning pad's continuous bed and require an actual lower road
    // beneath it. The cheap centre column is mechanically valid on its own
    // foundation but would occupy the real lower travel clearance.
    const [cx, cy, cz] = at(0, upper, 0);
    const bottom = cy - upper;
    const floorA = id("lower-entry"),
      floorB = id("lower-exit"),
      floor = id("lower-route");
    const point = (x: number, y: number, z: number): Vec3 => [cx + x, y, cz + z];
    const ground = (name: string, x0: number, z0: number, x1: number, z1: number, y: number) => {
      const positions = Float32Array.from(
        [point(x0, y, z0), point(x0, y, z1), point(x1, y, z1), point(x1, y, z0)].flat(),
        (mm) => mm / 1000,
      );
      return {
        frame,
        id: id(name),
        kind: "foundation" as const,
        geometry: { positions, indices: Uint16Array.of(0, 1, 2, 0, 2, 3) },
        collision: { positions: positions.slice(), indices: Uint16Array.of(0, 1, 3, 1, 2, 3) },
      };
    };
    const soilY = bottom - 750;
    const footing = (suffix: string, x: number, cost: number) => {
      const foundation = ground(suffix + "-ground", x, -500, x + 750, 500, soilY);
      return {
        cost,
        foundation,
        request: {
          frame,
          id: id(suffix),
          deckId: hub,
          foundationId: foundation.id,
          kind: "column" as const,
          fromMm: point(x, cy - 500, 0),
          toMm: point(x + 750, cy - 500, 0),
          groundMm: soilY,
          widthMm: 1000,
        },
      };
    };
    const central = footing("pier-centre", -375, 0);
    const left = footing("pier-left", -3000, 3);
    const right = footing("pier-right", 2250, 4);
    const floorBed = ground("underpass-bed", -1250, -8500, 1250, 8500, bottom - 500);
    const interchange: GroundedDistrictRequest = {
      ...request,
      stations: [
        ...request.stations,
        { id: floorA, candidates: [{ atMm: point(0, bottom, -8500), cost: 0 }] },
        { id: floorB, candidates: [{ atMm: point(0, bottom, 8500), cost: 0 }] },
      ],
      required: [...request.required, { from: floorA, to: floorB }],
      corridors: [
        ...request.corridors,
        {
          lane: { id: floor, from: floorA, to: floorB, mode: "level", traffic: "both" },
          required: true,
          cost: 0,
        },
      ],
      junctionGrounding: [{ junction: hub, minCount: 2, maxGapMm: 4600 }],
    };
    const lowerSurvey = {
      ...survey,
      beds: (lane: RoadNetworkDemand["links"][number]) =>
        lane.id === floor ? [floorBed] : survey.beds(lane),
    };
    const lowered = proposeGroundedDistrictRoads(interchange, {
      ...lowerSurvey,
      junctionCandidates: () => [right, central, left],
    });
    expect(lowered).toMatchObject({
      kind: "Proposed",
      junctionBeds: [],
      junctionSupports: [
        {
          junction: hub,
          proof: {
            bearings: [
              { evidence: { kind: "Verified", bearing: left.request.id } },
              { evidence: { kind: "Verified", bearing: right.request.id } },
            ],
          },
        },
      ],
      value: { evidence: { paths: [[id("street-a"), hub, id("street-b")], [floor]] } },
    });
    if (lowered.kind !== "Proposed") throw Error("No measured supported turning deck");
    const scope = {
      intent: await canonicalHash(interchange.frame),
      survey: await canonicalHash("owned-rocky-floor"),
    };
    const saved = await captureRoadChoice(lowered, scope);
    if (!saved) throw Error("Missing bounded physical receipt");
    const cold = await recoverRoadChoice(
      canonicalJson(saved.record),
      saved.digest,
      interchange,
      scope,
      {
        ...lowerSurvey,
        junctionCandidates: () => [left, right, central],
      },
    );
    if (!cold) throw Error("Cold stock must remeasure the exact supports");
    expect(cold.value).toEqual(lowered.value);
    expect(cold.junctionSupports).toEqual(lowered.junctionSupports);
    expect(
      await recoverRoadChoice(canonicalJson(saved.record), saved.digest, interchange, scope, {
        ...lowerSurvey,
        junctionCandidates: () => [
          left,
          central,
          {
            ...right,
            foundation: {
              ...right.foundation,
              collision: { ...right.foundation.collision, indices: Uint16Array.of(0, 1, 3) },
            },
          },
        ],
      }),
    ).toBeUndefined();
    const network = cold.value.network;
    const columnStock = cold.junctionSupports.flatMap(({ proof }) =>
      proof.bearings.map(({ stock }) => stock),
    );
    const metres = (x: number, y: number, z: number): Vec3 => [
      (cx + x) / 1000,
      y / 1000,
      (cz + z) / 1000,
    ];
    for (const materialization of ["geometry", "collision"] as const) {
      await withNativeContacts(
        {
          frame,
          covered: { min: [-40, -10, -40], max: [40, 15, 40] },
          bodies: [
            ...network.links.map(({ id, mesh }) => ({ owner: id, contact: mesh[materialization] })),
            ...(network.junctions ?? []).map(({ id, mesh }) => ({
              owner: id,
              contact: mesh[materialization],
            })),
            ...columnStock.map((p) => ({ owner: p.id, contact: p[materialization] })),
          ],
          profile: { radius: 0.25, height: 2.5, maxDistance: 32, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          const y = bottom + 1300;
          for (const side of [-850, 0, 850])
            expect(sweep(metres(side, y, -7500), metres(side, y, 7500))).toMatchObject({
              kind: "Clear",
            });
          expect(ray(metres(0, bottom + 125, 0), metres(0, bottom - 125, 0))).toMatchObject({
            kind: "Hit",
            owner: floor,
          });
          expect(ray(metres(0, cy + 125, 0), metres(0, cy - 125, 0))).toMatchObject({
            kind: "Hit",
            owner: hub,
          });
          expect(ray(metres(-3200, y, 0), metres(-2000, y, 0))).toMatchObject({
            kind: "Hit",
            owner: left.request.id,
          });
          expect(ray(metres(3200, y, 0), metres(2000, y, 0))).toMatchObject({
            kind: "Hit",
            owner: right.request.id,
          });
        },
      );
    }
    expect(
      proposeGroundedDistrictRoads(
        {
          ...interchange,
          junctionGrounding: [{ junction: hub, minCount: 2, maxGapMm: 4600, axis: "z" }],
        },
        { ...lowerSurvey, junctionCandidates: () => [left, central, right] },
      ),
    ).toMatchObject({
      kind: "Unknown",
      reason: "SearchExhausted",
    });
    expect(
      proposeGroundedDistrictRoads(interchange, {
        ...lowerSurvey,
        junctionCandidates: () => [left, { ...central, pinned: true }, right],
      }),
    ).toMatchObject({ kind: "Unknown", reason: "SearchExhausted" });
  },
);

it("recovers the exact verified road with no alternative search or forged supplier", async () => {
  const { request, ground, good, bad, bedId } = survey();
  const queried: string[] = [];
  const surveyor = {
    admits: () => true,
    candidates: () => [],
    beds(lane: RoadNetworkDemand["links"][number]) {
      queried.push(lane.id);
      return [ground(lane.id === bad ? -125 : 0)];
    },
  };
  const scope = {
    intent: await canonicalHash("old-to-town"),
    survey: await canonicalHash("survey-35"),
  };
  const selected = proposeGroundedDistrictRoads(request, surveyor);
  if (selected.kind !== "Proposed") throw Error("Expected seated route");
  const receipt = await captureRoadChoice(selected, scope);
  if (!receipt) throw Error("Expected bounded receipt");
  const wire = canonicalJson(receipt.record);
  expect(receipt.record.lanes).toEqual([good]);
  expect(receipt.record.laneBeds).toEqual([[good, bedId]]);
  queried.length = 0;
  const replay = await recoverRoadChoice(
    wire,
    receipt.digest,
    { ...request, corridors: [...request.corridors].reverse() },
    scope,
    surveyor,
  );
  expect(replay).toMatchObject({ kind: "Proposed", value: selected.value, topologies: 1 });
  expect(queried).toEqual([good]);
  queried.length = 0;
  const forged = { ...receipt.record, lanes: [bad] };
  const otherScope = { ...scope, survey: await canonicalHash("renewed-survey") };
  expect(
    await recoverRoadChoice(canonicalJson(forged), receipt.digest, request, scope, surveyor),
  ).toBeUndefined();
  expect(
    await recoverRoadChoice(wire, receipt.digest, request, otherScope, surveyor),
  ).toBeUndefined();
  expect(queried).toEqual([]);
  expect(
    await recoverRoadChoice(wire, receipt.digest, request, scope, {
      ...surveyor,
      beds: () => [ground(-125), { ...ground(), id: id("tempting-unapproved-cut") }],
    }),
  ).toBeUndefined();
  expect(
    await recoverRoadChoice(wire, receipt.digest, request, scope, {
      ...surveyor,
      beds: () =>
        Array.from({ length: 9 }, (_, i) => ({
          ...ground(),
          id: i === 0 ? bedId : id("extra-" + String(i)),
        })),
    }),
  ).toBeUndefined();
});

it("binds the original host scope even when the caller reuses it during digest computation", async () => {
  const { request, ground } = survey();
  const surveyor = { beds: () => [ground()], admits: () => true, candidates: () => [] };
  const selected = proposeGroundedDistrictRoads(request, surveyor);
  if (selected.kind !== "Proposed") throw Error("Expected an independently seated road");
  const original = {
    intent: await canonicalHash("authored original intent"),
    survey: await canonicalHash("retained original survey"),
  };
  const replacement = await canonicalHash("an unrelated survey");
  const reusable = { ...original };
  // Allow the original planning scratch to be reused, including nested station
  // points. The already scheduled SHA must not seal a mixture of both graphs.
  const scratch = structuredClone(selected);
  const issuing = captureRoadChoice(scratch, reusable);
  reusable.survey = replacement;
  const stop = scratch.value.network.stops[0];
  if (!stop) throw Error("Expected fixed road terminal");
  Object.assign(stop.atMm, { 0: stop.atMm[0] + 125 });
  const path = scratch.value.evidence.paths[0];
  if (!path) throw Error("Expected directed passage");
  Object.assign(path, { 0: id("unrelated") });
  const issued = await issuing;
  if (!issued) throw Error("Expected a compact capture of the verified choice");
  expect(issued.record.scope).toEqual(original);
  const baseline = await captureRoadChoice(selected, original);
  expect(issued).toEqual(baseline);
  expect(Object.isFrozen(issued.record.stops[0]?.[1])).toBe(true);
  const workingScope = { ...original };
  const verification = recoverRoadChoice(
    canonicalJson(issued.record),
    issued.digest,
    request,
    workingScope,
    surveyor,
  );
  workingScope.survey = replacement;
  expect(await verification).toMatchObject({ kind: "Proposed" });
  expect(
    await recoverRoadChoice(
      canonicalJson(issued.record),
      issued.digest,
      request,
      reusable,
      surveyor,
    ),
  ).toBeUndefined();
});
