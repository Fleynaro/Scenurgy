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
    finalize: () => journal.cancelCommand(command, { ...genesis, commandId, writerEpoch: 1 }),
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
