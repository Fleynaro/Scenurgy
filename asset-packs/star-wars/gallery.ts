import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import arclight from "./cruiser/gallery";
import invisibleHand from "./invisible-hand/gallery";
import millenniumFalcon from "./millennium-falcon/gallery";
import venator from "./venator/gallery";

/** Trusted preview discovery entry, loaded by the Model library worker. */
export default [
  arclight,
  venator,
  invisibleHand,
  millenniumFalcon,
] satisfies readonly GalleryBuilder[];
