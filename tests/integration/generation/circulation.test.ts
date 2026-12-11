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
