import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const shkolnayaCourtSpineSource=source;
export const shkolnayaCourtSpineBounds=baked.bounds;
export const shkolnayaCourtSpineMetrics={
 addedRoadAxisM:baked.addedRoadAxisM,driveAreaM2:baked.driveAreaM2,walks:baked.walks,
 verges:baked.verges,observedStitch:baked.observedStitch,
 attachedToOldRoad:baked.attachedToOldRoad,occupiedOverlapM2:baked.occupiedOverlapM2,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawShkolnayaCourtSpine(s:Survey,cell?:string){
 let road=0,walk=0,verge=0;
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [src,tris] of Object.entries(lots)){
   const driving=src.startsWith("lane-"),green=src.startsWith("verge-"),y=driving?.028:green?.012:.056;
   const p=(a:number[]):XYZ=>[a[0]!/1000,y,a[1]!/1000];
   for(const [a,b,c] of tris){
    s.tri("kondratovo.shkolnaya.courtSpine."+src+"."+id,
      driving?"observedStreetDriveSurface":green?"surveyedFrontageGrass":"surveyedCourtyardFootway",
      driving?"roadWingTarmac":green?"roadsideTurf":"pavement",p(a!),p(b!),p(c!),[0,1,0]);
    if(driving)road++;else if(green)verge++;else walk++;
   }
  }
 }
 return {road,walk,verge};
}