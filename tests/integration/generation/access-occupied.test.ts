import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { accessPolicyIds as p } from "@scenurgy/settlement-pack";
import {
  accessDraft,
  accessGeneration,
  installedGoalAccess,
  restoreAccess,
} from "@scenurgy/settlement-pack/specialists/access/world";
import { accessContext, accessScope } from "@scenurgy/settlement-pack/specialists/access/evidence";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { placeForeignBody } from "./occupied-fixture";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";

const signal = new AbortController().signal;
const id = (key: string) => parseDurableId(key, "");

it("extends a surveyed area across disjoint wet and dry reaches, shares the same deck and restores both proven columns", async () => {
  const edition = await installedGoalAccess();
  const genesis = {
    world: id("holdout:river"),
    timeline: id("holdout:root"),
    catalog: edition.catalog,
    seed: parseWorldSeed(41017),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis),
    run = await accessGeneration(journal, {}, edition);
  const across = accessDraft(journal.head(), [2, -8, 30], [30, 16, 34]);
  const first = await run.handle(across, signal);
  if (first.kind !== "Committed") throw Error("Missing measured river crossing");
  const former = journal.snapshot(),
    area = first.outcome.bindings.area,
    deck = first.outcome.bindings.passage;
  if (!area || !deck) throw Error("Missing durable bindings");
  const shore = accessDraft(journal.head(), [30, -8, 30], [56, 16, 34]);
  const extend = {
    ...shore,
    commandId: "holdout:expand",
    expectedRevision: 1,
    entities: [
      { id: "yard", type: p.area, reuse: "existing-only", worldRef: area },
      { id: "walk", type: p.passage, reuse: "new" },
    ],
  };
  const result = await run.handle(extend, signal);
  expect(result).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2, bindings: { yard: area } },
  });
  if (result.kind !== "Committed" || !result.outcome.bindings.walk)
    throw Error("Missing second passage");
  const path = result.outcome.bindings.walk;
  expect(journal.read().entity(area)).toBe(former.view.entity(area));
  expect(journal.read().entity(deck)).toBe(former.view.entity(deck));
  expect(
    journal
      .read()
      .relations(area, p.member, "out", undefined, 8)
      .map((e) => e.to)
      .sort(),
  ).toEqual([deck, path].sort());
  expect(journal.batchAtRevision(2)?.events.map((e) => e.kind)).toEqual([
    "Entity.Genesis",
    "Relation.Add",
    "Reservation.Claim",
  ]);
  const shared = await run.handle(
    {
      ...across,
      commandId: "holdout:share",
      entities: [
        { id: "gate", type: p.area, reuse: "new" },
        { id: "bridge", type: p.passage, reuse: "existing-only", worldRef: deck },
      ],
    },
    signal,
  );
  expect(shared).toMatchObject({
    kind: "Committed",
    outcome: { revision: 3, bindings: { bridge: deck } },
  });
  expect(journal.batchAtRevision(3)?.events.map((e) => e.kind)).toEqual([
    "Entity.Genesis",
    "Relation.Add",
  ]);
  const same = {
    ...extend,
    commandId: "holdout:read",
    expectedRevision: 3,
    entities: [
      { id: "yard", type: p.area, worldRef: area, reuse: "existing-only" },
      { id: "walk", type: p.passage, worldRef: path, reuse: "existing-only" },
    ],
  };
  const held = journal.snapshot();
  expect(await run.handle(same, signal)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 3 },
  });
  expect(journal.read()).toBe(held.view);
  const cold = WorldJournal.recover(genesis, journal.captureRootCheckpoint());
  expect(await restoreAccess(cold, signal, edition, deck)).toMatchObject({
    owner: deck,
    revision: 1,
    obligations: [p.crossing, p.support].sort(),
  });
  expect(await restoreAccess(cold, signal, edition, path)).toMatchObject({
    owner: path,
    revision: 2,
    obligations: [p.support],
  });
  const replay = await accessGeneration(cold, {}, edition);
  expect(await replay.handle(same, signal)).toMatchObject({ kind: "GenerationFinalized" });
  await expect(
    replay.handle({ ...extend, commandId: "holdout:stale" }, signal),
  ).rejects.toMatchObject({ code: "StaleRevision" });
  expect(await replay.handle({ ...across, commandId: "holdout:overlap" }, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(canonicalJson(cold.batches(undefined, 8))).toBe(
    canonicalJson(journal.batches(undefined, 8)),
  );
  expect(cold.head()).toMatchObject({ revision: 3, commandCursor: 4 });
}, 30000);

it("tries another authorized area when a foreign construction obstructs a retained member on a cold root", async () => {
  const edition = await installedGoalAccess();
  const genesis = {
    world: id("holdout:town"),
    timeline: id("holdout:root"),
    catalog: edition.catalog,
    seed: parseWorldSeed(41017),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis),
    host = await installedWorldGeneration();
  const river = await host.handle(
    journal,
    accessDraft(journal.head(), [2, -8, 30], [30, 16, 34]),
    signal,
  );
  if (river.kind !== "Committed" || !river.outcome.bindings.area || !river.outcome.bindings.passage)
    throw Error("Missing initial passage");
  const area = river.outcome.bindings.area,
    passage = river.outcome.bindings.passage;
  await placeForeignBody(
    journal,
    accessContext.continuity,
    id("fixture:fallen-column"),
    accessScope.frame,
    [15, 1, 31],
    [1, 1, 1],
  );
  const cold = WorldJournal.recover(genesis, journal.captureRootCheckpoint());
  expect(await restoreAccess(cold, signal, edition, passage)).toBeUndefined();
  const before = cold.snapshot(),
    dry = accessDraft(before.head, [30, -8, 30], [56, 16, 34]);
  const add = {
    ...dry,
    commandId: "holdout:another-area",
    entities: [
      { id: "area", type: p.area, reuse: "bind-compatible" },
      { id: "walk", type: p.passage, reuse: "new" },
    ],
  };
  expect(
    await host.handle(
      cold,
      {
        ...add,
        commandId: "holdout:pinned-area",
        entities: [
          { id: "area", type: p.area, reuse: "existing-only", worldRef: area },
          add.entities[1],
        ],
      },
      signal,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(cold.snapshot()).toEqual(before);
  const added = await host.handle(cold, add, signal);
  if (added.kind !== "Committed" || !added.outcome.bindings.walk)
    throw Error("Missing disjoint passage");
  expect(added.outcome.revision).toBe(3);
  expect(added.outcome.bindings.area).not.toBe(area);
  expect(cold.read().entity(passage)).toBe(before.view.entity(passage));
  expect(
    cold
      .read()
      .relations(area, p.member, "out", undefined, 8)
      .map((r) => r.to),
  ).toEqual([passage]);
  expect(await restoreAccess(cold, signal, edition, added.outcome.bindings.walk)).toMatchObject({
    revision: 3,
    obligations: [p.support],
  });
  expect(cold.head().commandCursor).toBe(3);
}, 30000);
