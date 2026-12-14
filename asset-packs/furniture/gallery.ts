import { stagedGallery } from "@scenurgy/asset-sdk";
import cards from "./catalog/gallery";

/** Trusted Gallery discovery, independent of World placement or recipes pinned by Interior. */
export default stagedGallery(cards, { profile: "deck", floor: "matte" });
