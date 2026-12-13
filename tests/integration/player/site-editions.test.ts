import { expect, it } from "vitest";
import { canonicalHash, parseWorldSeed, parseDurableId } from "@scenurgy/contracts";
import {
  restoreSite,
  riparianSitePack,
  siteDraft,
  cascadeSitePack,
  seatedSitePack,
  plumeSitePack,
  subalpineSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { installUpland } from "../settlement/joint-survey";
import { examples } from "../../../apps/client/player/examples/catalog";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock, bundledSite } from "../../../apps/client/composition/site-installation";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";

// Actual site 1.4 pin issued before the first independently installed stock.
// Deliberately not read from the active kit or a preset which will be re-authored.
const historical = "ec8e4e5ecc1826b42cb877d268f0cb365a2378331ca9448b97ef4054ca4957af";

it("reopens and replays a stock-only World without consulting newly installed suppliers", async () => {
  const id = "01234567-0000-4000-8000-000000000347";
  const context = allocatePlayerDraft(parseWorldSeed(223), id);
  const { capability, genesis } = await resolvePlayerCatalog(historical, context);
  expect(genesis.catalog).toBe(historical);
  expect(playerCapabilities.filter((v) => v.id === "site")).toHaveLength(1);
  const fields = new Map([
    [
      "sketch",
      JSON.stringify({
        size: 12,
        cellSize: 3,
        style: { period: 0.4, richness: 0.6, hue: 80 },
        relief: 0,
        vegetation: 0,
        lakes: 0,
        rivers: 0,
        samples: [],
        links: [],
        items: [{ id: "residence", form: "shelter", floors: 2 }],
      }),
    ],
  ]);
  const reviewed = await capability.author(context.seed, id, fields);
  expect((await capability.admission(context)).metadata.lock).toBe(historical);
  expect((await capability.review(context, reviewed.command)).hash).toBe(reviewed.hash);
  const recovered = await capability.editFields?.recover(reviewed);
  if (!recovered) throw Error("Missing historical form");
  expect((await capability.author(context.seed, id, recovered)).hash).toBe(reviewed.hash);
  const world = new WorldJournal(genesis);
  const host = await installedWorldGeneration();
  const stop = new AbortController().signal;
  expect(await host.handle(world, reviewed.command, stop)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(genesis, structuredClone(world.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  expect((await restoreSite(cold, undefined, kit)).plan.placed).toMatchObject([
    { id: "residence", form: "house", floors: 2 },
  ]);
  expect(await host.handle(cold, reviewed.command, stop)).toMatchObject({
    kind: "GenerationFinalized",
  });
});

it("treats omitted worker pins as stock only, never as latest or arbitrary editions", async () => {
  expect((await siteForLock(undefined)).metadata.lock).toBe(historical);
  for (const invalid of [null, "", [], "0".repeat(64)]) {
    await expect(siteForLock(invalid)).rejects.toThrow(/edition/);
  }
});

// The new catalog is an actual installation, not an implementation alias for
// the old pin. Re-authoring a stock file preserves its full declarative intent.
const native = "a12ef06018f1b3f9f7fd539d8e9e415c81e26f74a7aa95697fd079601001e5af";
const priorStandard = "5d986077686b698d6b689fa88a88e722c8b7d450a87945551e435c309b1f6262";

it("retains the compact urban catalog without granting new orientation authority", async () => {
  const priorLock = "690d25f9f69cc22ae275429cbe6cef4be8611306a7017ca757291c30c25f755e";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("orientation")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("orientation")).toBeUndefined();
  expect(prior.metadata.packPin("parcelinfill")).toEqual(active.metadata.packPin("parcelinfill"));
  expect(prior.metadata.packPin("rooms")?.version).toMatch(/^1\.1\.0-/u);
}, 20000);

it("cannot change earlier orientation-world street surfaces on cold admission", async () => {
  const priorLock = "f097bac4e64f0a9a6eb0b66e0f9ad3311febd90a068353557ef81bcbae5c4745";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("streetsections")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("streetsections")).toBeUndefined();
  expect(prior.metadata.packPin("orientation")).toEqual(active.metadata.packPin("orientation"));
}, 20000);

it("keeps corner ribbons out of previously authored pedestrian streets", async () => {
  const priorLock = "f90eeb2660fa0d5cb0ce4eaa77dbae4264afd3e050beb75431d336a0342c54e8";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("streetribbons")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("streetribbons")).toBeUndefined();
  expect(prior.metadata.packPin("streetsections")).toEqual(
    active.metadata.packPin("streetsections"),
  );
}, 20000);

