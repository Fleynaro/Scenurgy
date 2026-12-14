import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { gallery as cottage } from "./cottage/gallery";
import { gallery as crossing } from "./crossing-deck/gallery";
import { gallery as hall } from "./hall-shell/gallery";
import { gallery as stair } from "./hall-stair/gallery";
import { gallery as pavement } from "./infrastructure/gallery";

const cards = [cottage, crossing, hall, stair, pavement] satisfies readonly GalleryBuilder[];
export default stagedGallery(cards, { profile: "landscape" });
