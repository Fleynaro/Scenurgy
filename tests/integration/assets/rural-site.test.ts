import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { buildSiteGeometry, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";

const session = "8afe8ee0-c9ed-4ca1-9ea4-82b8d1280b9a";
const signal = new AbortController().signal;
const size = 23;
const fittings = [
  "HayBale",
  "Glasshouse",
  "Trellis",
  "Windpump",
  "StockTrough",
  "WellHead",
] as const;
const previousStandard = "bee2e6e256a74ba94c0470172c78f13ccb668a2ce49a8e9dc47328665660ceb7";

it("never gives a retained Standard catalog new construction authority", async () => {
  const [active, old] = await Promise.all([bundledSite(), siteForLock(previousStandard)]);
  expect(old.metadata.lock).toBe(previousStandard);
  expect(active.metadata.lock).not.toBe(previousStandard);
  expect(active.metadata.packPin("rural-fittings")?.namespace).toBe("rural-fittings");
  expect(old.metadata.packPin("rural-fittings")).toBeUndefined();
  expect(old.metadata.packPin("habitat")?.version).toMatch(/^1\.2\.1-/u);
});

it.each([
  { seed: 52910, period: 0.22, richness: 0.63, transpose: false },
  { seed: 834053, period: 0.77, richness: 0.09, transpose: true },
])(
  "generates static rural stock and a real house through the normal composer at seed $seed",
  async (input) => {
    const coordinate = ([x, z]: Cell): Cell => (input.transpose ? [z, x] : [x, z]);
    const sketch: SiteSketch = {
      size,
      cellSize: 6.5,
      style: { period: input.period, richness: input.richness, hue: 184 },
      relief: 2.1,
      vegetation: 0.2,
      rivers: 0,
      lakes: 0,
      samples: [],
      links: [],
      items: [
        { id: "house", form: "built:Housing", pin: coordinate([14, 15]), floors: 1 },
        ...fittings.map((name, i) => ({
          id: name.toLowerCase(),
          form: `rural-fittings:${name}` as const,
          pin: coordinate([4 + (i % 3) * 3, 5 + Math.floor(i / 3) * 4]),
        })),
      ],
    };
    const catalog = (await bundledSite()).metadata.lock;
    const draft = allocatePlayerDraft(parseWorldSeed(input.seed), session);
    const { capability, genesis } = await resolvePlayerCatalog(catalog, draft);
    const command = await capability.author(
      draft.seed,
      session,
      new Map([["sketch", canonicalJson(sketch)]]),
    );
    const writer = await installedWorldGeneration();
    const journal = new WorldJournal(genesis);
    const result = await writer.handle(journal, command.command, signal);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const kit = await siteForLock(catalog);
    const { plan } = await restoreSite(cold, undefined, kit);
    expect(plan.placed.find((p) => p.id === "house")?.form).toBe("built:Dwelling");
    const near = buildSiteGeometry(plan, "near", 0, size, undefined, kit.stock);
    const far = buildSiteGeometry(plan, "far", 0, size, undefined, kit.stock);
    for (const type of fittings) {
      const id = type.toLowerCase();
      expect(plan.placed.find((p) => p.id === id)?.form).toBe("rural-fittings:" + type);
      const streams = [near, far].map((geom) =>
        geom.batches.flatMap((b) => b.parts.filter((part) => part.owner === id)),
      );
      const faces = streams.map((parts) => parts.reduce((sum, part) => sum + part.faceCount, 0));
      expect(faces[1]).toBeGreaterThan(30);
      expect(faces[0]).toBeGreaterThan(faces[1] ?? 0);
    }
  },
  20000,
);
