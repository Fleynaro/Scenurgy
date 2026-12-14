import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { fixtures, transitManifest } from "./index";
/** The trusted Models browser discovers these independently of any world plan. */
const cards: readonly GalleryBuilder[] = fixtures.map((f) => f.card(transitManifest));
export default stagedGallery(cards, { profile: "deck", floor: "matte" });
