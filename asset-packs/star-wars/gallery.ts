import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import arclight from "./cruiser/gallery";
import venator from "./venator/gallery";

/** Trusted preview discovery entry, loaded by the Model library worker. */
export default [arclight, venator] satisfies readonly GalleryBuilder[];
