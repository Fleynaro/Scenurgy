import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { fixtures, streetscapeManifest } from "./index";
/** Gallery auto-discovery calls the same versioned operations as the host. */
const cards: readonly GalleryBuilder[] = fixtures.map((f) => f.card(streetscapeManifest));
export default stagedGallery(cards, { profile: "landscape" });
