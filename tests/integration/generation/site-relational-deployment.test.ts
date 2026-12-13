import { assert, expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  countedRelationalSourceSitePack,
  installSiteProviders,
  relationalSourceSitePack,
  retainedSourceSiteCore,
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
  siteLayoutCapability,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { installation } from "../../../apps/client/composition/installed-packs";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";

type Contribution = SiteProviderPack | readonly SiteProviderPack[];
const providers = Object.values(
  import.meta.glob<Contribution>("../../../asset-packs/*/site-stock.ts", { import: "default" }),
);
const signal = new AbortController().signal;

it("refuses the extra counted source at the actual Standard package limit without a write", async () => {
  const [groups, programs, active, host] = await Promise.all([
    Promise.all(providers.map((load) => load())),
    installation.semantics(siteContext.setting),
    bundledSite(),
    installedWorldGeneration(),
  ]);
  const declarations = groups.flat();
  expect(declarations).toHaveLength(32);
  expect(programs).toHaveLength(0);
  expect(active.stock.hasMeasurements).toBe(false);
  expect(active.stock.hasMeasuredRules).toBe(false);
  expect(active.stock.hasMeasuredPairRules).toBe(false);
  expect(active.metadata.packPin(relationalSourceSitePack.namespace)).toBeUndefined();
  const reordered = await installSiteProviders([...declarations].reverse(), programs);
  expect(reordered.metadata.lock).toBe(active.metadata.lock);
  expect(reordered.pin).toEqual(active.pin);

  const root = {
    world: parseDurableId("ordinary:counted-source-audit", ""),
    timeline: parseDurableId("ordinary:counted-source-audit-live", ""),
    catalog: active.metadata.lock,
    seed: parseWorldSeed(17413),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const request = siteDraft(root, {
    cellSize: 2,
    size: 16,
    style: { period: 0.4, richness: 0.6, hue: 43 },
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    samples: [],
    links: [],
    items: [
      { id: "stall", form: "stall", pin: [4, 7] },
      { id: "lamp", form: "lamp", pin: [4, 10] },
    ],
  });
  const outcome = await host.handle(journal, canonicalJson(request), signal);
  expect(outcome).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  const before = journal.snapshot();
  const saved = journal.captureRootCheckpoint();
  for (const edition of [relationalSourceSitePack, countedRelationalSourceSitePack]) {
    await expect(installSiteProviders([...declarations, edition], programs)).rejects.toMatchObject({
      code: "BudgetExceeded",
      path: "/site/installation",
      message:
        "Site needs 33 linked packages (33 stock extensions and 0 semantic programs); the limit is 32.",
    });
  }
  expect(journal.read()).toBe(before.view);
  expect(journal.head()).toBe(before.head);
  expect(journal.captureRootCheckpoint()).toEqual(saved);
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const old = await restoreSite(cold, undefined, reordered);
  expect(old.edges).toEqual([]);
  expect(cold.captureRootCheckpoint()).toEqual(saved);

  // Standard currently has a real occupied write boundary. Genesis-only
  // source activation must not silently remove this sparse appendix route.
  const [terrain] = cold.read().byType("site:Surface", undefined, 2);
  assert(terrain);
  const beforeAssets = cold.read().occupancy(siteFrame, 10).assets;
  const append = {
    ...request,
    commandId: "ordinary:activate-stall-light",
    expectedRevision: 1,
    shapes: {},
    entities: [
      { id: "surface", type: "site:Surface", reuse: "existing-only", worldRef: terrain.id },
      { id: "tenant", type: "site:Stall", reuse: "existing-only", worldRef: "site:stall" },
      { id: "source", type: "site:Lamp", reuse: "existing-only", worldRef: "site:lamp" },
    ],
    constraints: [
      author.require(
        "read-only-membership",
        "site:servedBy",
        author.ref("tenant"),
        author.ref("source"),
      ),
      author.require("light-use", "site:use.light", author.ref("source")),
    ],
  };
  const added = await host.handle(cold, canonicalJson(append), signal);
  expect(added, canonicalJson(added)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2, bindings: { tenant: "site:stall", source: "site:lamp" } },
  });
  const newBatch = cold.batchAtRevision(2);
  expect(newBatch?.events.map(({ kind }) => kind).sort()).toEqual([
    "Constraint.Append",
    "Relation.Add",
  ]);
  const after = cold.captureRootCheckpoint();
  expect(after.batches[0]).toEqual(saved.batches[0]);
  const reopened = WorldJournal.recover(root, structuredClone(after));
  const exactReader = await siteForLock(reopened.head().catalog);
  expect(exactReader.metadata.lock).toBe(active.metadata.lock);
  const restored = await restoreSite(reopened, undefined, exactReader);
  expect(restored.edges).toEqual([
    { from: "site:stall", relation: "site:servedBy", to: "site:lamp" },
  ]);
  expect(restored.plan).toEqual(old.plan);
  expect(reopened.read().occupancy(siteFrame, 10).assets).toEqual(beforeAssets);
  expect(reopened.captureRootCheckpoint()).toEqual(after);
}, 15_000);

it("links the successor core with all existing Standard slots and no default registration", async () => {
  const [declared, programs, active] = await Promise.all([
    Promise.all(providers.map((load) => load())),
    installation.semantics(siteContext.setting),
    bundledSite(),
  ]);
  const packs = declared.flat();
  expect(packs.length + programs.length).toBe(32);
  const staged = await installSiteProviders(packs, programs, retainedSourceSiteCore);
  const exact = await installSiteProviders([...packs].reverse(), programs, retainedSourceSiteCore);
  expect(staged.metadata.lock).toBe(exact.metadata.lock);
  expect(staged.pin.version).toMatch(/^1\.5\.0-/u);
  expect(staged.metadata.lock).not.toBe(active.metadata.lock);
  expect(staged.metadata.packPin(relationalSourceSitePack.namespace)).toBeUndefined();
  expect(staged.stock.rows).toEqual(active.stock.rows);
  expect((await bundledSite()).metadata.lock).toBe(active.metadata.lock);
  await expect(siteForLock(staged.metadata.lock)).rejects.toThrow("Unlinked site packet edition");
  await expect(
    installSiteProviders(packs, programs, { ...retainedSourceSiteCore }),
  ).rejects.toThrow("An exact compiled Site core is required");

  const root = {
    world: parseDurableId("ordinary:successor-source-audit", ""),
    timeline: parseDurableId("ordinary:successor-source-audit-live", ""),
    catalog: staged.metadata.lock,
    seed: parseWorldSeed(17413),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    cellSize: 2,
    size: 16,
    style: { period: 0.4, richness: 0.6, hue: 43 },
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    samples: [],
    links: [],
    items: [{ id: "lamp", form: "lamp", pin: [4, 10] }],
  });
  const byExplicitLink = await installedWorldGeneration({}, [siteLayoutCapability(staged)]);
  const result = await byExplicitLink.handle(journal, canonicalJson(draft), signal);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const snapshot = journal.captureRootCheckpoint();
  const reopened = WorldJournal.recover(root, structuredClone(snapshot));
  const cold = await restoreSite(reopened, undefined, exact);
  expect(cold.plan.placed).toMatchObject([{ id: "lamp", at: [4, 10], form: "lamp" }]);
  expect(reopened.captureRootCheckpoint()).toEqual(snapshot);
}, 15_000);
