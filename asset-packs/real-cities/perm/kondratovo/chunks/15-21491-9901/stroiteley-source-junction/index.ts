import type {Survey} from "../../../../../construction/observed-model";
import data from "./junction.generated.json";
type Box=readonly [number,number,number,number];
/** All strip fragments are already divided at the game-cell lines, so independent
 * loading never duplicates the original pavement at an intersection or seam. */
export const stroiteleyJunctionBounds:Readonly<Record<string,Box>>=data.bounds as unknown as Readonly<Record<string,Box>>;
export const stroiteleyJunctionEvidence=data;
const keys=Object.keys(data.cells);
/** Reuse the same neutral road stock at every LOD.
 * @param d destination metric Survey; @param cell optional 96m game owner.
 * @returns Number of pavement triangles emitted, not the number of source paths. */
export function drawStroiteleyJunction(d:Survey,cell?:string):number{
 let count=0;
 for(const id of keys){
  if(cell!==undefined&&cell!==id)continue;
  const triangles=data.cells[id as keyof typeof data.cells],key="kondratovo.stroiteley.source-junction."+id;
  for(const [a,b,c] of triangles){
   if(!a||!b||!c)throw Error("Invalid archived Stroiteley patch triangle");
   d.tri(key,"archivedCarriageway","roadWingTarmac",[a[0]!,.027,a[1]!],[b[0]!,.027,b[1]!],[c[0]!,.027,c[1]!],[0,1,0]);
   count++;
  }
 }return count;
}