it("keeps the original palette reader for pre-alternative worlds", async () => {
  const priorLock = "fd45ef759c64e28c6a200e19e94b32ec8d607a639ad73176332517329f4e135f";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("palette")?.version).toMatch(/^1\.1\.0-/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("palette")?.version).toMatch(/^1\.0\.0-/u);
  expect(prior.metadata.packPin("streetribbons")).toEqual(active.metadata.packPin("streetribbons"));
}, 20000);

it("keeps pre-branch room and palette reader versions exact", async () => {
  const priorLock = "2391c2b10793328c8b0d1662c4b7b4be56dfa1a224cabd276c93e385a2e61d6f";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("rooms")?.version).toMatch(/^1\.6\.0-/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("rooms")?.version).toMatch(/^1\.1\.0-/u);
  expect(prior.metadata.packPin("palette")).toEqual(active.metadata.packPin("palette"));
}, 20000);

it("does not reinterpret prior street frontage as an authored metric turn", async () => {
  const priorLock = "7bb1d19f3ceb48522375bb440afb13245d555afb6fc68e5e0cdb1a760f31b113";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("streetfronts")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("streetfronts")).toBeUndefined();
  expect(prior.metadata.packPin("rooms")?.version).toMatch(/^1\.2\.0-/u);
}, 20000);

it("keeps the previous wet surface and exact metric front readers", async () => {
  const priorLock = "b5e095c7483fa6b4d0bbb34a576fa4c608fad47475e2264a1c9ffba002b6cdd3";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("habitat")?.version).toMatch(/^1\.9\.0-/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("habitat")).toEqual(
    (await installUpland(subalpineSitePack)).metadata.packPin("habitat"),
  );
  expect(prior.metadata.packPin("streetfronts")).toEqual(active.metadata.packPin("streetfronts"));
}, 20000);

it("retains pre-graph rooms for the original cascade catalog", async () => {
  const priorLock = "8978644b6815b9b2e33560d8f9fd663bb25f155d65dd8e3bd139cb106b47f677";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("rooms")?.version).toMatch(/^1\.6\.0-/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("rooms")?.version).toMatch(/^1\.2\.0-/u);
  expect(prior.metadata.packPin("habitat")).toEqual(
    (await installUpland(cascadeSitePack)).metadata.packPin("habitat"),
  );
}, 20000);

it("cannot grant vehicle lanes by reopening a pedestrian catalog", async () => {
  const priorLock = "0e6c5817775ab90397b6f3d761a2874884d72b213709e2fe5f6f8c629326bd3a";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("streetlanes")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("streetlanes")).toBeUndefined();
  expect(prior.metadata.packPin("streetfronts")).toEqual(active.metadata.packPin("streetfronts"));
}, 20000);

it("keeps the previous canopy reader and collector rights byte-exact", async () => {
  const priorLock = "99e5d785600ada195087baf11712c7b4e3ee32c79a9bc971a6ff2e535b6c2dcc";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("habitat")?.version).toMatch(/^1\.9\.0-/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("habitat")?.version).toMatch(/^1\.6\.0-/u);
  expect(prior.metadata.packPin("streetlanes")).toEqual(active.metadata.packPin("streetlanes"));
}, 20000);

it("cannot grant transverse motor lanes to old collector worlds", async () => {
  const priorLock = "97d018339225c09632b5ec9aa17b883ca428710eefb00ccfda3b08c41941a705";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("streetjunctions")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("streetjunctions")).toBeUndefined();
  expect(prior.metadata.packPin("streetlanes")).toEqual(active.metadata.packPin("streetlanes"));
}, 20000);

it("keeps tree-only room stock for the prior motor-junction world", async () => {
  const priorLock = "9517d9349f4293c48bb2809a86b715072c259efdc460c2f6c33b0ab5ed59bc64";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("rooms")?.version).toMatch(/^1\.6\.0-/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("rooms")?.version).toMatch(/^1\.3\.0-/u);
  expect(prior.metadata.packPin("streetjunctions")).toEqual(
    active.metadata.packPin("streetjunctions"),
  );
}, 20000);

