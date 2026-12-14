import {
  cascadeSitePack,
  contourSitePack,
  highlandSitePack,
  plumeSitePack,
  riparianSitePack,
  subalpineSitePack,
} from "./specialists/site/habitat";
import { scopedPaletteSitePack } from "./specialists/site/palette";
import { erodedKarstSitePack, karstSitePack } from "./specialists/site/karst";
import {
  urbanAxisSitePack,
  urbanPairSitePack,
  urbanRimSitePack,
  urbanWalkSitePack,
} from "./specialists/site/regional";

/** Earlier authenticated provider editions remain readers, never fresh offers. */
export default [
  riparianSitePack,
  highlandSitePack,
  subalpineSitePack,
  cascadeSitePack,
  contourSitePack,
  plumeSitePack,
  scopedPaletteSitePack,
  karstSitePack,
  erodedKarstSitePack,
  urbanRimSitePack,
  urbanWalkSitePack,
  urbanAxisSitePack,
  urbanPairSitePack,
] as const;
