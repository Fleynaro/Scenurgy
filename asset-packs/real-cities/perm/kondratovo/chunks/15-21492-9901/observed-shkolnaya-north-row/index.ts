import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const shkolnayaNorthRowSource=source;
export const shkolnayaNorthRowBounds=baked.bounds;
export const shkolnayaNorthRowMetrics={
 paths:baked.paths,sourceJoin:baked.sourceJoin,branchOverrunM:baked.branchOverrunM,
 walkM2:baked.walkM2,grassedM2:baked.grassedM2,jointGapM2:baked.jointGapM2,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawShkolnayaNorthRow(s:Survey,cell?:string){
 let paving=0,grass=0;
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [src,tris] of Object.entries(lots)){
   const green=src.startsWith("verge-"),y=green?.012:.056;
   const p=(a:number[]):XYZ=>[a[0]!/1000,y,a[1]!/1000];
   for(const [a,b,c] of tris){
    s.tri("kondratovo.shkolnaya.northRow."+src+"."+id,
     green?"surveyedFrontageGrass":"surveyedCourtyardFootway",green?"roadsideTurf":"pavement",p(a!),p(b!),p(c!),[0,1,0]);
    if(green)grass++;else paving++;
   }
  }
 }
 return {paving,grass};
}