import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const clinicVergeBounds=baked.bounds;
export const clinicVergeSource=source;
export const clinicVergeMetrics={squareM:baked.groundM2,patches:baked.retainedById,overlapM2:baked.overlapM2};
const lots:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawClinicVerge(s:Survey,cell?:string):number{
 let count=0;
 const p=(a:number[]):XYZ=>[a[0]!/1000,.017,a[1]!/1000];
 for(const [id,parts] of Object.entries(lots)){
  if(cell!==undefined&&cell!==id)continue;
  // Finish only, not a reconstruction of the clinic's elevation or access.
  for(const [owner,triangles] of Object.entries(parts))for(const [a,b,c] of triangles){
   s.tri("kondratovo.clinicVerge."+owner+"."+id,"surveyedClinicRoadsideGrass","roadsideTurf",p(a!),p(b!),p(c!),[0,1,0]);
   count++;
  }
 }
 return count;
}