import {
  habitatSitePack,
  installSiteProviders,
  layeredRoadSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { withMeasuredRoadClearance } from "../../../apps/client/rendering/site/transport/clearance-policy";
import { openRoadSource } from "../../../apps/client/rendering/site/transport/source";
import { climb, elevated } from "./frontier-road-demand";
import { read, retain, samples as signedProfiles } from "./frontier-road-source";
import { expect, it, vi } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { verifyDirectedRoadNetwork } from "@scenurgy/generation/routes/road-network";
import {
  crossingPartIds,
  proposeMeasuredCrossing,
  type CrossingRequest,
  type CrossingSurvey,
} from "@scenurgy/settlement-pack/transport/crossing-search";
import {
  captureRoadChoice,
  recoverRoadChoice,
} from "@scenurgy/settlement-pack/transport/road-choice";

const id = (suffix: string) => parseDurableId("crossing-test:" + suffix, "");
const frame = id("site");
const signal = new AbortController().signal;
const samples = [
  {
    bearing: "east",
    widthMm: 2500,
    turnSideMm: 6000,
    a: [-24000, 0, -15000],
    b: [22000, 3000, 16000],
  },
  {
    bearing: "mirrored",
    widthMm: 3000,
    turnSideMm: 7500,
    a: [15500, 4500, -24500],
    b: [-22500, 0, 30500],
  },
] as const;

function request({
  a,
  b,
  widthMm,
  turnSideMm,
  bearing,
}: (typeof samples)[number]): CrossingRequest {
  return {
    id: id(bearing),
    frame,
    from: { id: id("approach-A"), choices: [{ atMm: a, cost: 0 }] },
    to: { id: id("approach-B"), choices: [{ atMm: b, cost: 0 }] },
    traffic: "forward",
    widthMm,
    turnSideMm,
    headroomMm: 3000,
    gradePermille: 160,
    thicknessMm: 500,
    topologyLimit: 24,
    placementLimit: 100,
  };
}

type Lane = Parameters<CrossingSurvey["beds"]>[0];
type Pad = Parameters<NonNullable<CrossingSurvey["junctionBeds"]>>[0];
type GroundStock = Parameters<CrossingSurvey["ground"]>[0];

function surface(a: Vec3, b: Vec3, width: number, tilt?: number) {
  const alongX = a[2] === b[2];
  if (a[0] > b[0] || a[2] > b[2]) [a, b] = [b, a];
  const edge = ([x, y, z]: Vec3, part: number, bump = 0): Vec3 => [
    x + (alongX ? 0 : part),
    y - 500 + bump,
    z + (alongX ? part : 0),
  ];
  const vertices = (gap: number) =>
    Float32Array.from(
      [
        edge(a, -width / 2),
        edge(a, width / 2),
        edge(b, width / 2, gap),
        edge(b, -width / 2),
      ].flat(),
      (n) => n / 1000,
    );
  return {
    frame,
    kind: "soil" as const,
    // Distinct diagonals in the two authoritative streams. A changed native
    // shoulder cannot borrow the corresponding correct visible triangle.
    geometry: {
      positions: vertices(0),
      indices: Uint16Array.from(alongX ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]),
    },
    collision: {
      positions: vertices(tilt ?? 0),
      indices: Uint16Array.from(alongX ? [0, 1, 3, 1, 2, 3] : [0, 3, 1, 1, 3, 2]),
    },
  };
}

function fixture(block?: (centre: Vec3) => boolean) {
  const list: Vec3[] = [];
  const survey: CrossingSurvey = {
    ground: () => ({ kind: "Bed" }),
    admits: () => true,
    candidates: () => [],
    beds(lane: Lane, graph) {
      const a = graph.stops.find((s) => s.id === lane.from)?.atMm;
      const b = graph.stops.find((s) => s.id === lane.to)?.atMm;
      if (!a || !b) return [];
      return [
        {
          id: id("bed-" + lane.id.slice(lane.id.lastIndexOf(":") + 1)),
          ...surface(a, b, graph.widthMm),
        },
      ];
    },
    junctionBeds(pad: Pad) {
      const { centreMm, sideMm } = pad.demand;
      const [x, y, z] = centreMm;
      list.push(centreMm);
      return [
        {
          id: id("independent-grade"),
          ...surface(
            [x - sideMm / 2, y, z],
            [x + sideMm / 2, y, z],
            sideMm,
            block?.(centreMm) ? -125 : 0,
          ),
        },
      ];
    },
  };
  return { survey, list };
}

