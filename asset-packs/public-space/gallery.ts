import { stagedGallery } from "@scenurgy/asset-sdk";
import { fixtures, publicSpaceManifest } from "./index";
/** Trusted Models discovery only; selecting a card never grants World placement. */
const cards = fixtures.map((f) => f.card(publicSpaceManifest));

export default stagedGallery(cards, { profile: "landscape" });
