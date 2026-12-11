import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import {
  circulationDraft,
  installedCirculation,
  restoreCirculation,
  circulationGeneration,
} from "@scenurgy/settlement-pack/specialists/circulation";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
const signal = new AbortController().signal;
async function setup(seed: number) {
  const metadata = (await installedCirculation()).metadata;
  const head = {
    world: parseDurableId("check:local", ""),
    timeline: parseDurableId("check:now", ""),
    seed: parseWorldSeed(seed),
    catalog: metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(head);
  const draft = circulationDraft(head);
  return { journal, head, draft };
}
const requires = (
  id: string,
  op: string,
  ...args: Parameters<typeof author.require> extends [unknown, unknown, ...infer A] ? A : never
) => author.require(id, "circulation:" + op, ...args);

it.each([19, 325, 92371])(
  "uses the installed handler for an empty-role upper entrance and an independently requested crossing on seed %i",
  async (seed) => {
    const { journal, head, draft } = await setup(seed),
      trace: string[] = [];
    const registry = await installedWorldGeneration({ trace: (e) => trace.push(e.phase) });
    const command: GenerationDraft = {
      ...draft,
      constraints: [
        requires("building", "provideUpperAccess"),
        requires("water", "provideCrossing"),
      ],
    };
    const outcome = await registry.handle(journal, canonicalJson(command), signal);
    expect(outcome).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
    const result = await restoreCirculation(cold, signal);
    if (!result) throw Error("No recovered construction");
    expect(result.parts.map((p) => p.offer.type).sort()).toEqual([
      "circulation:Loft",
      "circulation:SpanningDeck",
      "circulation:StraightFlight",
    ]);
    expect(result.parts.find((p) => p.physical.run)?.physical.run?.crossesWater).toBe(true);
    expect(result.edges.map((e) => e.kind)).toEqual(["circulation:ascentIn"]);
    expect(trace).toEqual(
      expect.arrayContaining(["expansion", "providers", "specialist", "resolution"]),
    );
    expect((await registry.handle(cold, command, signal)).kind).toBe("GenerationFinalized");
  },
);

it("honours directed frontage on a named cottage, exact width and aquifer setback using caller identities", async () => {
  const { journal, head, draft } = await setup(38),
    registry = await installedWorldGeneration();
  const cabin = author.ref("cabin"),
    verge = author.ref("access"),
    land = author.ref("garden");
  const command: GenerationDraft = {
    ...draft,
    entities: [
      { id: "garden", type: "circulation:Parcel" },
      { id: "access", type: "circulation:Run" },
      { id: "cabin", type: "circulation:Shelter", design: "circulation:gable.design" },
    ],
    constraints: [
      requires("gate", "approachable", cabin),
      requires("lot", "sited", cabin),
      requires("road", "continues", verge, cabin),
      requires("foundation", "restsOn", cabin, land),
      requires("safety", "setback", land, { value: 8, unit: "m" }),
      requires("width", "width", verge, { value: 2, unit: "m" }),
    ],
  };
  expect(await registry.handle(journal, command, signal)).toMatchObject({
    kind: "Committed",
    outcome: {
      bindings: {
        cabin: "construction:cabin",
        garden: "construction:garden",
        access: "construction:access",
      },
    },
  });
  const built = await restoreCirculation(
    WorldJournal.recover(head, journal.captureRootCheckpoint()),
    signal,
  );
  expect(built?.parts).toHaveLength(3);
  const path = built?.parts.find((p) => p.offer.role === "access"),
    house = built?.parts.find((p) => p.offer.role === "cabin");
  expect(path?.physical.run?.width).toBe(2000);
  expect(path?.physical.run?.end).toBe(house?.at.x);
  expect(path?.physical.floor).toBe(house?.physical.floor);
  expect(built?.parts.some((p) => p.offer.type === "circulation:StraightFlight")).toBe(false);
});

it("leaves a new World untouched after an impossible water pin, competing occupants of one doorway or an empty budget", async () => {
  for (const [index, constraints] of [
    [requires("wet", "crossesWater", author.ref("one"))],
    [
      requires("oneDoor", "continues", author.ref("one"), author.ref("house")),
      requires("sameDoor", "continues", author.ref("two"), author.ref("house")),
    ],
    [requires("shelter", "provideShelter")],
  ].entries()) {
    const { journal, draft } = await setup(197),
      host = await circulationGeneration(journal, index === 2 ? { maxPlacements: 0 } : {});
    const entities =
      index === 0
        ? [{ id: "one", type: "circulation:Pavement" }]
        : index === 1
          ? [
              { id: "one", type: "circulation:Run" },
              { id: "two", type: "circulation:Run" },
              { id: "house", type: "circulation:Shelter" },
            ]
          : [];
    const result = await host.handle({ ...draft, entities, constraints }, signal);
    expect(result.kind).toBe("Unresolved");
    if (index === 2) expect(result).toMatchObject({ reason: "BudgetExceeded" });
    expect(journal.head().revision).toBe(0);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  }
});

it.each([2047, 11381])(
  "extends a live shell by durable identity, measures occupied ports and replays every surviving command on seed %i",
  async (seed) => {
    const { journal, head, draft } = await setup(seed),
      registry = await installedWorldGeneration();
    const first = await registry.handle(
      journal,
      {
        ...draft,
        scope: { ...draft.scope, min: [36, -8, 0] },
        entities: [{ id: "hall", type: "circulation:Loft", reuse: "new" }],
      },
      signal,
    );
    if (first.kind !== "Committed") throw Error("Opening shell was not committed");
    const shell = first.outcome.bindings.hall;
    if (!shell) throw Error("Missing shell owner");
    const original = journal.read().asset(shell),
      target = {
        id: "old",
        type: "circulation:Shelter",
        reuse: "existing-only" as const,
        worldRef: shell,
      };
    const entrance = {
      ...draft,
      expectedRevision: 1,
      commandId: "check:arrival",
      entities: [target, { id: "hall", type: "circulation:Pavement", reuse: "new" as const }],
      constraints: [requires("walk", "continues", author.ref("hall"), author.ref("old"))],
    };
    const access = await registry.handle(journal, entrance, signal);
    expect(access, JSON.stringify({ access, pose: original?.pose })).toMatchObject({
      kind: "Committed",
      outcome: { revision: 2, bindings: { old: shell, hall: "construction:hall.1" } },
    });
    expect(journal.read().asset(shell)).toBe(original);
    expect(journal.batchAtRevision(2)?.events.map((e) => e.kind)).toEqual([
      "Entity.Genesis",
      "Relation.Add",
      "Asset.Bind",
    ]);
    const upper = await registry.handle(
      journal,
      {
        ...draft,
        commandId: "check:upstairs",
        entities: [target],
        constraints: [requires("well", "upperAccess", author.ref("old"))],
      },
      signal,
    );
    expect(upper).toMatchObject({
      kind: "Committed",
      outcome: { revision: 3, bindings: { old: shell } },
    });
    const cold = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
    const restored = await restoreCirculation(cold, signal);
    expect(restored?.parts).toHaveLength(3);
    expect(restored?.edges.map((e) => e.kind).sort()).toEqual([
      "circulation:ascentIn",
      "circulation:continues",
    ]);
    const before = cold.read(),
      known = {
        ...entrance,
        commandId: "check:verify",
        expectedRevision: 3,
        entities: [
          target,
          {
            id: "hall",
            type: "circulation:Run",
            reuse: "existing-only",
            worldRef: "construction:hall.1",
          },
        ],
      };
    expect(await registry.handle(cold, known, signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 3 },
    });
    expect(cold.read()).toBe(before);
    expect(
      await registry.handle(
        cold,
        { ...entrance, commandId: "check:second-door", expectedRevision: 3 },
        signal,
      ),
    ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(cold.read()).toBe(before);
    expect((await registry.handle(cold, entrance, signal)).kind).toBe("GenerationFinalized");
  },
);

it("protects a foreign exclusive column at a later revision, including after cold recovery", async () => {
  const { head, draft, journal } = await setup(8142),
    kit = await installedCirculation();
  const id = (s: string) => parseDurableId("owner:" + s, ""),
    owner = id("roadworks"),
    obligation = id("utilities");
  const grant = {
    owner,
    obligation,
    frame: parseDurableId(draft.scope.frame, ""),
    bounds: { min: [0, 0], max: [64, 64] } as const,
  };
  const reservation = {
    ...grant,
    id: id("protected"),
    verifiedRevision: 1,
    catalog: kit.metadata.lock,
    witness: "f".repeat(64),
  };
  const attempt = journal.begin(
    {
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      commandId: id("claim"),
      hash: "e".repeat(64),
    },
    {
      world: head.world,
      timeline: head.timeline,
      continuity: id("here"),
      roles: [],
      genesisTypes: ["utility:Work"],
      subjectGenesis: [],
      destroyIds: [],
      planarClaims: [grant],
    },
  );
  if (attempt.kind !== "Attempt")
    throw Error("Missing authority for the independent utility claim");
  journal.commit(
    await journal.prepare(
      attempt.attempt,
      {
        bindings: {},
        events: [
          { kind: "Entity.Genesis", entity: { id: owner, types: ["utility:Work"] } },
          { kind: "Reservation.Claim", reservation },
        ],
      },
      ({ after }) => after.reservation(reservation.id)?.witness === reservation.witness,
    ),
  );
  const cold = WorldJournal.recover(head, journal.captureRootCheckpoint()),
    registry = await installedWorldGeneration();
  expect(
    (
      await registry.handle(
        cold,
        { ...draft, entities: [{ id: "unrelated", type: "circulation:Cottage", reuse: "new" }] },
        signal,
      )
    ).kind,
  ).toBe("Unresolved");
  expect(cold.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  expect(cold.read().reservation(reservation.id)).toEqual(reservation);
});
