import bevel from "./geometry/gallery";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
export default [bevel] satisfies readonly GalleryBuilder[];
