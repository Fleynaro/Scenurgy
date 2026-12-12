import {
  feederBranchesSitePack,
  feederSitePack,
  regionalSitePack,
} from "./specialists/site/regional";
import { riparianSitePack } from "./specialists/site/habitat";
import { traverseSitePack } from "./specialists/site/traverse";
import { cavernSitePack } from "./specialists/site/cavern";
import { districtSitePack } from "./specialists/site/district";

// These independently versioned additions share a distribution package, not a
// semantic identity. Install them through the same checked build boundary as any
// third-party supplier. Neither a save nor a preset can request a runtime import.
export default [
  districtSitePack,
  cavernSitePack,
  traverseSitePack,
  riparianSitePack,
  regionalSitePack,
  feederSitePack,
  feederBranchesSitePack,
] as const;
