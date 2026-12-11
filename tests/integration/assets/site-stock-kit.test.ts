import { expect, it } from "vitest";
import {
  buildSiteGeometry,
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
