import tidemark from "./courier/gallery";
import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
const cards = [tidemark] satisfies readonly GalleryBuilder[];

export default stagedGallery(cards, { profile: "orbit" });
