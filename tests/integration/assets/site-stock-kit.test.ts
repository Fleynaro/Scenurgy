import { expect, it } from "vitest";
import {
  buildSiteGeometry,
  parcelCells,
  defaultSiteStock,
  siteStockRegistry,
  solveSite,
  verifySite,
} from "@scenurgy/settlement-pack";
import type { SiteRequest, SiteStockRecipe } from "@scenurgy/settlement-pack";

/** The independent provider supplies a slanted metal instrument with a three-metre tip.
 * A cell is two metres wide. Its measured tip must reserve the adjacent station even
 * though its foundation consumes one cell. */
const mast: SiteStockRecipe = {
  form: "weather:sensor",
  provider: "weather:cast",
  type: "weather:Instrument",
  services: [],
  width: 1,
  depth: 1,
  floors: 1,
  maxFloors: 1,
  water: false,
  entrance: false,
  useApproach: false,
  build(frame) {
    frame.face("anemometer", "metal", 0x527a91, [-0.2, 0, -0.2], [0, 2, 3], [0.2, 0, -0.2]);
  },
  verify(item, mesh) {
    const batch = mesh.batches[0];
    return (
      mesh.batches.length === 1 &&
      mesh.owners[0]?.id === item.id &&
      batch?.material === "metal" &&
      batch.parts[0]?.part === "anemometer" &&
      batch.indices.length === 3 &&
      mesh.bounds.max[2] === 3
    );
  },
};
const kit = siteStockRegistry([...defaultSiteStock.rows, mast]);
const style = { period: 0, richness: 0.5, hue: 80 };
function survey(seed: number): SiteRequest {
  return {
    seed,
    style,
    size: 9,
    cellSize: 2,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    links: [],
    samples: [],
    items: [
      {
        id: "outside-temperature",
        form: mast.form,
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
        style,
        pin: [4, 4],
      },
    ],
  };
}

it.each([71, 101, 283])(
  "measures a linked recipe, restores its attributed faces and rejects an unlinked or clipped sensor, seed %i",
  (seed) => {
    const request = survey(seed);
    const result = solveSite(request, { stock: kit });
    if (result.kind !== "Witness") throw Error(result.detail);
    expect(verifySite(request, result.plan, kit)).toBe(true);
    expect(verifySite(request, result.plan)).toBe(false);
    const placed = request.items[0];
    if (!placed) throw Error("Missing instrument fixture");
    const clipped = { ...request, items: [{ ...placed, region: [4, 4, 4, 4] as const }] };
    expect(solveSite(clipped, { stock: kit }).kind).toBe("Unresolved");
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(result.plan, detail, 0, request.size, undefined, kit);
      const physical = mesh.batches.find((batch) => batch.material === "metal");
      expect(physical?.parts).toEqual([
        { owner: placed.id, part: "anemometer", firstFace: 0, faceCount: 1 },
      ]);
    }
    const broken = siteStockRegistry([{ ...mast, verify: () => false }]);
    expect(verifySite(request, result.plan, broken)).toBe(false);
  },
);

import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  installSiteProviders,
  installedSite,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteProviderLink, SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

