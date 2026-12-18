import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const shkolnayaNorthForecourtSource=source;
export const shkolnayaNorthForecourtBounds=baked.bounds;
export const shkolnayaNorthForecourtMetrics={
 newAxisM:baked.newAxisM,sourceTileGapM:baked.sourceTileGapM,originalKnee:baked.originalKnee,
 verges:baked.verges,joins:baked.joins,oldEastJoint:baked.oldEastJoint,oldWestJoint:baked.oldWestJoint,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawShkolnayaNorthForecourt(s:Survey,cell?:string){
 let walk=0,verge=0;
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [src,tris] of Object.entries(lots)){
   const green=src.startsWith("verge-"),y=green?.012:.054;
   const p=(a:number[]):XYZ=>[a[0]!/1000,y,a[1]!/1000];
   for(const [a,b,c] of tris){
    s.tri("kondratovo.shkolnaya.northForecourt."+src+"."+id,
      green?"sourceLawn":"surveyedCourtyardFootway",
      green?"roadsideTurf":"pavement",p(a!),p(b!),p(c!),[0,1,0]);
    if(green)verge++;else walk++;
   }
  }
 }
 return {walk,verge};
}