it.each(samples)(
  "synthesizes a real turn and a ramp under measured unpinned geometry ($bearing)",
  async (profile) => {
    const wants = request(profile);
    const first = fixture();
    const free = proposeMeasuredCrossing(wants, first.survey, signal);
    if (free.kind !== "Proposed") throw Error(canonicalJson(free));
    const [block] = first.list;
    if (!block) throw Error("Missing surveyed bend");
    const blocked = ([x, , z]: Vec3) => x === block[0] && z === block[2];
    const physical = fixture(blocked);
    const picked = proposeMeasuredCrossing(wants, physical.survey, signal);
    if (picked.kind !== "Proposed") throw Error(canonicalJson(picked));
    const { entryLane, exitLane, turn } = crossingPartIds(wants.id);
    expect(Object.isFrozen(picked.request)).toBe(true);
    expect(Object.isFrozen(wants.from.choices[0]?.atMm)).toBe(false);
    expect(picked.topologies).toBeGreaterThan(1);
    expect(physical.list[0]).toEqual(block);
    const last = physical.list.at(-1);
    if (!last) throw Error("No measured winning pad");
    expect(blocked(last)).toBe(false);
    const { network, evidence } = picked.choice.value;
    expect(evidence.paths).toEqual([[entryLane, turn, exitLane]]);
    expect(network.links.filter(({ mode }) => mode === "ramp")).toHaveLength(1);
    expect(picked.choice.beds).toHaveLength(2);
    expect(picked.choice.junctionBeds).toEqual([
      { kind: "Verified", road: turn, bed: id("independent-grade") },
    ]);
    expect(
      verifyDirectedRoadNetwork(
        { ...network, required: [{ from: wants.to.id, to: wants.from.id }], forbidden: [] },
        signal,
      ),
    ).toMatchObject({ kind: "Rejected", reason: "Disconnected" });

    const scope = {
      intent: await canonicalHash({ request: wants.id }),
      survey: await canonicalHash({ measured: profile.bearing }),
    };
    const pin = await captureRoadChoice(picked.choice, scope);
    if (!pin) throw Error("No exact selection");
    const restored = await recoverRoadChoice(
      canonicalJson(pin.record),
      pin.digest,
      picked.request,
      scope,
      physical.survey,
      signal,
    );
    expect(restored?.value).toEqual(picked.choice.value);
    // The shelf beneath the selected turn is still a real requirement.
    const severed = fixture(() => true);
    expect(
      await recoverRoadChoice(
        canonicalJson(pin.record),
        pin.digest,
        picked.request,
        scope,
        severed.survey,
        signal,
      ),
    ).toBeUndefined();

    const budgeted = proposeMeasuredCrossing(
      { ...wants, topologyLimit: 1 },
      physical.survey,
      signal,
    );
    expect(budgeted).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded", topologies: 1 });
    const limited = proposeMeasuredCrossing(
      { ...wants, placementLimit: 1 },
      physical.survey,
      signal,
    );
    expect(limited).toMatchObject({
      kind: "Unknown",
      reason: "BudgetExceeded",
      topologies: 1,
      attempts: 0,
    });
    const shared = proposeMeasuredCrossing(
      { ...wants, placementLimit: free.attempts + 2 },
      physical.survey,
      signal,
    );
    expect(shared).toMatchObject({
      kind: "Unknown",
      reason: "BudgetExceeded",
      topologies: 2,
      attempts: free.attempts,
    });
  },
);

it("uses measured endpoint alternatives and respects unchanged approach direction on a straight crossing", () => {
  const sample = samples[0];
  const wants: CrossingRequest = {
    ...request(sample),
    traffic: "both",
    from: {
      id: id("track-origin"),
      choices: [
        { atMm: [0, 0, 3000], outward: "east", cost: 0 },
        { atMm: [-14000, 0, 3000], outward: "east", cost: 4 },
      ],
    },
    to: {
      id: id("high-terminal"),
      choices: [{ atMm: [8000, 2500, 3000], outward: "west", cost: 0 }],
    },
  };
  const { survey, list } = fixture();
  const picked = proposeMeasuredCrossing(wants, survey, signal);
  if (picked.kind !== "Proposed") throw Error(canonicalJson(picked));
  expect(picked.topologies).toBe(1); // 2.5m / 8m is outside the hard authored grade.
  expect(
    picked.choice.value.network.stops.find(({ id: stop }) => stop === wants.from.id)?.atMm,
  ).toEqual([-14000, 0, 3000]);
  expect(picked.choice.value.network.links[0]?.mode).toBe("ramp");
  expect(picked.choice.value.evidence.paths).toHaveLength(2);
  expect(list).toEqual([]);
  const reversed = {
    ...wants,
    from: { ...wants.from, choices: [...wants.from.choices].reverse() },
  };
  const again = proposeMeasuredCrossing(reversed, survey, signal);
  expect(again).toEqual(picked);
  const wrongSide = {
    ...wants,
    from: {
      ...wants.from,
      choices: wants.from.choices.map((c) => ({ ...c, outward: "west" as const })),
    },
  };
  expect(proposeMeasuredCrossing(wrongSide, survey, signal)).toEqual({
    kind: "Unknown",
    reason: "SearchExhausted",
    topologies: 0,
    attempts: 0,
  });
});