function weatherPack(): SiteProviderPack {
  if (!mast.verify) throw Error("Missing fixture verifier");
  const good: SiteProviderLink = {
    ...mast,
    version: "1",
    verify: mast.verify,
    services: ["site:Light"],
  };
  const failed: SiteProviderLink = {
    ...good,
    form: "weather:unlit",
    provider: "weather:broken",
    verify: () => false,
  };
  const recipes = [failed, good];
  return {
    namespace: "weather",
    version: "1.0.0",
    symbols: [
      { kind: "type", id: good.type, label: "Weather instrument", parents: ["site:Light"] },
      ...recipes.map(({ provider }) => ({
        kind: "provider" as const,
        id: provider,
        outputs: [good.type],
        label: provider,
      })),
    ],
    usage: { [good.type]: "Weather instrument with an illuminated readout." },
    recipes,
  };
}
it.each([11, 105, 1007])(
  "publishes, recovers and renders a separate package supplying a service in revision one, seed %i",
  async (seed) => {
    const contribution = weatherPack();
    const kit = await installSiteProviders([contribution]);
    const root = {
      world: parseDurableId("case:weather", ""),
      timeline: parseDurableId("case:time", ""),
      seed: parseWorldSeed(seed),
      catalog: kit.metadata.lock,
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
    };
    const journal = new WorldJournal(root);
    const raw = siteDraft(root, {
      size: 9,
      cellSize: 2,
      style,
      samples: [],
      links: [],
      items: [],
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
    });
    const draft = {
      ...raw,
      entities: [
        { id: "hut", type: "site:Trade", reuse: "new" as const },
        { id: "wind", type: mast.type, reuse: "new" as const },
      ],
      constraints: [
        ...raw.constraints,
        author.require("lightByInstrument", "site:servedBy", author.ref("hut"), author.ref("wind")),
      ],
    };
    const result = await (
      await siteGeneration(journal, undefined, { installation: kit })
    ).handle(canonicalJson(draft), new AbortController().signal);
    expect(result.kind).toBe("Committed");
    const reference = journal.read().asset(parseDurableId("site:wind", ""));
    expect(reference?.recipe).toMatchObject({
      provider: mast.provider,
      outputType: mast.type,
      packageDigest: kit.metadata.packPin("weather")?.digest,
    });
    expect(kit.usage[mast.type]).toBe(contribution.usage?.[mast.type]);
    const freshKit = await installSiteProviders([weatherPack()]);
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const record = await restoreSite(cold, undefined, freshKit);
    expect(record.plan.placed.map((p) => p.form).sort()).toEqual(["stall", mast.form]);
    const mesh = buildSiteGeometry(
      record.plan,
      "near",
      0,
      record.plan.size,
      undefined,
      freshKit.stock,
    );
    expect(
      mesh.batches
        .flatMap((b) => b.parts)
        .some((p) => p.owner === "wind" && p.part === "anemometer"),
    ).toBe(true);
    await expect(restoreSite(cold)).rejects.toThrow("Unsupported site edition");
  },
);
it("pins published dimensions, rejects missing operations and disallows a false service declaration", async () => {
  expect((await installSiteProviders([])).metadata.lock).toBe(
    (await installedSite()).metadata.lock,
  );
  const pack = weatherPack();
  const edition = await installSiteProviders([pack]);
  const larger = await installSiteProviders([
    { ...pack, recipes: pack.recipes.map((r) => ({ ...r, width: 3 })) },
  ]);
  expect(larger.metadata.lock).not.toBe(edition.metadata.lock);
  await expect(installSiteProviders([{ ...pack, recipes: [] }])).rejects.toThrow(
    "Missing constructor",
  );
  await expect(
    installSiteProviders([
      { ...pack, recipes: pack.recipes.map((r) => ({ ...r, services: ["site:Sleep"] })) },
    ]),
  ).rejects.toThrow("service declaration");
});