it("keeps the previous canopy and single-cycle rooms exact after both providers advance", async () => {
  const priorLock = "4240c4284cfaeb9b1dd30cdd3ec145586ab0a10775ca6d231f6a09731a711ccd";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("habitat")?.version).toMatch(/^1\.9\.0-/u);
  expect(active.metadata.packPin("rooms")?.version).toMatch(/^1\.6\.0-/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("rooms")?.version).toMatch(/^1\.4\.0-/u);
  expect(prior.metadata.packPin("habitat")).toEqual(
    (await installUpland(plumeSitePack)).metadata.packPin("habitat"),
  );
}, 20000);

it("keeps the previous multi-loop and single-owner edition fixed", async () => {
  const priorLock = "e4870febcfddaa8ca865acd748ec39c6a70118e2c1080429fa8bf5039bb14d5e";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("rooms")?.version).toMatch(/^1\.6\.0-/u);
  expect(active.metadata.packPin("urbanpairs")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("rooms")?.version).toMatch(/^1\.5\.0-/u);
  expect(prior.metadata.packPin("urbanpairs")).toBeUndefined();
}, 20000);

it("retains the exact parcel edition without authored urban outlines", async () => {
  const priorLock = "4bedc067e827a04c98a85c15cc1a81e41f7fffd1631bb1b57fdc9d58af5195b6";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("urbanrims")).toBeDefined();
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("urbanrims")).toBeUndefined();
  expect(prior.metadata.packPin("urbanpairs")?.version).toMatch(/^1\.0\.0(?:-|$)/u);
}, 20000);

it("keeps the original cave stock for previously authored outlined districts", async () => {
  const priorLock = "395f0f09e264dbb5b27d23afccba35ae1c664fe12778d301f8ca53e134328d57";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("karst")?.version).toMatch(/^1\.2\.0(?:-|$)/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("karst")?.version).toMatch(/^1\.0\.0(?:-|$)/u);
  expect(prior.metadata.packPin("urbanrims")?.version).toMatch(/^1\.0\.0(?:-|$)/u);
}, 20000);

it("retains the incised cave edition before the oblique promenade extension", async () => {
  const priorLock = "34acfa8591a03aa18621842bcdb2c89087e1179a68f26f6685030d34ea75dda9";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("urbanrims")?.version).toMatch(/^1\.3\.0(?:-|$)/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("urbanrims")?.version).toMatch(/^1\.0\.0(?:-|$)/u);
  expect(prior.metadata.packPin("karst")).toEqual(active.metadata.packPin("karst"));
}, 20000);

it("retains the exact oblique edition before measured sidewalk widths", async () => {
  const priorLock = "a454a19a2efa7ed43a2589bc9ef71b269b3f6c743b4169c0e526ab19de6f1374";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("urbanrims")?.version).toMatch(/^1\.3\.0(?:-|$)/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("urbanrims")?.version).toMatch(/^1\.1\.0(?:-|$)/u);
  expect(prior.metadata.packPin("karst")).toEqual(active.metadata.packPin("karst"));
}, 20000);

it("retains the exact measured sidewalk edition before shared side grade", async () => {
  const priorLock = "96649ca95f301b26392010503713c38385a0a854b9f96d2e9ccf1abe8f642db3";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("urbanpairs")?.version).toMatch(/^1\.1\.0(?:-|$)/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("urbanpairs")?.version).toMatch(/^1\.0\.0(?:-|$)/u);
  expect(prior.metadata.packPin("urbanrims")?.version).toMatch(/^1\.2\.0(?:-|$)/u);
}, 20000);

it("retains the exact graded district edition before signed frontier vegetation seats", async () => {
  const priorLock = "31405eea95949d8d0924c359cd349d063a73e7a0e41c788501a4cdb4d11c3f2f";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("habitat")?.version).toMatch(/^1\.9\.0(?:-|$)/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("habitat")?.version).toMatch(/^1\.8\.0(?:-|$)/u);
  expect(prior.metadata.packPin("urbanpairs")).toEqual(active.metadata.packPin("urbanpairs"));
}, 20000);

it("retains the exact frontier seats before the frontage continuity preference", async () => {
  const priorLock = "13e4fde01ef0f28f54263d20b4be1a4a34b531a4ddfb02ff82d3fa8b2b135b18";
  const [active, prior] = await Promise.all([bundledSite(), siteForLock(priorLock)]);
  expect(active.metadata.lock).not.toBe(priorLock);
  expect(active.metadata.packPin("urbanrims")?.version).toMatch(/^1\.3\.0(?:-|$)/u);
  expect(prior.metadata.lock).toBe(priorLock);
  expect(prior.metadata.packPin("urbanrims")?.version).toMatch(/^1\.2\.0(?:-|$)/u);
  expect(prior.metadata.packPin("habitat")).toEqual(active.metadata.packPin("habitat"));
}, 20000);

