import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import arclight from "./cruiser/gallery";

/** Trusted preview discovery entry, loaded by the Model library worker. */
export default [arclight] satisfies readonly GalleryBuilder[];
