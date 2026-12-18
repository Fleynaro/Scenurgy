import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const shkolnayaCrossingVergeBounds=baked.bounds;
export const shkolnayaCrossingVergeSource=source;
export const shkolnayaCrossingVergeAreaM2=baked.groundM2;
const parts:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawShkolnayaCrossingVerges(s:Survey,cell?:string):number{
 let count=0;
 const p=(a:number[]):XYZ=>[a[0]!/1000,.016,a[1]!/1000];
 for(const [id,lots] of Object.entries(parts)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [sourceId,triangles] of Object.entries(lots))for(const [a,b,c] of triangles){
   s.tri("kondratovo.shkolnaya.crossingVerge."+sourceId+"."+id,"surveyedRoadsideGrass","roadsideTurf",p(a!),p(b!),p(c!),[0,1,0]);
   count++;
  }
 }
 return count;
}