it("counts shared service capacity across World revisions and searches another supplier when a retained instrument is full", async () => {
  const contribution = weatherPack();
  const installation = await installSiteProviders([
    { ...contribution, recipes: contribution.recipes.map((r) => ({ ...r, serviceCapacity: 2 })) },
  ]);
  const root = {
    world: parseDurableId("capacity:site", ""),
    timeline: parseDurableId("capacity:root", ""),
    seed: parseWorldSeed(851),
    catalog: installation.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(root);
  const first = siteDraft(root, {
    size: 10,
    cellSize: 2,
    style,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    items: [],
    links: [],
    samples: [],
  });
  const host = await siteGeneration(journal, undefined, { installation });
  const req = (id: string, existing: boolean, explicit: boolean) => {
    const source = { id: "market", type: "site:Trade", reuse: "new" as const };
    return {
      ...first,
      commandId: "capacity:" + id,
      entities: explicit
        ? [
            source,
            {
              id: "supply",
              type: mast.type,
              ...(existing
                ? { reuse: "existing-only" as const, worldRef: "site:supply" }
                : { reuse: "new" as const }),
            },
          ]
        : [source],
      constraints: [
        ...first.constraints,
        ...(explicit
          ? [author.require("current", "site:servedBy", author.ref("market"), author.ref("supply"))]
          : []),
      ],
    };
  };
  const stop = new AbortController().signal;
  expect((await host.handle(canonicalJson(req("one", false, true)), stop)).kind).toBe("Committed");
  expect((await host.handle(canonicalJson(req("two", true, true)), stop)).kind).toBe("Committed");
  const saved = journal.captureRootCheckpoint();
  const isolated = WorldJournal.recover(root, structuredClone(saved));
  const saturated = await (
    await siteGeneration(isolated, undefined, { installation })
  ).handle(canonicalJson(req("over", true, true)), stop);
  expect(saturated.kind).toBe("Unresolved");
  expect(isolated.batches(undefined, 10)).toEqual(saved.batches);
  expect((await host.handle(canonicalJson(req("free", true, false)), stop)).kind).toBe("Committed");
  const record = await restoreSite(
    WorldJournal.recover(root, journal.captureRootCheckpoint()),
    undefined,
    installation,
  );
  expect(record.edges.filter((e) => e.to === "site:supply")).toHaveLength(2);
  expect(new Set(record.edges.map((e) => e.to)).size).toBe(2);
  expect(record.plan.placed.filter((p) => p.form === "stall")).toHaveLength(3);
});

import { installGenerationPacks, type GenerationPack } from "@scenurgy/generation/installation";
import { defineRule, entity, ensureExists, require as demand, scope } from "@scenurgy/rule-sdk";

/** A new service, public unary predicate and directed physical capability. Only the
 * policy modules below decide when the service and its downstream use are necessary. */
function instruments(): SiteProviderPack {
  const base = weatherPack();
  return {
    ...base,
    uses: [{ type: "weather:Station", operation: "weather:read" }],
    contacts: [{ parent: "weather:Station", dependency: "site:Work" }],
    symbols: [
      { kind: "type", id: "weather:Station", label: "Weather observation station" },
      {
        kind: "operation",
        id: "weather:read",
        label: "Provide a local weather reading",
        signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
      },
      ...base.symbols.map((s) =>
        s.id === mast.type ? { ...s, parents: ["site:Light", "weather:Station"] } : s,
      ),
    ],
    recipes: base.recipes.map((r) => ({ ...r, services: [...r.services, "weather:Station"] })),
  };
}
it.each([119, 5807, 91231])(
  "chains two installed SDK policies into a new physical service and stock obligations, seed %i",
  async (seed) => {
    const hardware = instruments();
    const preliminary = await installSiteProviders([hardware]);
    const pin = preliminary.metadata.packPin("weather");
    if (!pin) throw Error("No instrument module");
    const source = "tests/integration/assets/site-stock-kit.test.ts";
    const sensor = ensureExists("survey:station", "weather:Station", {
      via: "weather:read",
      reuse: "new",
    });
    const station = entity("station", "weather:Station", { requestedBy: "weather:read" });
    const surface = ensureExists("records:surface", "site:Work", {
      owner: station,
      via: "site:servedBy",
    });
    const survey: GenerationPack = {
      id: "survey",
      semantics: () =>
        Promise.resolve([
          {
            namespace: "survey",
            pack: "Survey",
            version: "1.0.0",
            source,
            dependencies: [preliminary.pin, pin],
            predicates: [],
            rules: [
              defineRule({
                id: "survey:observe",
                name: "Observe the local weather",
                description: "Record local conditions at a requested water supply.",
                source,
                match: scope("site:provide.waterSource"),
                then: [sensor, demand("observe", "weather:read", sensor)],
              }),
            ],
          },
        ]),
    };
    const records: GenerationPack = {
      id: "records",
      requires: ["survey"],
      semantics: (_, required) =>
        Promise.resolve([
          {
            namespace: "records",
            pack: "Record keeping",
            version: "1.0.0",
            source,
            dependencies: [preliminary.pin, pin, ...(required.get("survey") ?? [])],
            predicates: [],
            rules: [
              defineRule({
                id: "records:record",
                name: "Record the measurements",
                description:
                  "A working observation station needs a nearby surface for recording readings.",
                source,
                match: station,
                then: [surface, demand("serve", "site:servedBy", station, surface)],
              }),
            ],
          },
        ]),
    };
    const programs = await installGenerationPacks([records, survey]).semantics("site:setting");
    const kit = await installSiteProviders([hardware], programs);
    const root = {
      world: parseDurableId("case:field", ""),
      timeline: parseDurableId("case:base", ""),
      seed: parseWorldSeed(seed),
      catalog: kit.metadata.lock,
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
    };
    const journal = new WorldJournal(root);
    const raw = siteDraft(root, {
      size: 14,
      cellSize: 2,
      style,
      samples: [],
      links: [],
      items: [],
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
    });
    const host = await siteGeneration(journal, undefined, { installation: kit });
    const result = await host.handle(
      {
        ...raw,
        constraints: [...raw.constraints, author.require("supply", "site:provide.waterSource")],
      },
      new AbortController().signal,
    );
    expect(result).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const retained = await restoreSite(
      cold,
      undefined,
      await installSiteProviders([instruments()], [...programs].reverse()),
    );
    expect(retained.plan.placed.map((p) => p.form).sort()).toEqual(
      ["seat", "table", mast.form, "well"].sort(),
    );
    expect(retained.edges).toHaveLength(2);
    expect(retained.decisions.flatMap((d) => d.supports.map((s) => s.rule))).toEqual(
      expect.arrayContaining(["survey:observe", "records:record", "site:require.work.rest"]),
    );
  },
);
it("refuses shadowed uses and unmeasurable physical contracts at installation", async () => {
  const hardware = instruments();
  await expect(
    installSiteProviders([
      { ...hardware, uses: [...(hardware.uses ?? []), ...(hardware.uses ?? [])] },
    ]),
  ).rejects.toThrow(/ambiguous/i);
  await expect(
    installSiteProviders([
      {
        ...hardware,
        contacts: [
          {
            parent: "weather:Station",
            dependency: "site:Work",
            port: {
              sourceDepth: 0.8,
              targetDepth: 0.3,
              separation: 0.5,
              maxSeparation: 0.7,
            },
          },
        ],
      },
    ]),
  ).rejects.toThrow(/dimensions/i);
});

import { createSitePromptField } from "../../../apps/client/player/site-editor/prompt";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchCandidate } from "../../../apps/client/player/site-editor/from-command";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";

