import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { discover } from "../apps/client/gallery/catalog";
import { authoredPicture, packagedPicture } from "../apps/client/gallery/preview-picture";
import { discoverWardrobe, type WardrobeModule } from "../apps/client/gallery/wardrobe-registry";

// Mirror the Gallery worker's installed inventory. Enumerating descriptors
// deliberately does not invoke any provider or allocate a preview canvas.
const { catalog } = await discoverWardrobe(
  discover(import.meta.glob<{ default: readonly GalleryBuilder[] }>("../asset-packs/*/gallery.ts")),
  import.meta.glob<WardrobeModule>("../asset-packs/*/wearables.ts"),
);
const manual = catalog.items.filter(({ heavy }) => heavy);
const withRender = manual.filter((card) => packagedPicture(card) !== undefined);
const offlineDefault = withRender.filter((card) => packagedPicture(card)?.cpuDefault);
const authored = withRender.filter((card) => authoredPicture(card) !== undefined);
const firstPresetTile = authored.filter(
  ({ previewImage, presetSheet }) => !previewImage && presetSheet,
);
const explicitCapture = authored.filter((card) => !firstPresetTile.includes(card));
const missing = manual.filter((card) => !withRender.includes(card));
const byPack = new Map<string, { key: string; name: string }[]>();
for (const { pack, key, name } of missing) {
  const records = byPack.get(pack) ?? [];
  records.push({ key, name });
  byPack.set(pack, records);
}
console.log(
  JSON.stringify(
    {
      cards: catalog.items.length,
      manual: manual.length,
      withRender: withRender.length,
      firstPresetTile: firstPresetTile.length,
      explicitCapture: explicitCapture.length,
      offlineDefault: offlineDefault.length,
      withoutRender: missing.length,
      missingByPack: Object.fromEntries(byPack),
      warnings: catalog.warnings,
    },
    null,
    2,
  ),
);
