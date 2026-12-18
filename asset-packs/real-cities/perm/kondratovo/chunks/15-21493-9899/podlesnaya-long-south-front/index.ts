import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";
import {longSouthHouse} from "./g105863875";

export {drawPodlesnayaLongHome} from "./g105863875";
export const podlesnayaLongSouthSource=source, podlesnayaLongSouthMetrics=baked;
export const podlesnayaLongSouthBounds=baked.bounds, podlesnayaLongSouthCards=[longSouthHouse];
export function drawPodlesnayaLongSouthGround(s:Survey,cell?:string):void {
 for(const [id,layers] of Object.entries(baked.ground)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [k,ts] of Object.entries(layers)){
   const h=k==="walk"?.032:.018,ink:Ink=k==="walk"?"footwayLinkPaving":"roadsideTurf";
   const p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)
    s.tri("kondratovo.podlesnayaLong.ground."+id+"."+k,"southernArchiveSurface",ink,p(a!),p(b!),p(c!),[0,1,0]);
  }
 }
}
export function drawPodlesnayaLongSouthOverview(s:Survey):void {
 const p=(a:readonly number[]):XYZ=>[a[0]!,.042,a[1]!];
 for(const [a,b,c] of baked.roof)
  s.tri("kondratovo.podlesnayaLong.overview."+source.owner,"sourceFootprint","roof",p(a!),p(b!),p(c!),[0,1,0]);
}
