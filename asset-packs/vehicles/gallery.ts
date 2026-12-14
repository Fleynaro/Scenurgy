import ships from "./ships/gallery";
import motorcycles from "./motorcycles/gallery";
import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { editable } from "./fabrication/editable";
import trains from "./trains/gallery";
import buses from "./buses/gallery";
import aircraft from "./aircraft/gallery";
import trucks from "./trucks/gallery";
import automobiles from "./automobiles/gallery";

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
