import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import {
  countedRetainedSourceSiteCore,
  installSiteProviders,
  restoreSite,
  signedRetainedSourceSiteCore,
  siteAuthority,
  siteContext,
  siteDraft,
  siteLayoutCapability,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { installation } from "../../../apps/client/composition/installed-packs";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { altered } from "../settlement/site-source";

type Contribution = SiteProviderPack | readonly SiteProviderPack[];
const declared = Object.values(
  import.meta.glob<Contribution>("../../../asset-packs/*/site-stock.ts", { import: "default" }),
);
const signal = new AbortController().signal;
const style = { hue: 204, period: 0.8, richness: 0.4 } as const;
const survey: SiteSketch = {
  size: 23,
  cellSize: 7.5,
  relief: 1.2,
  vegetation: 0.4,
  lakes: 0,
  rivers: 0,
  style: { hue: 192, period: 0.8, richness: 0.4 },
  items: [{ id: "local-marker", form: "rock", pin: [7, 6] }],
  links: [],
  samples: [],
  courses: [
    {
      id: "public",
      layer: "road",
      vertices: [
        [0, 11],
        [22, 11],
      ],
    },
  ],
  frontages: [
    {
      id: "dwellers",
      type: "built:MultiFamily",
      min: [-50, -12],
      end: [-2, 34],
      count: [2, 2],
      floors: [4, 4],
      style,
    },
  ],
};

/** @param kit - Exact linked catalogue. @param layout - Explicit test demand, not a worker result.
 * @returns An ordinary local survey with a signed outside box. */
function initial(kit: SiteInstallation, layout: SiteSketch = survey) {
  const root = {
    world: parseDurableId("signed-source:world", ""),
    timeline: parseDurableId("signed-source:original", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(11902),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  return { root, journal: new WorldJournal(root), draft: siteDraft(root, layout) };
}

it("keeps the previously published counted core from acquiring signed frontage authority", async () => {
  const [stock, rules, active, standard] = await Promise.all([
    Promise.all(declared.map((load) => load())).then((packs) => packs.flat()),
    installation.semantics(siteContext.setting),
    bundledSite(),
    installedWorldGeneration(),
  ]);
  expect(stock.length + rules.length).toBe(32);
  const control = initial(active);
  const legacy = await standard.handle(control.journal, canonicalJson(control.draft), signal);
  expect(legacy, canonicalJson(legacy)).toMatchObject({ kind: "Committed" });
  const saved = control.journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(control.root, structuredClone(saved));
  const physical = await restoreSite(cold, undefined, active);
  expect(physical.plan.districts).toHaveLength(2);
  expect(physical.plan.districts?.map(({ item }) => item.floors)).toEqual([4, 4]);
  expect(physical.request.frontages).toEqual(survey.frontages);

  const old = await installSiteProviders(stock, rules, countedRetainedSourceSiteCore);
  const trial = initial(old);
  const before = trial.journal.snapshot();
  let starts = 0;
  const host = new InstalledLayoutRegistry([
    siteLayoutCapability(old, () => {
      starts++;
      return Promise.reject(Error("A counted-only reader must not start signed frontage"));
    }),
  ]);
  const result = await host.handle(trial.journal, canonicalJson(trial.draft), signal);
  expect(result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(starts).toBe(0);
  expect(trial.journal.head()).toBe(before.head);
  expect(trial.journal.read()).toBe(before.view);
  expect(trial.journal.batches(undefined, 1)).toEqual([]);
  assert(saved.batches.length === 1);
}, 18_000);

it("anchors one ordinary signed group to exact source and independently remeasures two native variants", async () => {
  const [stock, rules, active] = await Promise.all([
    Promise.all(declared.map((load) => load())).then((packs) => packs.flat()),
    installation.semantics(siteContext.setting),
    bundledSite(),
  ]);
  expect(stock.length + rules.length).toBe(32);
  const staged = await installSiteProviders(stock, rules, signedRetainedSourceSiteCore);
  const coldKit = await installSiteProviders(
    [...stock].reverse(),
    rules,
    signedRetainedSourceSiteCore,
  );
  expect(staged.metadata.lock).toBe(coldKit.metadata.lock);
  expect(staged.metadata.lock).not.toBe(active.metadata.lock);
  expect(staged.metadata.packPin("relational-source")).toBeUndefined();
  expect((await bundledSite()).metadata.lock).toBe(active.metadata.lock);
  await expect(siteForLock(staged.metadata.lock)).rejects.toThrow("Unlinked site packet edition");
  const host = await installedWorldGeneration({}, [siteLayoutCapability(staged)]);

  const base = survey.frontages?.[0];
  assert(base);
  const heightByVariant: number[][] = [];
  for (const [floors, hue] of [
    [2, 48],
    [4, 204],
  ] as const) {
    const group = { ...base, floors: [floors, floors] as const, style: { ...style, hue } };
    const trial = initial(staged, {
      ...survey,
      items: [...survey.items, { id: "beacon", form: "lamp", pin: [7, 8] }],
      frontages: [group],
    });
    const outcome = await host.handle(trial.journal, canonicalJson(trial.draft), signal);
    expect(outcome, canonicalJson(outcome)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const saved = trial.journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const cold = WorldJournal.recover(trial.root, structuredClone(saved));
    const witness = await restoreSite(cold, undefined, coldKit);
    const { request, plan } = witness;
    expect(request.frontages).toEqual([group]);
    expect(plan.placed.find(({ id }) => id === "local-marker")?.at).toEqual([7, 6]);
    expect(plan.districts).toHaveLength(2);
    expect(checkDistricts(request, plan, coldKit)).toBe(true);
    const field = planSiteFrontier(request, plan, coldKit.stock, coldKit);
    assert(field.kind === "Planned");
    const roofs: number[] = [];
    for (const lot of plan.districts ?? []) {
      expect(lot.item).toMatchObject({ floors, style: group.style });
      expect(field.sample(...lot.front)).toMatchObject({
        port: lot.port,
        water: false,
        road: true,
      });
      const position: readonly [number, number] = [
        Math.floor(lot.item.at[0] / frontierSide),
        Math.floor(lot.item.at[1] / frontierSide),
      ];
      for (const detail of ["near", "far"] as const) {
        const { geometry } = buildFrontierBlock(field, position, detail);
        assert(geometry);
        expect(verifyFrontierStock(field, position, geometry)).toBe(true);
        const body = geometry.owners.find(({ id }) => id === lot.item.id);
        assert(body);
        roofs.push(body.bounds.max[1] - lot.item.y);
      }
    }
    heightByVariant.push(roofs);
    const exact = await canonicalHash(witness);
    expect(await canonicalHash(await restoreSite(cold, undefined, coldKit))).toBe(exact);
    expect(cold.captureRootCheckpoint()).toEqual(saved);

    if (floors !== 4) continue;
    const widened = await altered(saved, (record) => {
      const request = { ...record.request, frontages: [{ ...group, floors: [1, 4] as const }] };
      // The original plots and street still genuinely meet the weaker floor
      // interval. Only the authenticated command, not new geometry, rejects it.
      expect(checkDistricts(request, record.plan, coldKit)).toBe(true);
      return { ...record, request };
    });
    await expect(
      restoreSite(WorldJournal.recover(trial.root, widened), undefined, coldKit),
    ).rejects.toThrow("RejectedAssignment");
    const lowerCount = await altered(saved, (record) => {
      const request = { ...record.request, frontages: [{ ...group, count: [1, 2] as const }] };
      expect(checkDistricts(request, record.plan, coldKit)).toBe(true);
      return { ...record, request };
    });
    await expect(
      restoreSite(WorldJournal.recover(trial.root, lowerCount), undefined, coldKit),
    ).rejects.toThrow("RejectedAssignment");

    const [terrain] = cold.read().byType("site:Surface", undefined, 2);
    assert(terrain);
    const later = {
      ...siteDraft(trial.root, { ...survey, frontages: [] }),
      commandId: "signed-source:ordinary-retained-update",
      expectedRevision: 1,
      shapes: {},
      entities: [
        { id: "retained", type: "site:Surface", reuse: "existing-only", worldRef: terrain.id },
        { id: "lamp", type: "site:Lamp", reuse: "existing-only", worldRef: "site:beacon" },
      ],
      constraints: [author.require("activate", "site:use.light", author.ref("lamp"))],
    };
    expect(
      await new GenerationGateway(staged.metadata, siteAuthority(trial.root, staged)).admit(later),
    ).toMatchObject({ kind: "Admitted" });
    const before = cold.snapshot();
    expect(await host.handle(cold, canonicalJson(later), signal)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(cold.head()).toBe(before.head);
    expect(cold.read()).toBe(before.view);
    expect(cold.batchAtRevision(2)).toBeUndefined();
  }
  const limited = initial(staged, {
    ...survey,
    frontages: [base, { ...base, id: "unrequested-second-group", type: "built:Shop" }],
  });
  const admission = new GenerationGateway(staged.metadata, siteAuthority(limited.root, staged));
  expect(await admission.admit(limited.draft)).toMatchObject({ kind: "Admitted" });
  let probes = 0;
  const closed = new InstalledLayoutRegistry([
    siteLayoutCapability(staged, () => {
      ++probes;
      return Promise.reject(Error("A second group must not open the scoped source path"));
    }),
  ]);
  expect(await closed.handle(limited.journal, canonicalJson(limited.draft), signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(probes).toBe(0);
  expect(limited.journal.batches(undefined, 1)).toEqual([]);
  expect(limited.journal.commandReceipts(undefined, 1)).toEqual([]);
  const [short, tall] = heightByVariant;
  assert(short && tall);
  expect(short).toHaveLength(4);
  expect(tall).toHaveLength(4);
  expect(Math.min(...tall)).toBeGreaterThan(Math.max(...short) + 4);
}, 25_000);
