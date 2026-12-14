import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import {
  installedSite,
  restoreSite,
  siteDraft,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;
const field = {
  size: 14,
  cellSize: 2,
  style: { period: 0.45, richness: 0.6, hue: 73 },
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  links: [],
} as const;

/** @returns A published site, two independently pinned bodies and the ordinary installed
 * dispatcher. Both bodies start idle, so any new service or active use has to survive replay. */
async function occupiedSite(size: number = field.size) {
  const root = {
    world: parseDurableId("ledger:world", ""),
    timeline: parseDurableId("ledger:root", ""),
    seed: parseWorldSeed(177),
    catalog: (await installedSite()).metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(root);
  const host = await installedWorldGeneration();
  const draft = siteDraft(root, {
    ...field,
    size,
    items: [
      { id: "canopy", form: "stall", pin: [4, 7] },
      { id: "beacon", form: "lamp", pin: [4, 10] },
    ],
  });
  const first = await host.handle(journal, canonicalJson(draft), signal);
  if (first.kind !== "Committed") throw Error(canonicalJson(first));
  const [ground] = journal.read().byType("site:Surface", undefined, 2);
  if (!ground) throw Error("Initial survey did not publish a surface");
  const existing: GenerationDraft = {
    ...draft,
    entities: [
      { id: "survey", type: "site:Surface", reuse: "existing-only", worldRef: ground.id },
      { id: "supply", type: "site:Lamp", reuse: "existing-only", worldRef: "site:beacon" },
      { id: "tenant", type: "site:Stall", reuse: "existing-only", worldRef: "site:canopy" },
    ],
    constraints: [],
    shapes: {},
  };
  return { root, journal, host, existing };
}

it("records an occupied use and its service in one revision and acknowledges a later observation without another batch", async () => {
  const { root, host, journal, existing } = await occupiedSite();
  const initial = await restoreSite(journal);
  const assets = journal.read().occupancy(siteFrame, 100).assets;
  expect(initial.edges).toEqual([]);
  expect(initial.decisions.find((d) => d.id === "beacon")?.uses).toEqual([]);
  const request = {
    ...existing,
    commandId: "ledger:activate",
    constraints: [
      author.require("service", "site:servedBy", author.ref("tenant"), author.ref("supply")),
      author.require("activate", "site:use.light", author.ref("supply")),
    ],
  };
  const result = await host.handle(journal, canonicalJson(request), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  expect(result.outcome.bindings).toMatchObject({ tenant: "site:canopy", supply: "site:beacon" });
  const edge = { from: "site:canopy", relation: "site:servedBy", to: "site:beacon" };
  const events = journal.batchAtRevision(2)?.events ?? [];
  expect(events.map((event) => event.kind).sort()).toEqual(["Constraint.Append", "Relation.Add"]);
  expect(events).toContainEqual({ kind: "Relation.Add", edge });
  expect(journal.head()).toMatchObject({ revision: 2, commandCursor: 2 });

  const checkpoint = journal.captureRootCheckpoint();
  // Keep all logical owners and relations intact, changing only the canonical appendix
  // digest. A reader that used only the final poses or relations would accept this save.
  const corrupted = {
    ...checkpoint,
    batches: checkpoint.batches.map((batch) => ({
      ...batch,
      events: batch.events.map((event) =>
        event.kind === "Constraint.Append"
          ? { ...event, constraint: { ...event.constraint, digest: "a".repeat(64) } }
          : event,
      ),
    })),
  };
  await expect(restoreSite(WorldJournal.recover(root, corrupted))).rejects.toThrow(
    "Site readback failed",
  );
  const cold = WorldJournal.recover(root, structuredClone(checkpoint));
  const restored = await restoreSite(cold);
  expect(restored.edges).toEqual([edge]);
  expect(restored.decisions.find((d) => d.id === "beacon")?.uses).toContain("site:Light");
  expect(restored.plan).toEqual(initial.plan);
  expect(cold.read().occupancy(siteFrame, 100).assets).toEqual(assets);

  const observed = { ...request, commandId: "ledger:observe" };
  const second = await host.handle(cold, canonicalJson(observed), signal);
  if (second.kind !== "Committed") throw Error(canonicalJson(second));
  expect(second.outcome.bindings).toEqual(result.outcome.bindings);
  expect(cold.head()).toMatchObject({ revision: 2, commandCursor: 3 });
  expect(cold.batches(undefined, 10)).toEqual(checkpoint.batches);
  const acknowledged = cold.captureRootCheckpoint();
  const reopened = WorldJournal.recover(root, structuredClone(acknowledged));
  for (const [command, outcome] of [
    [request, result.outcome],
    [observed, second.outcome],
  ] as const) {
    expect(await host.handle(reopened, canonicalJson(command), signal)).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Committed", outcome },
    });
  }
  expect(reopened.captureRootCheckpoint()).toEqual(acknowledged);
  expect(await restoreSite(reopened)).toEqual(restored);
});

it("recovers an occupied type ceiling before checking a later construction that would exceed it", async () => {
  const { root, host, journal, existing } = await occupiedSite();
  const assets = journal.read().occupancy(siteFrame, 100).assets;
  const uncapped = WorldJournal.recover(root, journal.captureRootCheckpoint());
  const ceiling = {
    ...existing,
    commandId: "ledger:ceiling",
    constraints: [author.require("keepOne", "site:limit", "light", 1)],
  };
  expect(await host.handle(journal, canonicalJson(ceiling), signal)).toMatchObject({
    kind: "Committed",
  });
  expect(journal.batchAtRevision(2)?.events.map((event) => event.kind)).toEqual([
    "Constraint.Append",
  ]);
  const saved = journal.captureRootCheckpoint();
  for (const retag of [{ owner: parseDurableId("site:beacon", "") }, { type: "other:Scope" }]) {
    const corrupted = {
      ...saved,
      batches: saved.batches.map((batch) => ({
        ...batch,
        events: batch.events.map((event) =>
          event.kind === "Constraint.Append"
            ? { ...event, constraint: { ...event.constraint, ...retag } }
            : event,
        ),
      })),
    };
    await expect(restoreSite(WorldJournal.recover(root, corrupted))).rejects.toThrow(
      "Misdirected site appendix",
    );
  }
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const { request } = await restoreSite(cold);
  expect(request.typeLimits).toContainEqual({ type: "site:Light", max: 1 });
  const before = cold.head();
  const more = siteDraft(root, {
    ...field,
    items: [{ id: "another", form: "lamp", pin: [10, 3] }],
  });
  // Exactly the same free, pinned site accepts this lamp before the ceiling is installed.
  const addition = canonicalJson({ ...more, commandId: "ledger:excess" });
  expect(await host.handle(uncapped, addition, signal)).toMatchObject({
    kind: "Committed",
    outcome: { bindings: { another: "site:another" } },
  });
  const refusal = await host.handle(cold, addition, signal);
  expect(refusal.kind).toBe("Unresolved");
  expect(cold.head()).toEqual(before);
  expect(cold.batchAtRevision(3)).toBeUndefined();
  expect(cold.read().occupancy(siteFrame, 100).assets).toEqual(assets);
});

// Six complete command transactions plus cold reconstruction on the largest supported grid.
// Keep the full archive and all five decisions under coverage, including on a shared runner.
it("keeps five later ceilings inside the original browser archive hash budget on 48 by 48 terrain", async () => {
  const { root, host, journal, existing } = await occupiedSite(48);
  for (let max = 5; max > 0; max--) {
    const request = {
      ...existing,
      commandId: "ledger:max." + String(max),
      constraints: [author.require("keep", "site:limit", "light", max)],
    };
    expect(await host.handle(journal, canonicalJson(request), signal)).toMatchObject({
      kind: "Committed",
    });
  }
  const checkpoint = journal.captureRootCheckpoint();
  expect(checkpoint.batches).toHaveLength(6);
  // The actual store hashes this exact envelope before opening its IndexedDB transaction.
  // Duplicating all 2304 cells per command would exceed the 100,000-node wire budget.
  await expect(
    canonicalHash({ format: "scenurgy.root-checkpoint.v1", checkpoint }),
  ).resolves.toMatch(/^[a-f0-9]{64}$/u);
  const cold = await restoreSite(WorldJournal.recover(root, structuredClone(checkpoint)));
  expect(cold.plan.tiles).toHaveLength(2304);
  expect(cold.request.typeLimits?.map((x) => x.max)).toEqual([5, 4, 3, 2, 1]);
}, 30_000);
