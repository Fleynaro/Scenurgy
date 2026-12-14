import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  installedSite,
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { placeForeignBody, placeRemoteClaims } from "../generation/occupied-fixture";

const signal = new AbortController().signal;
const id = (key: string) => parseDurableId(key, "");

/** Open a World and construct public commands for a flat 12-cell survey. */
async function emptyWorld() {
  const root = {
    world: id("budget:world"),
    timeline: id("budget:timeline"),
    seed: parseWorldSeed(79),
    catalog: (await installedSite()).metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal);
  const draft = (command: string, items: SiteSketch["items"] = []): GenerationDraft => ({
    ...siteDraft(root, {
      size: 12,
      cellSize: 2,
      style: { period: 0.65, hue: 137, richness: 0.53 },
      relief: 0,
      rivers: 0,
      lakes: 0,
      vegetation: 0,
      items,
      links: [],
      samples: [],
    }),
    commandId: "budget:" + command,
  });
  return { root, host, journal, draft };
}

/** Commit the site's surface and any initial owners. */
async function survey(items: SiteSketch["items"] = []) {
  const session = await emptyWorld();
  expect(
    (await session.host.handle(canonicalJson(session.draft("start", items)), signal)).kind,
  ).toBe("Committed");
  return session;
}

const pebble = { id: "pebble", form: "rock", pin: [3, 8] } as const;

it("counts the first surface against reservations that predate the site", async () => {
  const { root, host, journal, draft } = await emptyWorld();
  await placeRemoteClaims(journal, siteContext.continuity, siteFrame, 99);
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  const before = journal.snapshot();
  expect(
    await host.handle(canonicalJson(draft("foundation-and-rock", [pebble])), signal),
  ).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(journal.snapshot()).toEqual(before);
  const foundation = await (
    await siteGeneration(cold)
  ).handle(canonicalJson(draft("foundation")), signal);
  expect(foundation.kind).toBe("Committed");
  expect(cold.head().revision).toBe(2);
  expect(
    (await restoreSite(WorldJournal.recover(root, cold.captureRootCheckpoint()))).plan.placed,
  ).toEqual([]);
});

it("keeps a surface with 99 foreign claims readable and permits a receipt at the frame limit", async () => {
  const { root, host, journal, draft } = await survey();
  await placeRemoteClaims(journal, siteContext.continuity, siteFrame, 99);
  const original = await restoreSite(journal);
  const observed = await host.handle(canonicalJson(draft("observe")), signal);
  expect(observed.kind).toBe("Committed");
  expect(journal.head()).toMatchObject({ revision: 2, commandCursor: 3 });

  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  const before = cold.snapshot();
  const result = await (
    await siteGeneration(cold)
  ).handle(canonicalJson(draft("add", [pebble])), signal);
  expect(result).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(cold.snapshot()).toEqual(before);
  expect(cold.receipt(id("budget:add"))).toBeUndefined();
  expect(await restoreSite(cold)).toEqual(original);
});

it("charges every new body against the shared frame page and accepts the exact fit", async () => {
  const { root, host, journal, draft } = await survey();
  await placeRemoteClaims(journal, siteContext.continuity, siteFrame, 97);
  await placeForeignBody(
    journal,
    siteContext.continuity,
    id("other:marker"),
    siteFrame,
    [900, 0, 0],
    [1, 1, 1],
  );
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  const before = journal.snapshot();
  const two = draft("two", [pebble, { id: "lamp", form: "lamp", pin: [8, 4] }]);
  expect(await host.handle(canonicalJson(two), signal)).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(journal.snapshot()).toEqual(before);

  const one = await (
    await siteGeneration(cold)
  ).handle(canonicalJson(draft("one", [pebble])), signal);
  expect(one.kind).toBe("Committed");
  const recovered = WorldJournal.recover(root, cold.captureRootCheckpoint());
  const { assets, reservations } = recovered.read().occupancy(siteFrame, 100);
  expect(assets.length + reservations.length).toBe(100);
  expect((await restoreSite(recovered)).plan.placed.map((p) => p.id)).toEqual(["pebble"]);
});

it("admits the hundredth domain batch, then permits receipts and refuses both relation and asset events", async () => {
  const { root, host, journal, draft } = await survey([
    { id: "stall", form: "stall", pin: [2, 4] },
    { id: "first", form: "lamp", pin: [5, 4] },
    { id: "second", form: "lamp", pin: [2, 7] },
  ]);
  // Each unrelated construction advances the World revision without occupying the site frame.
  for (let n = 1; n < 99; n++)
    await placeForeignBody(
      journal,
      siteContext.continuity,
      id("other:body." + String(n)),
      id("other:frame"),
      [n * 2, 0, 0],
      [1, 1, 1],
    );
  expect(journal.head().revision).toBe(99);
  const connect = (command: string, lamp: string): GenerationDraft => {
    const base = draft(command);
    return {
      ...base,
      entities: [
        { id: "booth", type: "site:Stall", reuse: "existing-only", worldRef: "site:stall" },
        { id: "light", type: "site:Lamp", reuse: "existing-only", worldRef: "site:" + lamp },
      ],
      constraints: [
        ...base.constraints,
        author.require("service", "site:servedBy", author.ref("booth"), author.ref("light")),
      ],
    };
  };
  expect((await host.handle(canonicalJson(connect("connect", "first")), signal)).kind).toBe(
    "Committed",
  );
  expect(journal.batchAtRevision(100)?.events).toEqual([
    {
      kind: "Relation.Add",
      edge: { from: "site:stall", relation: "site:servedBy", to: "site:first" },
    },
  ]);

  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, saved);
  const restored = await restoreSite(cold);
  const reopened = await siteGeneration(cold);
  const before = cold.snapshot();
  for (const proposal of [connect("second-service", "second"), draft("new-rock", [pebble])]) {
    expect(await reopened.handle(canonicalJson(proposal), signal)).toMatchObject({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(cold.snapshot()).toEqual(before);
  }
  const receipt = await reopened.handle(canonicalJson(connect("observe-service", "first")), signal);
  expect(receipt.kind).toBe("Committed");
  expect(cold.head()).toMatchObject({ revision: 100, commandCursor: 101 });
  expect(cold.batchAtRevision(101)).toBeUndefined();
  const afterReceipt = WorldJournal.recover(root, {
    head: cold.head(),
    batches: saved.batches,
    receipts: [...saved.receipts, ...cold.commandReceipts(100, 1)],
  });
  expect(await restoreSite(afterReceipt)).toEqual(restored);
  // Exercise the real save boundary as well as the independently assembled oracle.
  // A larger host allowance must preserve both prefixes verbatim.
  // The two refused identities are still retryable. A larger archive grant
  // cannot silently discard either claim. Produce the same terminal history
  // on a quiescent writer before requesting its extended save.
  expect(() => cold.captureRootCheckpoint(101)).toThrow("unresolved");
  const quiet = WorldJournal.recover(root, saved);
  const observed = await (await siteGeneration(quiet)).handle(
    canonicalJson(connect("observe-service", "first")),
    signal,
  );
  expect(observed).toEqual(receipt);
  const archive = quiet.captureRootCheckpoint(101);
  expect(archive.batches).toEqual(saved.batches);
  expect(archive.receipts).toEqual([...saved.receipts, ...cold.commandReceipts(100, 1)]);
  expect(await restoreSite(WorldJournal.recover(root, archive))).toEqual(restored);
});
