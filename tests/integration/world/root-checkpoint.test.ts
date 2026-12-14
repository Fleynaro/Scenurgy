import { assert, expect, it } from "vitest";
import { canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { MutationGrant, Proposal, WorldGenesis } from "@scenurgy/world";

const id = (raw: string) => parseDurableId(raw, "");
const genesis: WorldGenesis = {
  world: id("world"),
  timeline: id("timeline"),
  seed: parseWorldSeed(0),
  catalog: "a".repeat(64),
  revision: 0,
  nextSequence: 1,
  writerEpoch: 1,
};

/** Admit a command whose cancellation changes the receipt prefix, not the event prefix. */
function claim(journal: WorldJournal, index: number) {
  const commandId = id("test:" + String(index));
  const command = { ...genesis, commandId, hash: "b".repeat(64) };
  const grant = {
    ...genesis,
    continuity: id("story"),
    genesisTypes: [],
    subjectGenesis: [],
    destroyIds: [],
    roles: [],
  };
  const admitted = journal.begin(command, grant);
  if (admitted.kind !== "Attempt") throw new Error("Expected one fresh attempt");
  return {
    attempt: admitted.attempt,
    finalize: (expected?: typeof admitted.attempt) =>
      journal.cancelCommand(command, { ...genesis, commandId, writerEpoch: 1 }, expected),
  };
}

it("captures both independent prefixes and refuses to erase an unresolved command or a fork", async () => {
  const journal = new WorldJournal(genesis);
  const before = journal.captureRootCheckpoint();
  const active = claim(journal, 1);
  expect(() => journal.captureRootCheckpoint()).toThrow("unresolved");
  // A retired attempt can be retried under its original command. It must not
  // become a fresh command merely because somebody requested a save.
  journal.cancel(active.attempt);
  expect(() => journal.captureRootCheckpoint()).toThrow("unresolved");
  active.finalize();
  const after = journal.captureRootCheckpoint();
  expect(after.head.revision).toBe(before.head.revision);
  expect(after.batches).toEqual(before.batches);
  expect(after.head.commandCursor).toBe(before.head.commandCursor + 1);
  expect(after.receipts).toHaveLength(1);
  expect(before.receipts).toHaveLength(0);
  expect(await canonicalHash(before)).not.toBe(await canonicalHash(after));
  expect(WorldJournal.recover(genesis, after).receipt(id("test:1"))?.kind).toBe("Cancelled");
  // Root-only encoding cannot faithfully represent a saved child suffix.
  expect(() => journal.fork(id("child")).captureRootCheckpoint()).toThrow("ancestry");
});

it("exports the complete supported prefix and never truncates the 101st receipt", () => {
  const journal = new WorldJournal(genesis);
  for (let index = 0; index < 100; index++) claim(journal, index).finalize();
  expect(journal.captureRootCheckpoint().receipts).toHaveLength(100);
  claim(journal, 100).finalize();
  expect(() => journal.captureRootCheckpoint()).toThrow("limit");
});

it("captures a larger authorized receipt prefix without weakening the default or the writer barrier", () => {
  const journal = new WorldJournal(genesis);
  expect(journal.captureRootCheckpoint(0).receipts).toEqual([]);
  for (const invalid of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY])
    expect(() => journal.captureRootCheckpoint(invalid)).toThrow("limit");
  for (let index = 0; index < 213; index++) claim(journal, index).finalize();
  const active = claim(journal, 213);
  expect(() => journal.captureRootCheckpoint(214)).toThrow("unresolved");
  active.finalize();
  expect(() => journal.captureRootCheckpoint(213)).toThrow("limit");
  expect(() => journal.captureRootCheckpoint()).toThrow("limit");
  const archive = journal.captureRootCheckpoint(214);
  expect(archive.batches).toHaveLength(0);
  expect(archive.receipts.map((r) => r.cursor)).toEqual(
    Array.from({ length: 214 }, (_, i) => i + 1),
  );
  const cold = WorldJournal.recover(genesis, structuredClone(archive));
  expect(cold.receipt(id("test:213"))?.kind).toBe("Cancelled");
  expect(cold.captureRootCheckpoint(214)).toEqual(archive);
  expect(() => cold.fork(id("child")).captureRootCheckpoint(214)).toThrow("ancestry");
});

