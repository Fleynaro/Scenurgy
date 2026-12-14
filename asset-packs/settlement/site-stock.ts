import {
  blockStreetSitePack,
  feederBranchesSitePack,
  feederSitePack,
  regionalSitePack,
  urbanBlocksSitePack,
  parcelInfillSitePack,
  streetSectionSitePack,
  streetRibbonSitePack,
  streetFrontSitePack,
  streetLaneSitePack,
  streetJunctionSitePack,
  urbanGradeSitePack,
  urbanContinuitySitePack,
} from "./specialists/site/regional";
import { seatedSitePack } from "./specialists/site/habitat";
import { traverseSitePack } from "./specialists/site/traverse";
import { cavernSitePack } from "./specialists/site/cavern";
import { districtSitePack } from "./specialists/site/district";
import { incisedKarstSitePack } from "./specialists/site/karst";
import { cleftSitePack, foldedSitePack } from "./specialists/site/descent";
import { spatialPaletteSitePack } from "./specialists/site/palette";
import { siteOrientationPack } from "./specialists/site/orientation";

// These independently versioned additions share a distribution package, not a
// semantic identity. Install them through the same checked build boundary as any
// third-party supplier. Neither a save nor a preset can request a runtime import.
export default [
  districtSitePack,
  cavernSitePack,
  traverseSitePack,
  seatedSitePack,
  regionalSitePack,
  feederSitePack,
  feederBranchesSitePack,
  blockStreetSitePack,
  urbanBlocksSitePack,
  parcelInfillSitePack,
  streetSectionSitePack,
  streetRibbonSitePack,
  streetFrontSitePack,
  streetLaneSitePack,
  streetJunctionSitePack,
  urbanGradeSitePack,
  urbanContinuitySitePack,
  incisedKarstSitePack,
  foldedSitePack,
  cleftSitePack,
  spatialPaletteSitePack,
  siteOrientationPack,
] as const;
