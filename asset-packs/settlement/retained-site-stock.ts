import { highlandSitePack, riparianSitePack } from "./specialists/site/habitat";

/** Earlier authenticated landscape providers remain readers, never fresh offers. */
export default [riparianSitePack, highlandSitePack] as const;