it.each([47, 283])(
  "round-trips installed type and activity choices through compact input, manual form, admission and cold replay, seed %i",
  async (seed) => {
    const kit = await installSiteProviders([instruments()]);
    const vocabulary = sketchVocabulary(kit),
      field = createSitePromptField(vocabulary);
    expect(vocabulary.forms[mast.type]).toBe("Weather instrument");
    expect(vocabulary.goals["weather:Station"]).toBe("Weather observation station");
    expect(vocabulary.uses["weather:read"]).toBe("Provide a local weather reading");
    expect(field.guide).toContain("weather:Instrument");
    expect(field.guide).toContain("weather:read");
    const raw = field.encode({
      size: 7,
      cellSize: 2,
      items: [{ form: "weather:Instrument", uses: ["weather:read"] }],
      limits: [{ form: "weather:Station", max: 1 }],
    });
    const sketch = readSiteSketch(raw, vocabulary);
    expect(sketch.items).toEqual([
      { id: "weather.Instrument-1", form: "weather:Instrument", uses: ["weather:read"] },
    ]);
    expect(() => readSiteSketch(raw)).toThrow();
    expect(() => field.encode({ items: ["weather:Unlinked"] })).toThrow();
    expect(field.summary(raw)).toMatchObject({
      "Requested objects and uses": "Weather instrument × 1",
    });
    const root = {
      world: parseDurableId("case:weather-editor", ""),
      timeline: parseDurableId("case:time", ""),
      seed: parseWorldSeed(seed),
      catalog: kit.metadata.lock,
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
    };
    const draft = siteDraft(root, sketch),
      command = canonicalJson(draft);
    const reopened = sketchCandidate(command, vocabulary);
    expect(reopened).toEqual(sketch);
    if (!reopened) throw Error("Missing package choices in recovered form");
    expect(canonicalJson(siteDraft(root, reopened))).toBe(command);
    expect(sketchCandidate(command)).toBeUndefined();
    const journal = new WorldJournal(root);
    const result = await (
      await siteGeneration(journal, undefined, { installation: kit })
    ).handle(command, new AbortController().signal);
    expect(result.kind).toBe("Committed");
    const record = await restoreSite(
      WorldJournal.recover(root, journal.captureRootCheckpoint()),
      undefined,
      await installSiteProviders([instruments()]),
    );
    expect(record.decisions).toMatchObject([
      { id: "weather.Instrument-1", requested: "weather:Instrument", uses: ["weather:Station"] },
    ]);
    expect(record.request.typeLimits).toEqual([{ type: "weather:Station", max: 1 }]);
  },
);

