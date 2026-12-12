import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import { buildHallShell } from "@scenurgy/settlement-pack/hall-shell";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import {
  circulationCapability,
  circulationDraft,
  installedCirculation,
  installCirculation,
  prepareCirculationSupplier,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import {
  measureUpperWalk,
  remeasureRockWalk,
  rockWalkProvider,
  surveyConstruction,
  upperWalkProvider,
} from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;
async function authorize(
  seed: number,
  centre: number,
  x: number,
  z: number,
  suffix: string,
  rise = 3000,
) {
  const stock = await installedCirculation();
  const hall = upperWalkProvider("builders", centre),
    rock = rockWalkProvider("stonework", rise);
  const buildings = await prepareCirculationSupplier("builders", "1.0.0", stock.pin, [hall]);
  const terrain = await prepareCirculationSupplier("stonework", "1.0.0", stock.pin, [rock]);
  const edition = await installCirculation(undefined, [buildings, terrain]);
  const head = {
    world: parseDurableId("survey:site", ""),
    timeline: parseDurableId("survey:initial", ""),
    seed: parseWorldSeed(seed),
    catalog: edition.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const survey = await surveyConstruction(head.seed, signal);
  const probe = survey && hall.measure({ x, z }, hall.size, survey, signal);
  if (!probe) throw Error("No admissible shell survey");
  const entry = "street" + suffix,
    destination = "tunnel" + suffix,
    owner = "house" + suffix;
  const house = author.ref(owner);
  const draft = {
    ...circulationDraft(head),
    entities: [
      { id: entry, type: "circulation:Pavement" },
      { id: owner, type: "circulation:Shelter" },
      { id: destination, type: "stonework:CoveredRun" },
    ],
    shapes: { anchor: { kind: "point", position: [x / 1000, probe.floor / 1000, z / 1000] } },
    constraints: [
      author.require("locate", "circulation:at", house, author.shape("anchor")),
      author.require("stairs", "circulation:upperAccess", house),
      author.require("open", "circulation:approachable", house),
      author.require("front", "circulation:continues", author.ref(entry), house),
      author.require("back", "circulation:continues", house, author.ref(destination)),
    ],
  };
  const service = await installedWorldGeneration({}, [circulationCapability(edition)]);
  return {
    stock,
    hall,
    rock,
    buildings,
    terrain,
    edition,
    head,
    probe,
    draft,
    service,
    entry,
    destination,
    owner,
  };
}

it.each([
  { seed: 15071, x: 32000, z: 32000, centre: 2500, suffix: "One" },
  { seed: 23813, x: 34125, z: 27125, centre: -4375, suffix: "Other" },
])(
  "joins a stock entrance and inferred stair to a displaced upper exit and real underground interval in seed $seed",
  async ({ seed, x, z, centre, suffix }) => {
    const {
      stock,
      buildings,
      terrain,
      edition,
      head,
      probe,
      draft,
      service,
      entry,
      destination,
      owner,
    } = await authorize(seed, centre, x, z, suffix);
    const journal = new WorldJournal(head);
    const result = await service.handle(journal, canonicalJson(draft), signal);
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    const live = await restoreCirculation(journal, signal, edition);
    if (!live?.transfers) throw Error("No live inter-level traversal");
    expect(live.transfers).toHaveLength(1);
    const upper = probe.floor + 3000,
      seam = [x + 16000, upper, z + centre];
    expect(live.transfers[0]).toMatchObject({
      shell: "construction:" + owner,
      target: "construction:" + destination,
      arrival: "construction:" + entry,
      thresholdMm: [x, probe.floor, z],
      landingMm: [x + 10500, upper, z - 3500],
      turnMm: [x + 10500, upper, z + centre],
      departureMm: seam,
      rises: 16,
      headroomMm: 1800,
      clearWidthMm: 700,
    });
    expect(live.parts).toHaveLength(4);
    expect(live.edges).toHaveLength(3);
    expect(live.parts.map((p) => p.offer.provider).sort()).toEqual([
      "builders:gallery",
      "circulation:flight",
      "circulation:paving",
      "stonework:cut",
    ]);
    const cave = live.parts.find((p) => p.offer.role === destination);
    if (!cave) throw Error("Missing passage");
    expect(remeasureRockWalk(cave.physical, signal)).toMatchObject({
      kind: "Verified",
      fromMm: seam,
      toMm: [x + 22000, upper, z + centre],
      metrics: { portalPlaneMm: x + 18000, minCoverMm: 1000, headroomMm: 2500 },
    });
    const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
    expect(await restoreCirculation(cold, signal, stock)).toBeUndefined();
    const fresh = await installCirculation(undefined, [buildings, terrain]);
    const restored = await restoreCirculation(cold, signal, fresh);
    if (!restored) throw Error("Cold route disappeared");
    expect(restored.transfers).toEqual(live.transfers);
    expect(restored.edges).toEqual(live.edges);
    for (const part of live.parts) {
      const saved = restored.parts.find((o) => o.offer.owner === part.offer.owner);
      if (!part.physical.mesh || !saved?.physical.mesh || !part.offer.owner)
        throw Error("No restored materialization");
      expect(saved.at).toEqual(part.at);
      expect(saved.physical.frame).toBe(live.transfers[0]?.frame);
      expect(saved.physical.floor).toBe(part.physical.floor);
      expect(await sealMeshLayer(saved.physical.mesh)).toEqual(
        await sealMeshLayer(part.physical.mesh),
      );
      expect(cold.read().asset(part.offer.owner)).toEqual(journal.read().asset(part.offer.owner));
    }
    expect((await service.handle(cold, draft, signal)).kind).toBe("GenerationFinalized");
    expect(cold.head().revision).toBe(1);
  },
  30000,
);

it("rejects unserved upper departures and a different surface level without a partial publication", async () => {
  for (const rise of [3000, 2500]) {
    const { head, draft, service } = await authorize(87121, -2000, 34000, 30000, "Indirect", rise);
    const j = new WorldJournal(head);
    const request =
      rise === 3000
        ? { ...draft, constraints: draft.constraints.filter((c) => c.id !== "stairs") }
        : draft;
    expect((await service.handle(j, request, signal)).kind).toBe("Unresolved");
    expect(j.head().revision).toBe(0);
  }
});

it("refuses a gate on either upper leg even when individual stair and aperture endpoints remain clear", async () => {
  const { probe } = await authorize(1915, 2750, 34000, 29000, "Bent");
  if (!probe.pose || !probe.mesh) throw Error("No level-change shell");
  const upperExit = { centreMm: 2750, widthMm: 1500, heightMm: 2250 };
  const request = { ...probe.pose, upperExit };
  const fallback = buildHallShell(probe.pose);
  expect(measureUpperWalk(request, probe.mesh, [], signal)).toBeDefined();
  const roof = probe.floor + 4000;
  for (const stream of ["geometry", "collision"] as const) {
    expect(
      measureUpperWalk(request, { ...probe.mesh, [stream]: fallback[stream] }, [], signal),
    ).toBeUndefined();
    // One block through the transverse turn, one across the upper outgoing
    // lane; neither lies near the exit, the well or the other test block.
    for (const [x, z] of [
      [44500, 29000],
      [47000, 31750],
    ] as const) {
      const obstacle = (at: number) =>
        buildPlanarRoadDeck({
          frame: probe.frame,
          fromMm: [at - 250, roof, z],
          toMm: [at + 250, roof, z],
          widthMm: 1000,
          thicknessMm: 250,
        });
      const blocking = { ...obstacle(55000), [stream]: obstacle(x)[stream] };
      expect(measureUpperWalk(request, probe.mesh, [blocking], signal)).toBeUndefined();
    }
  }
  expect(() => upperWalkProvider("builders", 6800)).toThrow(RangeError);
});

it("attaches a newly granted underground sector to a retained ascent without rewriting its original three owners", async () => {
  const { head, service, edition, draft, owner } = await authorize(
    29101,
    1750,
    33000,
    32000,
    "Earlier",
  );
  const j = new WorldJournal(head);
  const initial = {
    ...draft,
    entities: [{ id: owner, type: "builders:ThroughHall" }],
    constraints: draft.constraints.filter((c) => ["locate", "stairs", "open"].includes(c.id)),
  };
  const first = await service.handle(j, initial, signal);
  if (first.kind !== "Committed") throw Error("No incumbent ascent: " + JSON.stringify(first));
  const old = first.outcome.bindings[owner];
  if (!old) throw Error("Lost initial shell");
  const captured = j.captureRootCheckpoint();
  const resumed = WorldJournal.recover(head, structuredClone(captured));
  const retained = await restoreCirculation(resumed, signal, edition);
  expect(retained?.parts).toHaveLength(3);
  expect(retained?.transfers).toBeUndefined();
  const add = {
    ...circulationDraft(head),
    commandId: "probe:extend",
    expectedRevision: 1,
    entities: [
      { id: "prior", type: "circulation:Shelter", reuse: "existing-only", worldRef: old },
      { id: "archive", type: "stonework:CoveredRun", reuse: "new" },
    ],
    constraints: [
      author.require(
        "newLink",
        "circulation:continues",
        author.ref("prior"),
        author.ref("archive"),
      ),
    ],
  };
  expect(await service.handle(resumed, add, signal)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2 },
  });
  const cold = WorldJournal.recover(head, structuredClone(resumed.captureRootCheckpoint()));
  const outcome = await restoreCirculation(cold, signal, edition);
  expect(outcome?.transfers).toMatchObject([
    { shell: old, target: "construction:archive", rises: 16 },
  ]);
  for (const participant of Object.values(first.outcome.bindings))
    expect(cold.read().asset(participant)).toEqual(j.read().asset(participant));
  const competing = { ...add, commandId: "probe:displace", expectedRevision: 2 };
  expect((await service.handle(cold, competing, signal)).kind).toBe("Unresolved");
  expect(cold.head().revision).toBe(2);
}, 30000);
