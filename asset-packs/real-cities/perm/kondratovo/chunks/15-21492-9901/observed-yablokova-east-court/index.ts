import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const yablokovaEastCourtSource=source;
export const yablokovaEastCourtBounds=baked.bounds;
export const yablokovaEastCourtMetrics={
 roadAxisM:baked.roadAxisM,roadAreaM2:baked.roadAreaM2,walks:baked.walks,
 verges:baked.verges,connectsMainRoad:baked.connectsMainRoad,touchesOriginalCourtPath:baked.touchesOriginalCourtPath,
 pavedAxisM:baked.pavedAxisM,minPavedWidthM:baked.minPavedWidthM,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawYablokovaEastCourt(s:Survey,cell?:string){
 let road=0,walk=0,verge=0;
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [src,tris] of Object.entries(lots)){
   const driving=src.startsWith("lane-"),green=src.startsWith("verge-"),y=driving?.031:green?.012:.047;
   const p=(a:number[]):XYZ=>[a[0]!/1000,y,a[1]!/1000];
   for(const [a,b,c] of tris){
    s.tri("kondratovo.yablokova.eastCourt."+src+"."+id,
      driving?"sourceLocalAccess":green?"sourceLawn":"sourcePedestrianPaving",
      driving?"roadWingTarmac":green?"roadsideTurf":"footwayLinkPaving",p(a!),p(b!),p(c!),[0,1,0]);
    if(driving)road++;else if(green)verge++;else walk++;
   }
  }
 }
 return {road,walk,verge};
}