
import {createSuvorovaStrip} from "../../15-21491-9903/suvorova-field-tail";
import geometry from "./surface.generated.json";
import source from "./source.json";

/** Adjacent mapping page: the road and east walk each have their own source
 * seam. Exact recorded endpoints are retained and no later portion is assumed. */
export const suvorovaSouthSeamGeometry=geometry,suvorovaSouthSeamSource=source;
export const {draw:drawSuvorovaSouthSeam,bounds:suvorovaSouthSeamBounds,cells:suvorovaSouthSeamCells}=
 createSuvorovaStrip(geometry,"suvorova.southSeam");
