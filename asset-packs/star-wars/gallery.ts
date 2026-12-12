import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import arclight from "./spacecraft/ships/cruiser/gallery";
import deathStar from "./spacecraft/stations/death-star/gallery";
import invisibleHand from "./spacecraft/ships/invisible-hand/gallery";
import laat from "./spacecraft/ships/laat/gallery";
import millenniumFalcon from "./spacecraft/ships/millennium-falcon/gallery";
import munificent from "./spacecraft/ships/munificent/gallery";
import imperial from "./spacecraft/ships/star-destroyer/gallery";
import venator from "./spacecraft/ships/venator/gallery";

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
