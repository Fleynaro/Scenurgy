import chair from "./chair/gallery";
import table from "./table/gallery";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
export default [chair, table] satisfies readonly GalleryBuilder[];
