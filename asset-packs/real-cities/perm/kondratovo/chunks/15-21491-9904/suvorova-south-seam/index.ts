
import type {Survey} from "../../../../../construction/observed-model";
import {createSuvorovaStrip} from "../../15-21491-9903/suvorova-field-tail";
import geometry from "./surface.generated.json";
import source from "./source.json";
import {drawSuvorovaRoadside,suvorovaRoadsideBounds} from "./roadside";

/** Adjacent mapping page: the road and east walk each have their own source
 * seam. Exact recorded endpoints are retained and no later portion is assumed. */
export const suvorovaSouthSeamGeometry=geometry,suvorovaSouthSeamSource=source;
const core=createSuvorovaStrip(geometry,"suvorova.southSeam");
export const suvorovaSouthSeamCells=core.cells;
export const suvorovaSouthSeamBounds=Object.fromEntries(core.cells.map(id=>{
 const a=core.bounds[id]!,b=suvorovaRoadsideBounds[id];
 return [id,b?[Math.min(a[0]!,b[0]!),Math.min(a[1]!,b[1]!),Math.max(a[2]!,b[2]!),Math.max(a[3]!,b[3]!)]:a];
})) as Readonly<Record<string,readonly number[]>>;
export function drawSuvorovaSouthSeam(s:Survey,id?:string,overview=false){
 const result=core.draw(s,id,overview);
 if(!overview)drawSuvorovaRoadside(s,id);
 return result;
}
