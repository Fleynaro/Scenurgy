import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import arclight from "./cruiser/gallery";
import deathStar from "./death-star/gallery";
import invisibleHand from "./invisible-hand/gallery";
import laat from "./laat/gallery";
import millenniumFalcon from "./millennium-falcon/gallery";
import munificent from "./munificent/gallery";
import imperial from "./star-destroyer/gallery";
import venator from "./venator/gallery";

/** Trusted preview discovery entry, loaded by the Model library worker. */
export default [
  arclight,
  venator,
  invisibleHand,
  millenniumFalcon,
  deathStar,
  laat,
  munificent,
  imperial,
] satisfies readonly GalleryBuilder[];
