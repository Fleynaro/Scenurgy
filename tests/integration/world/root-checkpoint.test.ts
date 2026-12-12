import { expect, it } from "vitest";
import { canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { WorldGenesis } from "@scenurgy/world";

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
