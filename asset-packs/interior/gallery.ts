import chair from "./builders/chair/gallery";
import table from "./builders/table/gallery";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
export default [chair, table] satisfies readonly GalleryBuilder[];