it("does not turn an unmeasured cheaper pad into an excuse to publish another orientation", () => {
  const wants = request(samples[1]);
  const observed = fixture();
  const complete = proposeMeasuredCrossing(wants, observed.survey, signal);
  if (complete.kind !== "Proposed") throw Error("Valid comparator required");
  const verifiedBeds = vi.fn(observed.survey.beds);
  const verifyPad = vi.fn(observed.survey.junctionBeds);
  const ground = vi.fn((p: GroundStock) =>
    p.kind === "Junction"
      ? ({ kind: "Unknown", reason: "IncompleteContext" } as const)
      : ({ kind: "Bed" } as const),
  );
  expect(
    proposeMeasuredCrossing(
      wants,
      { ...observed.survey, ground, beds: verifiedBeds, junctionBeds: verifyPad },
      signal,
    ),
  ).toEqual({ kind: "Unknown", reason: "IncompleteContext", topologies: 1, attempts: 0 });
  expect(ground).toHaveBeenCalledTimes(3);
  expect(verifiedBeds).not.toHaveBeenCalled();
  expect(verifyPad).not.toHaveBeenCalled();
});

it("derives a supported straight connection over a real signed World survey", async () => {
  const kit = await installSiteProviders([habitatSitePack, layeredRoadSitePack]);
  const sourceProfile = signedProfiles[1];
  const { journal } = await retain(sourceProfile, 0, 0.125, kit);
  const { world, timeline, catalog, revision } = journal.head();
  const origin = await read(journal, sourceProfile, 0.125, kit);
  const opened = await openRoadSource(
    journal,
    kit,
    {
      world,
      timeline,
      catalog,
      sourceRevision: revision,
      owner: origin.retained.id,
      cell: origin.cell,
      port: origin.mouth.id,
    },
    signal,
  );
  if (opened.kind !== "Ready") throw Error(opened.reason);
  const { source } = opened;
  const land = source.surface(source.landId, "ground");
  if (land.kind !== "Surface") throw Error(land.reason);
  const { demand, survey } = elevated({
    ...origin,
    mouth: source.mouth,
    frame: source.frame,
    land: {
      ...origin.land,
      id: land.id,
      frame: land.frame,
      geometry: land.geometry,
      collision: land.collision,
    },
  });
  const half = source.pitch * 4000;
  const measured = withMeasuredRoadClearance(
    source,
    demand,
    {
      ...survey,
      admits: () => true,
      protectedSpace: [],
    },
    { minMm: [-half, -half], maxMm: [half, half] },
    signal,
  );
  if (measured.kind !== "Prepared") throw Error(measured.reason);
  const [from, to] = demand.stations;
  if (!from || !to) throw Error("Missing measured landings");
  const before = journal.captureRootCheckpoint();
  const crossing: CrossingRequest = {
    frame: source.frame,
    id: id("signed-ramp"),
    from: { id: from.id, choices: from.candidates },
    to: { id: to.id, choices: to.candidates },
    gradePermille: demand.gradePermille,
    widthMm: demand.widthMm,
    headroomMm: demand.headroomMm,
    thicknessMm: demand.thicknessMm,
    turnSideMm: 6000,
    placementLimit: 4,
    topologyLimit: 2,
    traffic: "forward",
  };
  const result = proposeMeasuredCrossing(
    crossing,
    {
      ...measured.survey,
      ground: () => ({ kind: "Bearings", minCount: 2, maxGapMm: 20000 }),
      candidates: (lane, network) =>
        measured.survey
          .candidates({ ...lane, id: climb }, network)
          .map((foot) => ({ ...foot, request: { ...foot.request, deckId: lane.id } })),
    },
    signal,
  );
  if (result.kind !== "Proposed") throw Error(canonicalJson(result));
  expect(result.choice.value.network.links).toHaveLength(1);
  expect(result.choice.value.evidence.paths).toEqual([[crossingPartIds(crossing.id).entryLane]]);
  expect(result.choice.supports[0]?.proof.bearings).toHaveLength(2);
  expect(journal.captureRootCheckpoint()).toEqual(before);
});