it("never settles a replacement claim through an earlier exact attempt", () => {
  let duringCancellation: (() => void) | undefined;
  const journal = new WorldJournal(genesis, {
    instrumentation: {
      start(phase) {
        if (phase === "world.command.cancel") duringCancellation?.();
        return { finish: () => undefined };
      },
    },
  });
  const first = claim(journal, 9);
  let replacement: typeof first | undefined;
  duringCancellation = () => {
    duringCancellation = undefined;
    journal.cancel(first.attempt);
    replacement = claim(journal, 9);
  };
  // Even after an instrumented handoff, the writer detects the replacement
  // inside the synchronous barrier. Its revision, cursor, epoch and intent
  // are indistinguishable except for the new attempt token.
  expect(() => first.finalize(first.attempt)).toThrow("no longer owns");
  const next = replacement;
  if (!next) throw Error("The second attempt did not acquire the claim");
  expect(first.attempt.head).toBe(next.attempt.head);
  expect(first.attempt.intent).toEqual(next.attempt.intent);
  expect(() => next.finalize({ ...next.attempt })).toThrow("no longer owns");
  expect(journal.receipt(id("test:9"))).toBeUndefined();
  expect(() => journal.captureRootCheckpoint()).toThrow("unresolved");
  const terminal = next.finalize(next.attempt);
  expect(terminal).toMatchObject({ kind: "Cancelled", cursor: 1 });
  const checkpoint = journal.captureRootCheckpoint();
  expect(checkpoint.batches).toEqual([]);
  expect(WorldJournal.recover(genesis, checkpoint).receipt(id("test:9"))).toEqual(terminal);
});

/** @param journal - Active fixture writer. @param name - Fresh command label.
 * @param roles - Exact roles for this command. @param extra - Explicit test permissions.
 * @returns Its original opaque attempt, not a receipt or a recreated snapshot. */
async function admit(
  journal: WorldJournal,
  name: string,
  roles: readonly string[],
  extra: Partial<MutationGrant> = {},
) {
  const head = journal.head();
  const commandId = id("history:" + name);
  const intent = {
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId,
    hash: await canonicalHash([name, head.revision]),
    expectedRevision: head.revision,
  };
  const grant: MutationGrant = {
    world: head.world,
    timeline: head.timeline,
    continuity: id("history:story"),
    genesisTypes: ["frames:Object"],
    subjectGenesis: [],
    destroyIds: [],
    roles,
    ...extra,
  };
  const result = journal.begin(intent, grant);
  assert(result.kind === "Attempt");
  return result.attempt;
}

/** @param writer - Same authoritative journal receiving the attempt.
 * @param attempt - Exact preexisting claim. @param proposal - Already scoped test effects.
 * @returns The terminal committed receipt's original outcome. */
async function publish(
  writer: WorldJournal,
  attempt: Awaited<ReturnType<typeof admit>>,
  proposal: Proposal,
) {
  return writer.commit(await writer.prepare(attempt, proposal, () => true));
}

