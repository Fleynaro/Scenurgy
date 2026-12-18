import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./track.source.json";
import baked from "./track.generated.json";

const cells:Readonly<Record<string,readonly number[][][]>>=baked.cells;
export const westMulyankaLoopBounds=baked.bounds;
export const westMulyankaLoopMetrics=baked.metrics;
export const westMulyankaLoopSource=source;

/** The original missing ranges (8..30 and 32..39) of 11437415, in world
 * coordinates. Geometry alone: no changed footways, gameplay or water.
 * @param d destination metric geometry accumulator at any LOD.
 * @param cell optional 96-m game cell owner.
 * @returns Number of submitted triangles. */
export function drawWestMulyankaLoopCompletion(d:Survey,cell?:string):number{
 let total=0;
 const at=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];
 for(const [id,tris] of Object.entries(cells)){
  if(cell!==undefined&&id!==cell)continue;
  const key="kondratovo.expansion.westMulyankaLoop."+source.source.id+"."+id;
  for(const [a,b,c] of tris)d.tri(key,"sourceTrackLayout","vergeDirtTread",at(a!),at(b!),at(c!),[0,1,0]);
  total+=tris.length;
 }
 return total;
}
