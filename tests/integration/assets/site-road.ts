import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { type SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration, restoreSite } from "@scenurgy/settlement-pack/specialists";

const signal = new AbortController().signal;
const sketch: SiteSketch = {
  size: 15,
  cellSize: 4.3,
  relief: 1.2,
  vegetation: 0.4,
  rivers: 0,
  lakes: 0,
  style: { period: 0.2, richness: 0.58, hue: 28 },
  links: [],
  items: [],
  samples: [0, 1, 2].map((x) => ({ at: [x, 7], layer: "road", value: 1 })),
  frontages: [
    {
      id: "orchard",
      type: "built:Housing",
      min: [-14, 0],
      end: [0, 15],
      count: [1, 1],
      floors: [1, 1],
    },
  ],
};

// Rotate every request, including the district bounds, not a published
// mesh. The north run uses another pitch, seed and carrier station.
export async function roadSurvey(north: boolean) {
  const demand: SiteSketch = north
    ? {
        ...sketch,
        cellSize: 3.8,
        samples: [0, 1, 2].map((z) => ({ at: [9, z], layer: "road", value: 1 })),
        frontages: [
          {
            id: "orchard",
            type: "built:Housing",
            min: [0, -14],
            end: [15, 0],
            count: [1, 1],
            floors: [1, 1],
          },
        ],
      }
    : sketch;
  const kit = await bundledSite();
  const root = {
    world: parseDurableId("turn:one", ""),
    timeline: parseDurableId("test:lease", ""),
    seed: parseWorldSeed(north ? 128 : 127),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root),
    host = await siteGeneration(journal, undefined, { installation: kit });
  const result = await host.handle(canonicalJson(siteDraft(root, demand)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan } = await restoreSite(cold, undefined, kit);
  return { request, plan, kit, catalog: root.catalog, stock: kit.stock, seed: String(root.seed) };
}
