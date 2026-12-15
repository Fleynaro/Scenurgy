import type { GalleryBuilder } from "@scenurgy/asset-sdk";
// Use the checked-out gallery, like Models discovery, even before npm refreshes workspace links.
import automobiles from "../../../../asset-packs/russia/automobiles/gallery";
import { juggernautGallery } from "@scenurgy/star-wars-pack/vehicles/juggernaut";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { supportsDrive, type RoadModel } from "../drive-catalog";

// Keep provider dependencies below the garage/worker boundary. Catalogue
// admission in the vector editor must not load even a lazy builder edge.
const cards = new Map<RoadModel, GalleryBuilder>();
for (const [pack, entries] of Object.entries({
  vehicles,
  russia: automobiles,
  "star-wars": [juggernautGallery],
})) {
  for (const card of entries) {
    const key = pack + "/" + card.id;
    if (!supportsDrive(key)) continue;
    if (cards.has(key)) throw Error("Duplicate drive provider: " + key);
    cards.set(key, card);
  }
}

/** @param model - Fully qualified Models key; leaf names are pack-local.
 * @returns The exact installed card for garage validation and worker assembly.
 * Never substitute another car if a pack or preset inventory is missing. */
export function resolveRoadCard(model: RoadModel): GalleryBuilder {
  const card = cards.get(model);
  if (!card?.presets.length) throw Error("The selected road vehicle is not installed: " + model);
  return card;
}
