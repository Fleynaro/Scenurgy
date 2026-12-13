import ships from "./ships/gallery";
import motorcycles from "./motorcycles/gallery";
import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import trains from "./trains/gallery";
import buses from "./buses/gallery";
import aircraft from "./aircraft/gallery";
import trucks from "./trucks/gallery";
import automobiles from "./automobiles/gallery";

// Discovery looks one directory below asset-packs. Keep controls, presets and
// their thumbnail URLs relative to the family that owns them.
const cards = [
  ...automobiles,
  ...motorcycles,
  ...trucks,
  ...buses,
  ...trains,
  ...aircraft,
  ...ships,
] satisfies readonly GalleryBuilder[];

export default stagedGallery(cards, { profile: "deck" });
