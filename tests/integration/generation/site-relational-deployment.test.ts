import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import {
  countedRelationalSourceSitePack,
  countedRetainedSourceSiteCore,
  disjointSignedRetainedSourceSiteCore,
  installSiteProviders,
  regionalContinuationSitePack,
  regionalSitePack,
  relationalSourceSitePack,
  restoreSite,
  signedRetainedSourceSiteCore,
  siteAuthority,
  siteContext,
  siteDraft,
  siteFrame,
  siteLayoutCapability,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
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
  const staged = await installSiteProviders(packs, programs, countedRetainedSourceSiteCore);
  const exact = await installSiteProviders(
    [...packs].reverse(),
    programs,
    countedRetainedSourceSiteCore,
  );
  expect(staged.metadata.lock).toBe(exact.metadata.lock);
  expect(staged.pin.version).toMatch(/^1\.6\.0-/u);
  expect(staged.metadata.lock).not.toBe(active.metadata.lock);
  expect(staged.metadata.packPin(relationalSourceSitePack.namespace)).toBeUndefined();
  expect(staged.stock.rows).toEqual(active.stock.rows);
  expect((await bundledSite()).metadata.lock).toBe(active.metadata.lock);
  await expect(siteForLock(staged.metadata.lock)).rejects.toThrow("Unlinked site packet edition");
  await expect(
    installSiteProviders(packs, programs, { ...countedRetainedSourceSiteCore }),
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
    items: [{ id: "lamps", form: "lamp", amount: [2, 2] }],
  });
  const byExplicitLink = await installedWorldGeneration({}, [siteLayoutCapability(staged)]);
  const result = await byExplicitLink.handle(journal, canonicalJson(draft), signal);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const snapshot = journal.captureRootCheckpoint();
  const reopened = WorldJournal.recover(root, structuredClone(snapshot));
  const cold = await restoreSite(reopened, undefined, exact);
  expect(cold.plan.placed.map(({ form }) => form)).toEqual(["lamp", "lamp"]);
  expect(cold.request.populations?.[0]?.ids).toEqual(["lamps", "population.1"]);
  expect(reopened.captureRootCheckpoint()).toEqual(snapshot);
}, 15_000);

it.each([
  countedRetainedSourceSiteCore,
  signedRetainedSourceSiteCore,
  disjointSignedRetainedSourceSiteCore,
])(
  "never turns a successor into a signed future reader ($version)",
  async (edition) => {
    const sitePacks = [siteBuildings, regionalSitePack, regionalContinuationSitePack];
    const counted = await installSiteProviders(sitePacks, [], edition);
    const root = {
      world: parseDurableId("ordinary:counted-signed-audit", ""),
      timeline: parseDurableId("ordinary:counted-signed-audit-live", ""),
      catalog: counted.metadata.lock,
      seed: parseWorldSeed(472913),
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
    };
    const draft = siteDraft(root, {
      cellSize: 4.5,
      size: 24,
      style: { period: 0.27, richness: 0.45, hue: 48 },
      relief: 0,
      vegetation: 0,
      lakes: 0,
      rivers: 0,
      samples: [],
      links: [],
      items: [{ id: "lamps", form: "lamp", amount: [2, 2] }],
    });
    const around = (n: number) => n * 72 - 54;
    const signed = {
      ...draft,
      shapes: {
        ...draft.shapes,
        future: {
          kind: "volume",
          min: [around(64_098), -64, around(-86_002)],
          max: [around(64_102), 256, around(-85_998)],
        } as const,
      },
      constraints: [
        ...draft.constraints,
        author.require(
          "future-scope",
          "continuation:region",
          author.shape("future"),
          "built:Housing",
          1,
          3,
          1,
          3,
          2500,
        ),
      ],
    };
    // The future is well-typed and installed. Refusal is not an unknown name
    // or a shape invented by a malformed fixture.
    const gateway = new GenerationGateway(counted.metadata, siteAuthority(root, counted));
    expect(await gateway.admit(signed)).toMatchObject({ kind: "Admitted" });
    let probes = 0;
    const capability = siteLayoutCapability(counted, () => {
      probes++;
      return Promise.reject(Error("A counted successor must not start a signed future"));
    });
    const host = new InstalledLayoutRegistry([capability]);
    const journal = new WorldJournal(root);
    const before = journal.snapshot();
    expect(await host.handle(journal, canonicalJson(signed), signal)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(probes).toBe(0);
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  },
  15_000,
);
