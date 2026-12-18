import type {Survey,XYZ} from "../../../../../construction/observed-model";
import {nominalMulyankaSurfaceY} from "../../15-21492-9901/river-west-surface";
import source from "./surface.source.json";
import baked from "./surface.generated.json";

const cells:Readonly<Record<string,readonly number[][][]>>=baked.cells;
export const northMulyankaSurfaceBounds=baked.bounds;
export const northMulyankaSurfaceMetrics=baked.metrics;
export const northMulyankaSurfaceSource=source;

/** The northern half of the same horizontal hydro_a projection. Only a
 * single geographic edge touches the southern package; no paths or artificial
 * bank terrain are owned here.
 * @param d destination metric geometry accumulator at any LOD.
 * @param cell optional 96-m game cell owner.
 * @returns Number of submitted water triangles. */
export function drawNorthMulyankaSurface(d:Survey,cell?:string):number{
 let total=0;
 const at=(p:number[]):XYZ=>[p[0]!/1000,nominalMulyankaSurfaceY,p[1]!/1000];
 for(const [id,tris] of Object.entries(cells)){
  if(cell!==undefined&&id!==cell)continue;
  const key="kondratovo.expansion.mulyankaNorth."+source.waterId+"."+id;
  for(const [a,b,c] of tris)d.tri(key,"archivedWaterFootprint","stillWaterLayout",at(a!),at(b!),at(c!),[0,1,0]);
  total+=tris.length;
 }
 return total;
}
