import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { supportRelation, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import {
  countedRetainedSourceSiteCore,
  disjointSignedRetainedSourceSiteCore,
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
 * @param seed - Independent World intent, not the terrain seed derived from the installed pin.
 * @returns An ordinary local survey with a signed outside box. */
function initial(kit: SiteInstallation, layout: SiteSketch = survey, seed = 11902) {
  const root = {
    world: parseDurableId("signed-source:world", ""),
    timeline: parseDurableId("signed-source:original", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(seed),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  return { root, journal: new WorldJournal(root), draft: siteDraft(root, layout) };
}

/** @param cold - Verified signed genesis. @param root - Its World identity.
 * @param kit - Exact recipient pin. @param host - Same ordinary World.Generate path.
 * Even the otherwise allowed retained-only appendix cannot reissue a signed genesis. */
async function refusesSignedAppend(
  cold: WorldJournal,
  root: ReturnType<typeof initial>["root"],
  kit: SiteInstallation,
  host: InstalledLayoutRegistry,
) {
  const [terrain] = cold.read().byType("site:Surface", undefined, 2);
  assert(terrain);
  const later = {
    ...siteDraft(root, { ...survey, frontages: [] }),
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
    await new GenerationGateway(kit.metadata, siteAuthority(root, kit)).admit(later),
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

    await refusesSignedAppend(cold, trial.root, staged, host);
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

const mixed: SiteSketch = {
  ...survey,
  items: [...survey.items, { id: "beacon", form: "lamp", pin: [7, 8] }],
  frontages: [
    {
      id: "terraces",
      type: "built:MultiFamily",
      min: [-50, -12],
      end: [-2, 34],
      count: [2, 2],
      floors: [4, 4],
      style: { hue: 214, period: 0.92, richness: 0.54 },
    },
    {
      id: "market",
      type: "built:Shop",
      min: [26, -12],
      end: [73, 34],
      count: [1, 1],
      floors: [2, 2],
      style: { hue: 42, period: 0.73, richness: 0.23 },
    },
  ],
};

it("preserves ordinary historic mixed districts but does not expand core 1.7", async () => {
  const [stock, rules, active, host] = await Promise.all([
    Promise.all(declared.map((load) => load())).then((packs) => packs.flat()),
    installation.semantics(siteContext.setting),
    bundledSite(),
    installedWorldGeneration(),
  ]);
  const control = initial(active, mixed);
  expect(await host.handle(control.journal, canonicalJson(control.draft), signal)).toMatchObject({
    kind: "Committed",
  });
  const archive = control.journal.captureRootCheckpoint();
  const reopened = await restoreSite(
    WorldJournal.recover(control.root, archive),
    undefined,
    active,
  );
  expect(reopened.plan.districts).toHaveLength(3);
  expect(checkDistricts(reopened.request, reopened.plan, active)).toBe(true);
  expect(active.metadata.lock).toBe(
    "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110",
  );
  expect(await canonicalHash(archive)).toBe(
    "33f308cde2eb1395d074f1784ce557b6b26a89f67cc6aa116d53a58d43e9ad6d",
  );
  const single = await installSiteProviders(stock, rules, signedRetainedSourceSiteCore);
  const previous = initial(single);
  const legacy = await installedWorldGeneration({}, [siteLayoutCapability(single)]);
  expect(
    await legacy.handle(previous.journal, canonicalJson(previous.draft), signal),
  ).toMatchObject({
    kind: "Committed",
  });
  const old = previous.journal.captureRootCheckpoint();
  const verified = await restoreSite(WorldJournal.recover(previous.root, old), undefined, single);
  expect(single.metadata.lock).toBe(
    "2b437d30a99c8ca470addc60f411a35ebb36f77f5e65905a5b6ea1931f36815b",
  );
  expect(await canonicalHash(old)).toBe(
    "efd37b7620a203a1e222c0b849dc3245fa9aaee3b389aedee62ada3f919730dd",
  );
  expect(await canonicalHash(verified)).toBe(
    "4f6cfc9e759544012487c00efcaa20e8f3bd374c9d5a8dd9b1506d40f4072811",
  );
  const trial = initial(single, mixed);
  const before = trial.journal.snapshot();
  let workerStarts = 0;
  const older = new InstalledLayoutRegistry([
    siteLayoutCapability(single, () => {
      workerStarts++;
      return Promise.reject(Error("A signed-only reader must not scout a second district"));
    }),
  ]);
  expect(await older.handle(trial.journal, canonicalJson(trial.draft), signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(workerStarts).toBe(0);
  expect(trial.journal.head()).toBe(before.head);
  expect(trial.journal.read()).toBe(before.view);
  expect(trial.journal.batches(undefined, 1)).toEqual([]);
  expect(trial.journal.commandReceipts(undefined, 1)).toEqual([]);
}, 22_000);

/** @param v - One actually indexed linear-light vertex channel. @returns Its sRGB byte. */
function srgb(v: number | undefined) {
  assert(v !== undefined);
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}

it("binds two distinct disjoint district demands without accepting any rewritten scope", async () => {
  const [stock, rules] = await Promise.all([
    Promise.all(declared.map((load) => load())).then((packs) => packs.flat()),
    installation.semantics(siteContext.setting),
  ]);
  const kit = await installSiteProviders(stock, rules, disjointSignedRetainedSourceSiteCore);
  const reader = await installSiteProviders(
    [...stock].reverse(),
    rules,
    disjointSignedRetainedSourceSiteCore,
  );
  expect(stock.length + rules.length).toBe(32);
  expect(reader.metadata.lock).toBe(kit.metadata.lock);
  expect(kit.metadata.packPin("relational-source")).toBeUndefined();
  await expect(siteForLock(kit.metadata.lock)).rejects.toThrow("Unlinked site packet edition");
  const host = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  const trial = initial(kit, mixed, 472913);
  const result = await host.handle(trial.journal, canonicalJson(trial.draft), signal);
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });

  const saved = trial.journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(trial.root, structuredClone(saved));
  const witness = await restoreSite(cold, undefined, reader);
  const { plan, request } = witness;
  const [west, east] = mixed.frontages ?? [];
  assert(west?.style && east?.style);
  expect(request.frontages).toEqual(mixed.frontages);
  expect(plan.districts).toHaveLength(3);
  expect(plan.placed.find(({ id }) => id === "local-marker")?.at).toEqual([7, 6]);
  expect(plan.placed.find(({ id }) => id === "beacon")?.at).toEqual([7, 8]);
  expect(checkDistricts(request, plan, reader)).toBe(true);
  const field = planSiteFrontier(request, plan, reader.stock, reader);
  assert(field.kind === "Planned");
  expect(field.sample(11, 11).road).toBe(true);
  const oppositeRoads = new Set<string>();
  const heights: Record<string, number[]> = {};
  // Observed public sRGB bytes for these independently scoped finishes.
  // Do not ask the same builder/seed/palette routine what it should have emitted.
  const expectedWalls = new Map([
    [west.id, [0xd4dbce, 0xd7ddd0]],
    [east.id, [0xdad9c5]],
  ]);
  for (const group of [west, east]) {
    const lots = plan.districts?.filter(({ zone }) => zone === group.id);
    assert(lots && group.style && group.floors);
    expect(lots).toHaveLength(group.count[0]);
    heights[group.id] = [];
    const finish = { near: new Set<number>(), far: new Set<number>() };
    for (const lot of lots) {
      const p = lot.item;
      expect(p).toMatchObject({ floors: group.floors[0], style: group.style });
      const type = reader.stock.form(p.form)?.type;
      assert(type);
      expect(reader.metadata.isSubtype(type, group.type)).toBe(true);
      expect(p.at[0]).toBeGreaterThanOrEqual(group.min[0]);
      expect(p.at[0]).toBeLessThan(group.end[0]);
      expect(field.sample(...lot.front)).toMatchObject({
        port: lot.port,
        water: false,
        road: true,
        bridge: false,
      });
      oppositeRoads.add(lot.port);
      const page = [
        Math.floor(p.at[0] / frontierSide),
        Math.floor(p.at[1] / frontierSide),
      ] as const;
      for (const detail of ["near", "far"] as const) {
        const { geometry } = buildFrontierBlock(field, page, detail);
        assert(geometry);
        expect(verifyFrontierStock(field, page, geometry)).toBe(true);
        const owner = geometry.owners.find(({ id }) => id === p.id);
        assert(owner);
        const height = owner.bounds.max[1] - p.y;
        expect(height).toBeGreaterThan(p.floors * 2.79);
        heights[group.id]?.push(height);
        const walls = new Set<number>();
        for (const b of geometry.batches) {
          for (const run of b.parts) {
            if (run.owner !== p.id || !run.part.endsWith(".wall")) continue;
            const vertex = b.indices[3 * run.firstFace];
            assert(vertex !== undefined);
            const k = vertex * 4;
            walls.add(
              (srgb(b.colors[k]) << 16) | (srgb(b.colors[k + 1]) << 8) | srgb(b.colors[k + 2]),
            );
          }
        }
        expect(walls.size, p.form + " wall in " + detail).toBe(1);
        for (const wall of walls) finish[detail].add(wall);
      }
    }
    for (const detail of ["near", "far"] as const)
      expect([...finish[detail]].sort((a, b) => a - b)).toEqual(expectedWalls.get(group.id));
  }
  expect(oppositeRoads.size).toBe(2);
  const tall = heights[west.id],
    short = heights[east.id];
  assert(tall && short);
  expect(Math.min(...tall)).toBeGreaterThan(Math.max(...short) + 3);
  expect(saved.batches).toHaveLength(1);
  expect(cold.captureRootCheckpoint()).toEqual(saved);

  // A second properly typed survey can exchange the location of these
  // grants. It is not the command that authorized this archive. Hold all
  // independently valid physical records fixed and reseal only the carrier.
  const surveyedElsewhere = initial(
    kit,
    {
      ...mixed,
      frontages: [
        { ...west, min: east.min, end: east.end },
        { ...east, min: west.min, end: west.end },
      ],
    },
    472913,
  );
  const swappedOrigin = await new GenerationGateway(
    kit.metadata,
    siteAuthority(trial.root, kit),
  ).admit(surveyedElsewhere.draft);
  assert(swappedOrigin.kind === "Admitted");
  const swapped = await altered(saved, (record) => {
    const siteSource = record.siteSource;
    assert(siteSource);
    expect(swappedOrigin.ir.commandId).toBe(siteSource.ir.commandId);
    expect(swappedOrigin.hash).not.toBe(saved.batches[0]?.outcome.hash);
    return { ...record, siteSource: { ...siteSource, ir: swappedOrigin.ir } };
  });
  await expect(
    restoreSite(WorldJournal.recover(trial.root, swapped), undefined, reader),
  ).rejects.toThrow("Unsupported");

  // Cutting empty outer stations still leaves the original parcels, grade
  // and road physically correct. Only the authored scope equation forbids it.
  const narrowed = await altered(saved, (record) => {
    const request = {
      ...record.request,
      frontages: [{ ...west, min: [west.min[0] + 1, west.min[1]] as const }, east],
    };
    expect(checkDistricts(request, record.plan, reader)).toBe(true);
    return { ...record, request };
  });
  await expect(
    restoreSite(WorldJournal.recover(trial.root, narrowed), undefined, reader),
  ).rejects.toThrow("RejectedAssignment");

  const missing = await altered(saved, (record) => {
    const request = { ...record.request, frontages: [west] };
    assert(record.plan.districts);
    const plan = {
      ...record.plan,
      districts: record.plan.districts.filter((lot) => lot.zone === west.id),
      ...(record.plan.blockStreets && {
        blockStreets: record.plan.blockStreets.filter((road) => road.zone === west.id),
      }),
    };
    expect(checkDistricts(request, plan, reader)).toBe(true);
    return { ...record, request, plan };
  });
  await expect(
    restoreSite(WorldJournal.recover(trial.root, missing), undefined, reader),
  ).rejects.toThrow("RejectedAssignment");
  expect(await canonicalHash(await restoreSite(cold, undefined, reader))).toBe(
    await canonicalHash(witness),
  );
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  await refusesSignedAppend(cold, trial.root, kit, host);
}, 25_000);

it("keeps overlapping, conditional and oversized grants outside the same atomic birth", async () => {
  const [stock, rules] = await Promise.all([
    Promise.all(declared.map((load) => load())).then((packs) => packs.flat()),
    installation.semantics(siteContext.setting),
  ]);
  const kit = await installSiteProviders(stock, rules, disjointSignedRetainedSourceSiteCore);
  const [west, east] = mixed.frontages ?? [];
  assert(west && east);
  let starts = 0;
  const noProbe = new InstalledLayoutRegistry([
    siteLayoutCapability(kit, () => {
      starts++;
      return Promise.reject(Error("Unapproved signing must not start a geometry operation"));
    }),
  ]);
  /**
   * @param trial - Fresh World and matching revision from the ordinary grammar.
   * @param draft - Must already be a legally typed intent, not malformed input.
   * @param host - Explicitly linked Site receiver. @param reason - Expected terminal diagnosis.
   */
  async function refuses(
    trial: ReturnType<typeof initial>,
    draft: GenerationDraft,
    host: InstalledLayoutRegistry,
    reason: "Unsupported" | "BudgetExceeded",
  ) {
    expect(
      await new GenerationGateway(kit.metadata, siteAuthority(trial.root, kit)).admit(draft),
    ).toMatchObject({ kind: "Admitted" });
    const before = trial.journal.snapshot();
    expect(await host.handle(trial.journal, canonicalJson(draft), signal)).toEqual({
      kind: "Unresolved",
      reason,
    });
    expect(trial.journal.head()).toBe(before.head);
    expect(trial.journal.read()).toBe(before.view);
    expect(trial.journal.batches(undefined, 1)).toEqual([]);
    expect(trial.journal.commandReceipts(undefined, 1)).toEqual([]);
  }

  const overlap = initial(kit, {
    ...mixed,
    frontages: [west, { ...east, min: west.min, end: west.end }],
  });
  await refuses(overlap, overlap.draft, noProbe, "Unsupported");
  const conditional = initial(kit, mixed);
  await refuses(
    conditional,
    {
      ...conditional.draft,
      rules: [
        {
          id: "local:depending",
          match: {
            type: "site:Lamp",
            as: "lamps",
            within: { ref: "local-marker" },
            via: supportRelation,
          },
          derive: [author.require("alternateFloors", "regional:levels", east.id, 1, 2)],
        },
      ],
    },
    noProbe,
    "Unsupported",
  );
  expect(starts).toBe(0);

  // Each independent 92x90 rectangle could fit the old area ceiling by
  // itself. Their sum (16,560 stations) cannot get two fresh allowances.
  const tooWide = initial(kit, {
    ...mixed,
    frontages: [
      { ...west, min: [-96, -36], end: [-4, 54] },
      { ...east, min: [27, -36], end: [119, 54] },
    ],
  });
  const ordinary = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  await refuses(tooWide, tooWide.draft, ordinary, "BudgetExceeded");
  // The exact terrain seed already depends on the core pin. At this World
  // seed, the same two legitimate programs exhaust native approach/stock
  // search in 1.8; neither one can publish on its own.
  const finite = initial(kit, mixed);
  await refuses(finite, finite.draft, ordinary, "BudgetExceeded");
}, 15_000);
