import { author, canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { accessPolicyIds } from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { accessContext } from "@scenurgy/settlement-pack/specialists/access/evidence";
import {
  accessDraft,
  installedAccess,
  restoreAccess,
} from "@scenurgy/settlement-pack/specialists/access/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;

/** @returns A fresh root and an ordinary World.Generate request crossing observed water. */
async function crossing() {
  const { catalog } = await installedAccess();
  const initial = {
    catalog,
    world: parseDurableId("test:access-lifecycle", ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(41017),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(initial);
  return {
    initial,
    journal,
    draft: accessDraft(journal.head(), [2, -8, 30], [30, 16, 34]),
    entry: await installedWorldGeneration(),
  };
}

it("reports an oversized admitted hard-goal set before publishing any geometry", async () => {
  const { draft, entry, journal } = await crossing();
  const constraints = Array.from({ length: 63 }, (_, i) =>
    author.require("scope" + String(i), accessPolicyIds.support, author.ref("passage")),
  );
  expect(await entry.handle(journal, { ...draft, constraints }, signal)).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
  expect(journal.batches(undefined, 8)).toEqual([]);
  expect(
    await entry.handle(
      journal,
      { ...draft, commandId: "test:within-budget", constraints: constraints.slice(0, 62) },
      signal,
    ),
  ).toMatchObject({ kind: "Committed" });
});

it.each(["area", "passage"] as const)(
  "keeps the crossing witness historical when the %s is destroyed",
  async (role) => {
    const { draft, entry, initial, journal } = await crossing();
    const built = await entry.handle(journal, draft, signal);
    if (built.kind !== "Committed") throw Error("Expected measured crossing");
    const id = built.outcome.bindings[role];
    if (!id) throw Error("Missing committed role");
    const { world, timeline, catalog, revision } = journal.head();
    const remove = journal.begin(
      {
        world,
        timeline,
        catalog,
        commandId: parseDurableId("test:retire", ""),
        expectedRevision: revision,
        hash: await canonicalHash({ role, id }),
      },
      {
        world,
        timeline,
        continuity: accessContext.continuity,
        roles: [],
        genesisTypes: [],
        destroyIds: [id],
        subjectGenesis: [],
      },
    );
    if (remove.kind !== "Attempt") throw Error("Expected authorized removal");
    journal.commit(
      await journal.prepare(
        remove.attempt,
        { events: [{ kind: "Entity.Destroy", entity: id }], bindings: {} },
        (candidate) => candidate.after.entity(id)?.status === "destroyed",
      ),
    );
    const cold = WorldJournal.recover(initial, {
      head: journal.head(),
      batches: journal.batches(undefined, 8),
      receipts: journal.commandReceipts(undefined, 8),
    });
    expect(await restoreAccess(cold, signal)).toBeUndefined();
    expect(cold.head()).toMatchObject({ revision: 2, commandCursor: 2 });
  },
);
