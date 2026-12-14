import bevel from "./geometry/gallery";
import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
const cards = [bevel] satisfies readonly GalleryBuilder[];

export default stagedGallery(cards, { profile: "deck", floor: "matte" });
