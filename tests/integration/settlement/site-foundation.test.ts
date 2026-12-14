import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  installedSite,
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { placeForeignBody } from "../generation/occupied-fixture";

const signal = new AbortController().signal;

/** @param seed - Varies both placement and physical detail.
 * @param x - Foreign foundation's west edge in the shared metre frame.
 * @returns A live writer with unrelated history and a request for its first local surface. */
async function prior(seed: number, x: number) {
  const kit = await installedSite();
  const head = {
    world: parseDurableId("origin:world", ""),
    timeline: parseDurableId("origin:timeline", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(seed),
  };
  const journal = new WorldJournal(head);
  const foreign = parseDurableId("outside:survey", "");
  await placeForeignBody(journal, siteContext.continuity, foreign, siteFrame, [x, 0, 3], [3, 4, 2]);
  const input = siteDraft(head, {
    size: 12,
    cellSize: 2,
    style: { period: 0.54, hue: 72, richness: 0.34 },
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    samples: [],
    links: [],
    items: [{ id: "station", form: "tower", pin: [7, 8] }],
  });
  return { head, journal, foreign, command: canonicalJson(input) };
}

it.each([53, 211, 831])(
  "resolves a survey by its actual publication after unrelated history at seed %i",
  async (seed) => {
    // Exact boundary contact has no reserved area in common with the 24 m survey.
    const { head, journal, foreign, command } = await prior(seed, 24);
    const previous = journal.read().asset(foreign);
    const accepted = await (await siteGeneration(journal)).handle(command, signal);
    if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
    expect(accepted.outcome.revision).toBe(2);
    const cold = WorldJournal.recover(head, journal.captureRootCheckpoint());
    expect(cold.read().asset(foreign)).toEqual(previous);
    const site = await restoreSite(cold);
    expect(site.plan.placed).toMatchObject([{ id: "station", at: [7, 8] }]);
    expect(await (await siteGeneration(cold)).handle(command, signal)).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Committed", outcome: accepted.outcome },
    });
    expect(cold.head().revision).toBe(2);
  },
);

it("refuses to lay a new terrain surface across an existing independently owned structure", async () => {
  // The tower itself would fit. The proposed terrain extends into a foreign
  // foundation, so checking only the stock centre would allow a silent overlap.
  const { journal, command } = await prior(87, 23.99);
  const saved = journal.captureRootCheckpoint();
  const answer = await (await siteGeneration(journal)).handle(command, signal);
  expect(answer).toMatchObject({ kind: "Unresolved" });
  expect(journal.head().revision).toBe(1);
  expect(journal.batches(undefined, 3)).toEqual(saved.batches);
});
