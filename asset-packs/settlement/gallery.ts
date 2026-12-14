import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { gallery as cottage } from "./cottage/gallery";
import { gallery as crossing } from "./crossing-deck/gallery";
import { gallery as hall } from "./hall-shell/gallery";
import { gallery as stair } from "./hall-stair/gallery";
import { gallery as pavement } from "./infrastructure/gallery";
import { surfaceGallery } from "./site/gallery";
import { stockGallery } from "./builders/site/gallery";

/** Optional Studio entry point. No semantic offers or World services consume these examples. */
const cards = [
  ...stockGallery.map((builder, index) => ({ ...builder, featured: index === 0 })),
  cottage,
  crossing,
  hall,
  stair,
  pavement,
  surfaceGallery,
] satisfies readonly GalleryBuilder[];

// Stock categories come from the pack's physical declarations. Loose
// furniture benefits from the joinery deck, not a lawn; all outdoor
// stock and architectural surveys share the same daylight treatment.
export default cards.flatMap((card) =>
  stagedGallery(
    [card],
    card.category === "Furniture" ? { profile: "deck", floor: "matte" } : { profile: "landscape" },
  ),
);
