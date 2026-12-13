import { highlandSitePack, riparianSitePack } from "./specialists/site/habitat";
import { scopedPaletteSitePack } from "./specialists/site/palette";

/** Earlier authenticated provider editions remain readers, never fresh offers. */
export default [riparianSitePack, highlandSitePack, scopedPaletteSitePack] as const;