it("exposes both supplier vocabularies on the same installation used by shipped inputs", async () => {
  const fresh = await bundledSite();
  for (const namespace of ["built", "move"]) {
    expect(fresh.metadata.packPin(namespace)).toBeDefined();
    expect((await siteForLock(historical)).metadata.packPin(namespace)).toBeUndefined();
  }
  const concrete = await siteForLock(native);
  const context = allocatePlayerDraft(
    parseWorldSeed(50301),
    "00000000-0000-4000-8000-000000000002",
  );
  const { capability } = await resolvePlayerCatalog(native, context);
  const overview = await capability.promptExtensions?.();
  expect(overview?.lock).toBe(concrete.metadata.lock);
  expect(overview?.packs.built).toContain("Residential housing");
  expect(overview?.packs.move).toContain("Public transit");
  const original = await resolvePlayerCatalog(historical, context);
  expect(await original.capability.promptExtensions?.()).toBeUndefined();
});

it.each(["market", "shift"])(
  "replays shipped %s through its own active recipe pins",
  async (id) => {
    const example = examples.find((e) => e.id === id);
    if (!example) throw Error("Missing site input");
    const preset = readGenerationPreset(example.source);
    const ctx = allocatePlayerDraft(preset.seed, "00000000-0000-4000-8000-000000000003");
    const { capability, genesis } = await resolvePlayerCatalog(preset.lock, ctx);
    const { metadata, authority } = await capability.admission(ctx);
    const { command } = await preset.rebind(metadata, authority, parseDurableId("test:link", ""));
    const writer = new WorldJournal(genesis);
    const result = await (
      await installedWorldGeneration()
    ).handle(writer, command, new AbortController().signal);
    expect(result.kind).toBe("Committed");
    const cold = WorldJournal.recover(genesis, structuredClone(writer.captureRootCheckpoint()));
    const kit = await siteForLock(cold.head().catalog);
    const { plan } = await restoreSite(cold, undefined, kit);
    if (id === "market") {
      // 529 cells × 6–13% permits 32–68 cells. A metric dwelling at 3m
      // resolution needs 25 cells, not a single placeholder cell.
      const houses = plan.placed.filter((p) => p.form === "built:Dwelling");
      expect(houses).toHaveLength(2);
      expect(houses.reduce((n, p) => n + p.width * p.depth, 0)).toBe(50);
    } else {
      expect(plan.placed.map((p) => p.form).sort()).toEqual([
        "built:Apartments",
        "built:Factory",
        "built:Shop",
        "move:Bus",
        "move:Car",
        "move:Lorry",
      ]);
      for (const piece of plan.placed) {
        const [owner] = piece.form.split(":");
        expect(cold.read().asset(parseDurableId("site:" + piece.id, ""))?.recipe).toMatchObject({
          outputType: piece.form,
          packageDigest: kit.metadata.packPin(owner ?? "")?.digest,
        });
      }
    }
  },
  30000,
);

