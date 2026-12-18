import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./shosseynaya-east-front.generated.json";

const owner="x4-z11",patch=source.cells[owner];
const coords=Object.values(patch).flat(2),xs=coords.map(p=>p[0]!),zs=coords.map(p=>p[1]!);
export const southwestShosseynayaEastFrontBounds={[owner]:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]} as const;
export const southwestShosseynayaEastFrontEvidence=Object.freeze({
 ...source.metrics,road:source.road,direction:source.direction,owners:source.owners,witnesses:source.witnesses,
});
/** Two low ground patches at the northward-facing public road edge. No
 * sidewalk continuity beyond the open gap or parking/navigation inferred. */
export function drawSouthwestShosseynayaEastFront(s:Survey,id?:string):number{
 if(id!==undefined&&id!==owner)return 0;
 let n=0;
 for(const [tag,triangles,ink,y] of [["shoulder",patch.shoulder,"vergeDirtTread",.026],["grass",patch.grass,"roadsideTurf",.037]] as const){
  for(const [a,b,c] of triangles){
   const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
   s.tri("kondratovo.shosseynaya.3497149.eastFront."+tag,tag,ink,at(a!),at(b!),at(c!),[0,1,0]);
   n++;
  }
 }
 return n;
}
