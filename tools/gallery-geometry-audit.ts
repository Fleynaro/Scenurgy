// This is a discovery audit of installed Models cards, not a render benchmark.
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { discover } from "../apps/client/gallery/catalog";
import { discoverWardrobe, type WardrobeModule } from "../apps/client/gallery/wardrobe-registry";

const { catalog } = await discoverWardrobe(
  discover(import.meta.glob<{ default: readonly GalleryBuilder[] }>("../asset-packs/*/gallery.ts")),
  import.meta.glob<WardrobeModule>("../asset-packs/*/wearables.ts"),
);
if (catalog.warnings.length) throw Error(catalog.warnings.join("\n"));

type PackReport = { adjustable: string[]; fixed: string[] };
const report = new Map<string, PackReport>();
for (const card of [...catalog.items].sort((a, b) => a.key.localeCompare(b.key))) {
  const group = report.get(card.pack) ?? { adjustable: [], fixed: [] };
  (card.geometryQuality ? group.adjustable : group.fixed).push(card.key);
  report.set(card.pack, group);
}
console.log(
  JSON.stringify(
    {
      total: catalog.items.length,
      adjustable: catalog.items.filter((x) => x.geometryQuality).length,
      packs: Object.fromEntries(report),
    },
    null,
    2,
  ),
);
