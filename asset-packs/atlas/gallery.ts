import kestrel from "./courier/gallery";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
export default [kestrel] satisfies readonly GalleryBuilder[];
