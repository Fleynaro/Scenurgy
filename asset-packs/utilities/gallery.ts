import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { fixtures, utilitiesManifest } from "./index";
/** Build-time Models discovery, not a permanent World catalog change. */
const cards: readonly GalleryBuilder[] = fixtures.map((f) => f.card(utilitiesManifest));
export default stagedGallery(cards, { profile: "deck", floor: "matte" });