it("isolates errors from independent geometry and readback without swallowing work limits", () => {
  const request = survey(73);
  const fail = (): never => {
    throw Error("Rejected by provider");
  };
  for (const failed of [
    { ...mast, build: fail },
    { ...mast, verify: fail },
  ]) {
    expect(solveSite(request, { stock: siteStockRegistry([failed]) })).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
  }
  const noisy = siteStockRegistry([
    {
      ...mast,
      build(frame) {
        for (let i = 0; i < 8000; i++)
          frame.face("probe", "metal", 0xccffdd, [0, 0, 0], [0, 1, 0], [1, 0, 0]);
      },
    },
  ]);
  expect(solveSite(request, { stock: noisy, maxWork: 3000 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
});

/** Both instruments implement the same public type. The traditional ground array
 * keeps instruments apart over a long baseline; a mast can make do with less space. */
function stations(): SiteProviderPack {
  const base = weatherPack();
  const recipes = base.recipes.map((r, i) => ({
    ...r,
    verify: mast.verify ?? r.verify,
    parcel: {
      widthM: i === 0 ? 11 : 2,
      depthM: 4,
      affinity: { period: i, richness: 0.5 },
    },
  }));
  return { ...base, recipes };
}

it("covers physical clearances with the smallest admissible odd span across survey resolutions", () => {
  const recipe = stations().recipes[0];
  if (!recipe) throw Error("Missing test instrument");
  for (let index = 0; index < 256; index++) {
    const step = 1 + (index % 91) / 10;
    const widthM = index % 3 ? 0.1 + index * 0.095 : (1 + 2 * (index % 15)) * step;
    const stock = { ...recipe, parcel: { widthM, depthM: 4 } };
    const { width, depth } = parcelCells(stock, step);
    for (const [n, metres] of [
      [width, widthM],
      [depth, 4],
    ] as const) {
      expect(n % 2).toBe(1);
      expect(n * step).toBeGreaterThanOrEqual(metres);
      expect((n - 2) * step).toBeLessThan(metres);
    }
  }
});

it("ranks metric suppliers per owner and rechecks graded spans after a cold save", async () => {
  const kit = await installSiteProviders([stations()]);
  const root = {
    world: parseDurableId("case:metric", ""),
    timeline: parseDurableId("case:time", ""),
    seed: parseWorldSeed(81),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const sketch = {
    size: 21,
    cellSize: 1,
    style,
    samples: [],
    links: [],
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    items: [
      { id: "array", form: "weather:Instrument", pin: [6, 4] },
      { id: "tower", form: "weather:Instrument", pin: [12, 10], style: { ...style, period: 1 } },
      { id: "compact", form: "weather:Instrument", region: [2, 13, 6, 20] },
    ],
  } as const;
  const result = await (
    await siteGeneration(journal, undefined, { installation: kit })
  ).handle(canonicalJson(siteDraft(root, sketch)), new AbortController().signal);
  expect(result.kind).toBe("Committed");
  const { request, plan } = await restoreSite(
    WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint())),
    undefined,
    await installSiteProviders([stations()]),
  );
  expect(Object.fromEntries(plan.placed.map((p) => [p.id, p.width]))).toEqual({
    array: 11,
    tower: 3,
    compact: 3,
  });
  expect(verifySite(request, plan, kit.stock)).toBe(true);
  // Even a self-consistent request and plan cannot shrink this package's minimum
  // reservation or turn the nominal clearance into a one-station island.
  const shrink = <T extends { id: string; width: number }>(p: T) =>
    p.id === "array" ? { ...p, width: 9 } : p;
  expect(
    verifySite(
      { ...request, items: request.items.map(shrink) },
      { ...plan, placed: plan.placed.map(shrink) },
      kit.stock,
    ),
  ).toBe(false);
});

it("rejects invalid metric and style declarations and seals them into the installation lock", async () => {
  const stock = stations();
  const changed = (widthM: number, period: number, minFloors = 1) => ({
    ...stock,
    recipes: stock.recipes.map((r) => ({
      ...r,
      parcel: { widthM, depthM: 4, affinity: { period, richness: 0 }, minFloors },
    })),
  });
  for (const invalid of [changed(0, 1), changed(481, 1), changed(3, 1.1), changed(3, 0, 2)]) {
    await expect(installSiteProviders([invalid])).rejects.toThrow(/implementation declaration/);
  }
  const a = await installSiteProviders([changed(2, 0)]);
  for (const variation of [changed(2, 1), changed(3, 0)]) {
    expect((await installSiteProviders([variation])).metadata.lock).not.toBe(a.metadata.lock);
  }
});
