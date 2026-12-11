import { author, canonicalJson, parseDurableId } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  furnishingGeneration,
  publishedFloorOwners,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import { occupiedAssetBounds, WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { floorFixture } from "./floor-fixture";

const signal = new AbortController().signal;
const owner = (id: string) => parseDurableId(id, "");

it("adds measured seating to an occupied desk, preserves its former neighbor and rebinds after replay", async () => {
  const { base, genesis, journal, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const first = await host.handle(
    {
      ...base,
      entities: [
        { id: "desk", type: p.station, reuse: "new" },
        { id: "neighbor", type: p.member, reuse: "new" },
      ],
    },
    signal,
  );
  expect(first.kind).toBe("Committed");
  const before = journal.snapshot(),
    desk = owner("layout:desk"),
    other = owner("layout:neighbor");
  const target = { id: "target", type: p.station, reuse: "existing-only" as const, worldRef: desk };
  const next = {
    ...base,
    commandId: "test:extend-floor",
    expectedRevision: 1,
    entities: [target, { id: "neighbor", type: p.member, reuse: "new" as const }],
    constraints: [
      author.require("use", p.seatedUse, author.ref("target")),
      author.require("pair", p.assigned, author.ref("target"), author.ref("neighbor")),
    ],
  };
  const result = await host.handle(next, signal);
  expect(result).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2, bindings: { target: desk } },
  });
  if (result.kind !== "Committed") throw Error("Missing occupied-floor witness");
  const added = result.outcome.bindings.neighbor;
  if (!added) throw Error("Missing new seat");
  expect(added).not.toBe(other);
  expect(journal.read().asset(desk)).toBe(before.view.asset(desk));
  expect(journal.read().asset(other)).toBe(before.view.asset(other));
  expect(
    journal
      .read()
      .relations(desk, p.assigned, "out", undefined, 8)
      .map((edge) => edge.to),
  ).toEqual([added]);
  const batch = journal.batchAtRevision(2);
  expect(batch?.events.filter((e) => e.kind === "Entity.Genesis").map((e) => e.entity.id)).toEqual([
    added,
  ]);
  expect(batch?.events.filter((e) => e.kind === "Asset.Bind").map((e) => e.binding.owner)).toEqual([
    added,
  ]);
  expect(
    publishedFloorOwners(journal, result.outcome)
      .map((r) => r.owner)
      .sort(),
  ).toEqual([added, desk, other].sort());
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const refuseMovement = {
    ...operations,
    propose: () => {
      throw Error("Replay or pure reuse attempted movement");
    },
  };
  expect(
    (await restoreFurnishing(cold, refuseMovement, signal)).map((r) => r.owner).sort(),
  ).toEqual([added, desk, other].sort());
  const read = await furnishingGeneration(cold, refuseMovement, { genesisTypes: [] });
  const reuse = {
    ...next,
    expectedRevision: 2,
    commandId: "test:check-extended-floor",
    entities: [target, { id: "neighbor", type: p.member, reuse: "existing-only", worldRef: added }],
  };
  const view = cold.read();
  expect(await read.handle(reuse, signal)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2 },
  });
  expect(cold.read()).toBe(view);
  expect(canonicalJson(cold.batches(undefined, 8))).toBe(
    canonicalJson(journal.batches(undefined, 8)),
  );
  expect(await read.handle(next, signal)).toMatchObject({ kind: "GenerationFinalized" });
  expect(cold.head().commandCursor).toBe(3);
  await expect(
    read.handle({ ...reuse, commandId: "test:stale-floor", expectedRevision: 1 }, signal),
  ).rejects.toMatchObject({ code: "StaleRevision" });
  expect(cold.head().commandCursor).toBe(3);
}, 30000);

it("keeps unselected bodies in the collision survey when a new role is pinned to a tight subvolume", async () => {
  const { base, journal, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  await host.handle(
    { ...base, entities: [{ id: "bench", type: p.station, reuse: "new" }] },
    signal,
  );
  const before = journal.snapshot(),
    original = before.view.asset(owner("layout:bench"));
  if (!original) throw Error("Missing obstacle");
  const { min, max } = occupiedAssetBounds(original);
  const inside = {
    ...base.scope,
    min: [min[0] + 0.01, 0, min[2] + 0.01] as const,
    max: [max[0] - 0.01, 2, max[2] - 0.01] as const,
  };
  const result = await host.handle(
    {
      ...base,
      commandId: "test:overlap-floor",
      scope: inside,
      entities: [{ id: "second", type: p.member, reuse: "new" }],
    },
    signal,
  );
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot()).toEqual(before);
  const distant = { ...base.scope, min: [-3.8, 0, -3.8] as const, max: [-2, 2, -2] as const };
  expect(
    await host.handle(
      {
        ...base,
        commandId: "test:separate-floor",
        scope: distant,
        entities: [{ id: "second", type: p.member, reuse: "new" }],
      },
      signal,
    ),
  ).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
  expect(journal.read().asset(owner("layout:bench"))).toBe(original);
}, 30000);
