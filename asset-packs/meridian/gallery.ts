import tidemark from "./courier/gallery";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
export default [tidemark] satisfies readonly GalleryBuilder[];