it("retains the building/vehicle edition in authoring, dispatch, workers and replay without widening its field grammar", async () => {
  const active = await bundledSite(),
    previous = await siteForLock(native);
  expect(active.metadata.lock).not.toBe(native);
  for (const namespace of ["district", "hollow"]) {
    expect(active.metadata.packPin(namespace)).toBeDefined();
    expect(previous.metadata.packPin(namespace)).toBeUndefined();
  }
  const id = "00000000-0000-4000-8000-000000000052";
  const ctx = allocatePlayerDraft(parseWorldSeed(173), id);
  const { capability, genesis } = await resolvePlayerCatalog(native, ctx);
  const next = await resolvePlayerCatalog(active.metadata.lock, ctx);
  expect((await next.capability.promptExtensions?.())?.packs.hollow).toContain(
    "Underground exploration",
  );
  expect((await capability.promptExtensions?.())?.packs.hollow).toBeUndefined();
  const base = {
    size: 21,
    cellSize: 4,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { period: 0.67, richness: 0.45, hue: 70 },
    items: [{ id: "eaves", form: "built:Housing" }],
    links: [],
    samples: [],
  };
  const field = (value: unknown) => new Map([["sketch", JSON.stringify(value)]]);
  const regional = {
    ...base,
    zones: [
      {
        id: "valley",
        vertices: [
          [3, 3],
          [18, 3],
          [18, 18],
          [3, 18],
        ],
      },
    ],
    features: [{ id: "arc", kind: "river", zones: ["valley"], crossing: true }],
  };
  await expect(capability.author(ctx.seed, id, field(regional))).rejects.toThrow();
  const issued = await capability.author(ctx.seed, id, field(base));
  const recovered = await capability.editFields?.recover(issued);
  if (!recovered) throw Error("Lost native edition");
  expect((await capability.author(ctx.seed, id, recovered)).hash).toBe(issued.hash);
  const journal = new WorldJournal(genesis),
    host = await installedWorldGeneration();
  expect(await host.handle(journal, issued.command, new AbortController().signal)).toMatchObject({
    kind: "Committed",
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  expect(cold.head().catalog).toBe(native);
  const restored = await restoreSite(cold, undefined, await siteForLock(cold.head().catalog));
  expect(restored.plan.placed.find((p) => p.id === "eaves")?.form).toMatch(/^built:/u);
  const modern = await next.capability.author(ctx.seed, id, field(regional));
  expect(modern.command).toContain("district:cross");
  await expect(capability.review(ctx, modern.command)).rejects.toThrow();
  // Prepending an advanced row is normal. Its feature declaration may come later
  // in the wire, and the map must never rewrite the user's requirement identity.
  const unbound = await next.capability.author(
    ctx.seed,
    id,
    field({ ...regional, features: [{ id: "arc", kind: "river" }] }),
  );
  const reference = '{"id":"landing","op":"district:cross","args":["arc",{"shape":"zone.valley"}]}';
  const advanced = await next.capability.review(
    ctx,
    unbound.command.replace('"constraints":[', '"constraints":[' + reference + ","),
  );
  const links = await next.capability.editFields?.link?.(advanced);
  if (!links) throw Error("Missing linked regional assignment");
  expect(links.descriptors.map((d) => d.text)).toEqual([reference]);
  expect((await links.author(ctx.seed, id, links.fields)).hash).toBe(advanced.hash);
}, 20000);

it("keeps the retired district catalog exact while joining the signed street, watershed and crossing grants", async () => {
  const regional = "abaeac005418eba2f603f21d04d2822d0684685f36caebd068ae0dba1f1fd840";
  const previous = await siteForLock(regional);
  const active = await bundledSite();
  // The old Standard is still the same byte-addressed installation, not
  // a formerly saved recipe interpreted through the new feeder authority.
  const former = await siteForLock(priorStandard);
  expect((await installUpland(riparianSitePack)).metadata.lock).toBe(former.metadata.lock);
  expect(active.metadata.lock).not.toBe(priorStandard);
  expect(active.feeders).toBe(true);
  expect(former.feeders).toBeUndefined();
  expect(former.metadata.packPin("feeder")).toBeUndefined();
  for (const packageName of ["built", "move", "district", "hollow", "regional", "traverse"])
    expect(active.metadata.packPin(packageName)).toEqual(former.metadata.packPin(packageName));
  // The terrain upgrade is intentional. Both editions must still select their
  // own exact provider manifests; reopening the old World must not gain 1.9.0.
  const oldTerrain = former.metadata.packPin("habitat"),
    newTerrain = active.metadata.packPin("habitat");
  expect(oldTerrain?.version).toMatch(/^1\.2\.1-[0-9a-f]{64}$/u);
  expect(newTerrain?.version).toMatch(/^1\.9\.0-[0-9a-f]{64}$/u);
  expect(newTerrain).toEqual((await installUpland(seatedSitePack)).metadata.packPin("habitat"));
  expect(newTerrain?.digest).not.toBe(oldTerrain?.digest);
  for (const edition of [historical, native, regional]) {
    const grant = await siteForLock(edition);
    expect(grant.metadata.lock).toBe(edition);
    for (const name of ["traverse", "regional", "habitat"])
      expect(grant.metadata.packPin(name)).toBeUndefined();
  }
  for (const name of ["district", "hollow", "built", "move"]) {
    expect(previous.metadata.packPin(name)).toBeDefined();
    expect(active.metadata.packPin(name)).toEqual(previous.metadata.packPin(name));
  }
  for (const name of ["traverse", "regional", "habitat"])
    expect(active.metadata.packPin(name)).toBeDefined();
  const id = "00000000-0000-4000-8000-000000000408";
  const context = allocatePlayerDraft(parseWorldSeed(842710), id);
  const { capability, genesis } = await resolvePlayerCatalog(active.metadata.lock, context);
  const past = await resolvePlayerCatalog(regional, context);
  const shape = {
    size: 17,
    cellSize: 4.2,
    relief: 1.2,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.6, richness: 0.45, hue: 32 },
    zones: [
      {
        id: "isle",
        vertices: [
          [2, 2],
          [15, 3],
          [15, 14],
          [1, 15],
        ],
      },
    ],
    features: [{ id: "beck", kind: "river", crossing: true, zones: ["isle"] }],
    items: [
      { id: "out", form: "trade" },
      { id: "back", form: "trade" },
    ],
    samples: [],
    courses: [
      {
        id: "west",
        layer: "road",
        vertices: [
          [0, 12],
          [2, 12],
        ],
      },
    ],
    links: [{ from: "out", to: "back", kind: "connect", distance: 1, via: "beck" }],
    frontages: [
      {
        id: "mill",
        type: "built:Housing",
        min: [-57, -12],
        end: [-2, 24],
        count: [1, 1],
        floors: [1, 1],
      },
    ],
  };
  const fields = new Map([["sketch", JSON.stringify(shape)]]);
  const signedOnly = new Map([["sketch", JSON.stringify({ ...shape, links: [] })]]);
  await expect(past.capability.author(context.seed, id, signedOnly)).rejects.toThrow();
  const assigned = await capability.author(context.seed, id, fields);
  expect(assigned.command).toContain("regional:frontage");
  expect(assigned.command).toContain("traverse:via");
  const reopened = await capability.editFields?.recover(assigned);
  if (!reopened) throw Error("Combined grant lost map controls");
  expect((await capability.author(context.seed, id, reopened)).hash).toBe(assigned.hash);
  const writer = new WorldJournal(genesis);
  const host = await installedWorldGeneration();
  const result = await host.handle(writer, assigned.command, new AbortController().signal);
  expect(result.kind).toBe("Committed");
  const cold = WorldJournal.recover(genesis, structuredClone(writer.captureRootCheckpoint()));
  const { plan, request } = await restoreSite(
    cold,
    undefined,
    await siteForLock(cold.head().catalog),
  );
  expect(request.frontages).toEqual(shape.frontages);
  expect(request.links.filter((link) => link.via)).toEqual(shape.links);
  expect(plan.districts).toHaveLength(1);
  expect(plan.districts?.[0]?.front[0]).toBeLessThan(0);
}, 30000);

it("keeps the prior ordinary Standard checkpoint and original writer pins byte-exact", async () => {
  const stop = new AbortController().signal;
  const context = allocatePlayerDraft(
    parseWorldSeed(39311),
    "d01fdbf5-8c3b-42a6-8160-230356d3aafb",
  );
  const { capability, genesis } = await resolvePlayerCatalog(priorStandard, context);
  expect((await capability.admission(context)).metadata.lock).toBe(priorStandard);
  const request = siteDraft(genesis, {
    size: 12,
    cellSize: 3.5,
    style: { period: 0.61, richness: 0.34, hue: 28 },
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    samples: [],
    links: [],
    items: [{ id: "stall", form: "trade", pin: [8, 4] }],
  });
  const journal = new WorldJournal(genesis);
  const host = await installedWorldGeneration();
  expect(await host.handle(journal, request, stop)).toMatchObject({ kind: "Committed" });
  const saved = journal.captureRootCheckpoint();
  // Measured on the unchanged shipped Standard (6def049), before the optional
  // provider was activated. Compare the event and command receipt prefixes too.
  expect(await canonicalHash(saved)).toBe(
    "d159f10390511ab3c6e8e4ee0aa18d7b5e3bfa5638dd448563a720b9562cdcc5",
  );
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  const edition = await siteForLock(cold.head().catalog);
  expect(edition.metadata.lock).toBe(priorStandard);
  expect((await restoreSite(cold, undefined, edition)).plan.placed).toHaveLength(2);
  expect(await host.handle(cold, request, stop)).toMatchObject({ kind: "GenerationFinalized" });
  expect(cold.captureRootCheckpoint()).toEqual(saved);
});
