import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  type SiteSketch,
  type SiteSample,
  solveSite,
  buildSiteGeometry,
  verifySite,
} from "@scenurgy/settlement-pack";
import {
  siteSeed,
  hillsideIssue,
  hillsideSitePack,
  seatedSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { surveyFoliage } from "./slope-evidence";

const upland = {
  size: 17,
  vegetation: 0.91,
  cellSize: 1,
  relief: 40,
  rivers: 0,
  lakes: 0,
  items: [],
  links: [],
  samples: [],
  style: { period: 0.2, richness: 0.3, hue: 77 },
} satisfies SiteSketch;
it("keeps a sharp summit inside its own jittered crown check", async () => {
  const { stock } = await installSiteProviders([hillsideSitePack]);
  for (const [seed, cellSize] of [
    [239807, 1],
    [1199625, 1.15],
    [4079079, 1],
    [5518806, 1.71],
  ] as const) {
    const trial = solveSite({ ...upland, seed, cellSize }, { stock });
    if (trial.kind !== "Witness") throw Error(trial.detail);
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(trial.plan, detail, 0, upland.size, undefined, stock);
      const measured = surveyFoliage([{ mesh, offset: [0, 0] }], cellSize);
      expect(measured.size).toBeGreaterThan(64);
      expect([...measured.values()].filter((v) => v.buried)).toHaveLength(0);
    }
  }
}, 20000);
it.each([
  { world: 7918353, tier: "near" },
  { world: 7918357, tier: "far" },
] as const)(
  "declines a deep planted sink at $tier without editing the pinned forest",
  async ({ world, tier }) => {
    const kit = await installSiteProviders([hillsideSitePack]);
    const seed = await siteSeed(parseWorldSeed(world), kit.pin.version);
    const samples: SiteSample[] = Array.from({ length: 9 }, (_, i) => ({
      at: [7 + (i % 3), 7 + Math.floor(i / 3)],
      layer: "height",
      value: i === 4 ? 0 : 1,
    }));
    samples.push({ at: [8, 8], layer: "forest", value: 1 });
    const sketch = { ...upland, samples, rivers: 1 },
      request = { seed, ...sketch };
    const old = await installSiteProviders([seatedSitePack]);
    const legacy = solveSite(request, { stock: old.stock });
    if (legacy.kind !== "Witness") throw Error(legacy.detail);
    expect(legacy.plan.tiles[8 + 17 * 8]).toMatchObject({ vegetation: 1, y: 0 });
    const issue = hillsideIssue(legacy.plan);
    expect(issue).toMatchObject({ cause: "BuriedCrown", at: [8, 8], detail: tier });
    if (issue?.cause !== "BuriedCrown") throw Error("Missing diagnostic");
    const candidate = buildSiteGeometry(legacy.plan, tier, 0, upland.size, undefined, kit.stock);
    const observed = surveyFoliage([{ mesh: candidate, offset: [0, 0] }], 1);
    expect(issue.depth).toBeGreaterThan(1);
    expect(observed.get("8:8")?.low).toBeCloseTo(-issue.depth, 4);
    expect(verifySite(request, legacy.plan, kit.stock)).toBe(false);
    expect(solveSite(request, { stock: kit.stock })).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    const genesis = {
      world: parseDurableId("survey:sink", ""),
      timeline: parseDurableId("survey:principal", ""),
      seed: parseWorldSeed(world),
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
      catalog: kit.metadata.lock,
    };
    const journal = new WorldJournal(genesis),
      snapshot = journal.read();
    const host = await siteGeneration(journal, undefined, { installation: kit });
    const result = await host.handle(
      canonicalJson(siteDraft(genesis, sketch)),
      new AbortController().signal,
    );
    expect(result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    expect(journal.read()).toBe(snapshot);
  },
);

it("seals the response strength and rejects unsupported woodland contracts", async () => {
  const profile = hillsideSitePack.landscape;
  if (!profile) throw Error("Missing hillside contract");
  for (const crownFit of [-0.01, 1.001, Number.NaN, Number.POSITIVE_INFINITY])
    await expect(
      installSiteProviders([{ ...hillsideSitePack, landscape: { ...profile, crownFit } }]),
    ).rejects.toThrow();
  await expect(
    installSiteProviders([
      { ...hillsideSitePack, landscape: { ...profile, finish: "woodland/v4" } },
    ]),
  ).rejects.toThrow();
  const retained = await installSiteProviders([seatedSitePack]);
  const custom = await installSiteProviders([
    { ...seatedSitePack, landscape: { ...profile, version: "1.9.0", crownFit: 0.45 } },
  ]);
  expect(custom.metadata.lock).not.toBe(retained.metadata.lock);
});
