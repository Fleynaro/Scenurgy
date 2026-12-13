import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { stock, ruralManifest } from "./index";
/** The existing Models worker discovers these cards. Every preview invokes
 * the linked operation; there is no separate demonstration geometry. */
const cards: readonly GalleryBuilder[] = stock.map((s) => s.card(ruralManifest));
export default stagedGallery(cards, { profile: "landscape" });
