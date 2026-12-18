import { stagedGallery } from "@scenurgy/asset-sdk";
import { sourceCards, streetCard } from "./perm/kondratovo/surfaces-gallery";
import { buildStreetDressing, featureCards } from "./perm/kondratovo/features";
/** Models automatically discovers this pack; game worlds and archived map tiles never share ownership. */
export default stagedGallery([streetCard(buildStreetDressing),...featureCards,...sourceCards],
  {profile:"landscape",floor:"none",sky:"day"});
