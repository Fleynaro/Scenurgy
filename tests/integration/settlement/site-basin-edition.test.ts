import { surveyPigment, SurveyPigment } from "./survey-pigment";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { fingerprint, wetRim } from "./wet-rim";
import {
  basinSitePack,
  habitatSitePack,
  headwaterSitePack,
  installSiteProviders,
  restoreSite,
  siteGeneration,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";

// Captured on 8039659 before the 1.2.1 edit. The original provider could
// not emit a complete mesh on five trials; there is no digest for those.
// The new edition must cover all five and every other trial separately.
it("retains indexed geometry and checks relit colours of the original 67 headwater surveys and 270 signed blocks", async () => {
  const { stock, metadata } = await installSiteProviders([headwaterSitePack]);
  expect(metadata.lock).toBe("3bc3120ab748f73b9ec71ce262858b52de23792101f2b3aabdd9c8223e91fcc6");
  const all = new SurveyPigment();
  let count = 0;
  for (let k = 0; k < 72; k++) {
    if ([19, 23, 31, 42, 60].includes(k)) continue;
    const { geometry, rims } = wetRim(k, stock);
    count += rims.length;
    all.key(String(k) + ":").page(geometry);
    for (const { mesh } of rims) all.page(mesh);
  }
  expect(count).toBe(270);
  expect(all.finish()).toBe(
    "5504da5dbcc3bf9925002482b7290a2ece03e9c3b7d5ba43d5eb02fe68946bc9:9df2216d1e43d4e4de4193f649b7f75ce5a30fc2316ce9f84292d3cb4781dc76",
  );
}, 120000);

// Captured separately from a7828a5 and b97fdc4, before their respective
// successors were written. Basin is byte-identical. The editable habitat
// has the same indexed owner stream plus an explicit post-relight RGB pin.
it.each([
  {
    pack: basinSitePack,
    projection: fingerprint,
    lock: "dbaa1ff67ace867d8fabc8a194cba2eef0b860532d34b1ef9c900b0fb5e78417",
    meshes: [
      "e27b3381ba793064e3da35965e626891afe51ef157d13ec379a68c12eedbc9d6",
      "c6b1a2642743f65b78f35f9f67c8437c04f94b88e70f80bc48992872da84d43d",
    ],
  },
  {
    pack: habitatSitePack,
    projection: surveyPigment,
    lock: "352d47cca9b23fe1c2b215de1ecfbf399246546ce506e411407c270403d365dd",
    meshes: [
      "2ef9560281ae8258ea14ad4f4671e36076aa272e38946ed490885cb4ae50968a:69f19309934225ca58093b55b76c24d02ed2671beb8191475ed62a9a0c1f0b68",
      "519aebcf42401ae9a4c3014ece080fa81f930f92aee55c9d2dd044b1e5f122d0:2572110da1ebe75c30297c08237982b262e559f99f8610801fd4a42d32ceb03e",
    ],
  },
])(
  "cold-restores the optional $pack.version profile, retaining both exact mesh schedules",
  async ({ pack, lock, meshes, projection }) => {
    const installation = await installSiteProviders([pack]);
    const root = {
      world: parseDurableId("valley:earth", ""),
      timeline: parseDurableId("valley:root", ""),
      catalog: installation.metadata.lock,
      seed: parseWorldSeed(712583),
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const writer = new WorldJournal(root);
    const host = await siteGeneration(writer, undefined, { installation });
    const command = canonicalJson(
      siteDraft(root, {
        size: 16,
        cellSize: 3,
        style: { period: 0.34, hue: 75, richness: 0.52 },
        relief: 14,
        vegetation: 0.86,
        rivers: 1,
        lakes: 1,
        items: [{ id: "camp", form: "tent" }],
        links: [],
        samples: [],
      }),
    );
    const decision = await host.handle(command, new AbortController().signal);
    if (decision.kind !== "Committed") throw Error(JSON.stringify(decision));
    const cold = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));
    const restored = await installSiteProviders([pack]);
    const { plan } = await restoreSite(cold, undefined, restored);
    const tiers = (["near", "far"] as const).map((detail) =>
      projection(buildSiteGeometry(plan, detail, 0, plan.size, undefined, restored.stock)),
    );
    expect(root.catalog).toBe(lock);
    expect(tiers).toEqual(meshes);
    const newer = await installSiteProviders([headwaterSitePack]);
    expect(newer.metadata.lock).not.toBe(root.catalog);
    await expect(restoreSite(cold, undefined, newer)).rejects.toThrow();
  },
  20000,
);
