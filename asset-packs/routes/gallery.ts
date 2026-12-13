import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import bridges from "./bridges/gallery";
import roadway from "./roadway/gallery";
import { railBuilder } from "./rail";
import { levelCrossingBuilder } from "./rail/crossing";
import { pedestrianGallery } from "./pedestrian";

// The Models worker auto-discovers this pack. These are previews, not World authorizations.
const cards = [
  ...bridges,
  ...roadway,
  railBuilder,
  levelCrossingBuilder,
  pedestrianGallery,
] satisfies readonly GalleryBuilder[];

export default stagedGallery(cards, { profile: "landscape" });