it("reopens the exact before and after of an admitted publication without lending its writer", async () => {
  const journal = new WorldJournal(genesis);
  const donor = id("base:donor"),
    recipient = id("base:recipient");
  const made = await publish(journal, await admit(journal, "donor", ["donor"]), {
    bindings: { donor },
    events: [{ kind: "Entity.Genesis", entity: { id: donor, types: ["frames:Object"] } }],
  });
  expect(made.revision).toBe(1);
  const edge = { from: donor, to: recipient, relation: "frames:supports" };
  const joined = await admit(journal, "joint", ["donor", "recipient"], {
    relationWrites: [edge],
  });
  expect(joined.head.commandCursor).toBe(1);

  // These settle during the same still-active logical revision. They must
  // survive in the actual before-publication prefix, not be deduced from its
  // event count or confused with the earlier prepare/admission snapshot.
  const observed = await publish(journal, await admit(journal, "reuse", ["donor"]), {
    bindings: { donor },
    events: [],
  });
  const cancelled = claim(journal, 400).finalize();
  expect(cancelled.cursor).toBe(3);
  expect(observed.revision).toBe(1);
  await publish(journal, joined, {
    bindings: { donor, recipient },
    events: [
      { kind: "Entity.Genesis", entity: { id: recipient, types: ["frames:Object"] } },
      { kind: "Relation.Add", edge },
    ],
  });
  const batch = journal.batchAtRevision(2);
  assert(batch);

  const nextLock = "e".repeat(64);
  await publish(
    journal,
    await admit(journal, "update", [], {
      catalogTransition: { previous: genesis.catalog, next: nextLock },
    }),
    {
      bindings: {},
      events: [
        { kind: "Catalog.Update", transition: { previous: genesis.catalog, next: nextLock } },
      ],
    },
  );
  const transition = journal.batchAtRevision(3);
  assert(transition);
  await publish(journal, await admit(journal, "destroy", [], { destroyIds: [donor] }), {
    bindings: {},
    events: [{ kind: "Entity.Destroy", entity: donor }],
  });
  journal.acquireWriter();

  const archived = journal.captureRootCheckpoint();
  const ready = WorldJournal.recover(genesis, structuredClone(archived));
  const fork = ready.fork(id("read:continuation"));
  for (const source of [journal, ready, fork]) {
    const original = source.batchAtRevision(2);
    assert(original);
    const before = source.readPublicationBoundary(original, "before", 3);
    const after = source.readPublicationBoundary(original, "after", 4);
    assert(before && after);
    expect(before.batch).toBe(original);
    expect(before.receipt).toMatchObject({ cursor: 4, admission: { normalizerVersion: 1 } });
    expect(before.source.head()).toMatchObject({
      revision: 1,
      commandCursor: 3,
      nextSequence: original.firstSequence,
      catalog: genesis.catalog,
      timeline: genesis.timeline,
      writerEpoch: original.writerEpoch,
    });
    expect(before.source.read().entity(donor)?.status).toBe("live");
    expect(before.source.read().entity(recipient)).toBeUndefined();
    expect(before.source.read().relations(donor, edge.relation, "out", undefined, 2)).toEqual([]);
    expect(before.source.receipt(cancelled.outcome.commandId)).toEqual(cancelled);
    expect(before.source.receipt(observed.commandId)?.outcome).toEqual(observed);
    expect(before.source.receipt(joined.intent.commandId)).toBeUndefined();
    expect(after.source.head()).toMatchObject({ revision: 2, commandCursor: 4 });
    expect(after.source.read().relations(donor, edge.relation, "out", undefined, 2)).toEqual([
      edge,
    ]);
    expect(after.source.read().entity(recipient)?.status).toBe("live");
    expect(after.source.receipt(joined.intent.commandId)).toEqual(before.receipt);
    expect("begin" in before.source || "fork" in after.source || "prepare" in after.source).toBe(
      false,
    );
    expect(Object.isFrozen(before.source)).toBe(true);
    expect(source.readPublicationBoundary(structuredClone(original), "before")).toBeUndefined();
    expect(() => source.readPublicationBoundary(original, "before", 2)).toThrow("receipt limit");
  }

  expect(journal.readPublicationBoundary(transition, "before")?.source.head().catalog).toBe(
    genesis.catalog,
  );
  expect(journal.readPublicationBoundary(transition, "after")?.source.head().catalog).toBe(
    nextLock,
  );
  expect(ready.read().entity(donor)?.status).toBe("destroyed");
  expect(journal.captureRootCheckpoint()).toEqual(archived);
  const legacy = WorldJournal.replay(genesis, archived.batches, archived.head.writerEpoch);
  const eventOnly = legacy.batchAtRevision(2);
  assert(eventOnly);
  expect(legacy.readPublicationBoundary(eventOnly, "before")).toBeUndefined();

  const childOnly = id("child:unrelated");
  const child = await publish(fork, await admit(fork, "child", ["own"]), {
    bindings: { own: childOnly },
    events: [{ kind: "Entity.Genesis", entity: { id: childOnly, types: ["frames:Object"] } }],
  });
  const childBatch = fork.batchAtRevision(child.revision);
  assert(childBatch);
  expect(fork.admittedBatch(childBatch)?.outcome).toEqual(child);
  // The root implementation deliberately cannot flatten child-owned history.
  expect(fork.readPublicationBoundary(childBatch, "before")).toBeUndefined();
}, 8_000);

it("settles a single-use stale claim only under the same token and writer", async () => {
  const journal = new WorldJournal(genesis);
  const source = claim(journal, 70);
  const grant = { ...genesis, commandId: source.attempt.intent.commandId };
  journal.cancel(source.attempt);
  const replacement = claim(journal, 70);
  expect(journal.settleUnpublished(source.attempt, grant)).toBeUndefined();
  const next = await admit(journal, "advance", ["made"]);
  const owner = id("fixture:competingWinner");
  await publish(journal, next, {
    bindings: { made: owner },
    events: [{ kind: "Entity.Genesis", entity: { id: owner, types: ["frames:Object"] } }],
  });
  expect(journal.settleUnpublished(replacement.attempt, grant)).toMatchObject({
    kind: "Cancelled",
    cursor: 2,
    outcome: { revision: 1 },
  });
  expect(journal.captureRootCheckpoint().batches).toHaveLength(1);
  const retired = claim(journal, 71);
  const commandId = retired.attempt.intent.commandId;
  const epoch = journal.acquireWriter();
  expect(journal.settleUnpublished(retired.attempt, { ...grant, commandId })).toBeUndefined();
  expect(journal.receipt(commandId)).toBeUndefined();
  expect(
    journal.cancelCommand(retired.attempt.intent, { ...grant, commandId, writerEpoch: epoch }).kind,
  ).toBe("Cancelled");
  expect(journal.captureRootCheckpoint().receipts).toHaveLength(3);
});
