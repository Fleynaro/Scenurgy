import ships from "./ships/gallery";
import motorcycles from "./motorcycles/gallery";
import type { Family } from "./fabrication/fracture-stock";
import { withGalleryFracture, stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import trains from "./trains/gallery";
import buses from "./buses/gallery";
import aircraft from "./aircraft/gallery";
import trucks from "./trucks/gallery";
import automobiles from "./automobiles/gallery";

/** @param family - Physical stock and attachment vocabulary. @param entries -
 * Existing inspector cards. @returns An opt-in worker projection; no fracture
 * module or profile table is loaded to browse ordinary vehicles. */
function editable(family: Family, entries: readonly GalleryBuilder[]) {
  return entries.map((card) =>
    withGalleryFracture(card, async (model, values) =>
      (await import("./fabrication/fracture")).vehicleDamage(family, model, values),
    ),
  );
}

// Discovery looks one directory below asset-packs. Keep controls, presets and
// their thumbnail URLs relative to the family that owns them.
const cards = [
  ...editable("automobiles", automobiles),
  ...editable("motorcycles", motorcycles),
  ...editable("trucks", trucks),
  ...editable("buses", buses),
  ...editable("trains", trains),
  ...editable("aircraft", aircraft),
  ...editable("ships", ships),
] satisfies readonly GalleryBuilder[];

export default stagedGallery(cards, { profile: "deck" });
