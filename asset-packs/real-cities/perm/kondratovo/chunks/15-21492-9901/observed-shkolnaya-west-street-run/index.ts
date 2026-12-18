import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const shkolnayaWestStreetRunSource=source;
export const shkolnayaWestStreetRunBounds=baked.bounds;
export const shkolnayaWestStreetRunMetrics={
 roads:baked.roads,verges:baked.verges,joins:baked.joins,sourceAxisOffsetM:baked.sourceAxisOffsetM,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawShkolnayaWestStreetRun(s:Survey,cell?:string){
 let road=0,verge=0;
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [src,tris] of Object.entries(lots)){
   const green=src.startsWith("verge-"),y=green?.012:.025;
   const p=(a:number[]):XYZ=>[a[0]!/1000,y,a[1]!/1000];
   for(const [a,b,c] of tris){
    s.tri("kondratovo.shkolnaya.westStreetRun."+src+"."+id,
      green?"sourceLawn":"sourceLocalCarriageway",
      green?"roadsideTurf":"roadWingTarmac",p(a!),p(b!),p(c!),[0,1,0]);
    if(green)verge++;else road++;
   }
  }
 }
 return {road,verge};
}