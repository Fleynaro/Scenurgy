import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { discover } from "../apps/client/gallery/catalog";
import {
  buildPreview,
  discoverWardrobe,
  type WardrobeModule,
} from "../apps/client/gallery/wardrobe-registry";
import { bindMechanisms } from "../apps/client/gallery/interactions/partition";

// Development census of mechanisms already emitted; never a runtime classifier.
const registry = await discoverWardrobe(
  discover(import.meta.glob<{ default: readonly GalleryBuilder[] }>("../asset-packs/*/gallery.ts")),
  import.meta.glob<WardrobeModule>("../asset-packs/*/wearables.ts"),
);
if (registry.catalog.warnings.length) throw Error(registry.catalog.warnings.join("\n"));
for (const card of [...registry.catalog.items].sort((a, b) => a.key.localeCompare(b.key))) {
  try {
    const input = await buildPreview(registry, card.key);
    const model = bindMechanisms(input);
    console.log(
      JSON.stringify({
        key: card.key,
        status: "built",
        controls:
          model.mechanisms?.controls.map(({ id, path, label }) => ({ id, path, label })) ?? [],
        lightControls:
          model.lightControls?.map(({ id, path, label }) => ({ id, path, label })) ?? [],
        emissionControls:
          model.emissionControls?.map(({ id, path, label }) => ({ id, path, label })) ?? [],
        rigged: !!model.rig,
        fracture: !!model.fracture,
        sourceDraws: input.meshes.length,
        boundDraws: model.meshes.length,
      }),
    );
  } catch (e) {
    process.exitCode = 1;
    console.log(JSON.stringify({ key: card.key, status: "error", cause: String(e) }));
  }
}
