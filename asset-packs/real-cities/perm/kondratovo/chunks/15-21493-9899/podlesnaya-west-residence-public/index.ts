import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import {podlesnayaWestBake} from "./buildings";
import {residence105862297} from "./g105862297";
import {public105889662} from "./g105889662";
export {podlesnayaWestSource,podlesnayaWestBake} from "./buildings";
export const podlesnayaWestBounds=podlesnayaWestBake.bounds;
export const podlesnayaWestCards=[residence105862297.card,public105889662.card];
export function drawPodlesnayaWestBuildings(s:Survey,cell?:string):number{
 return residence105862297.draw(s,cell)+public105889662.draw(s,cell);
}
export function drawPodlesnayaWestGround(s:Survey,cell?:string):void {
 for(const [id,layers] of Object.entries(podlesnayaWestBake.ground)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [k,ts] of Object.entries(layers)){
   const h=k==="walk"?.032:.018,ink:Ink=k==="walk"?"footwayLinkPaving":"roadsideTurf";
   const p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)
    s.tri("kondratovo.podlesnayaWest.ground."+id+"."+k,"sourceEastFrontageSurface",ink,p(a!),p(b!),p(c!),[0,1,0]);
  }
 }
}
export function drawPodlesnayaWestOverview(s:Survey):void {
 const at=(a:readonly number[]):XYZ=>[a[0]!,.042,a[1]!];
 for(const [id,h] of Object.entries(podlesnayaWestBake.owners))
  for(const [a,b,c] of h.roof)
   s.tri("kondratovo.podlesnayaWest.overview."+id,"sourceFootprint","roof",at(a!),at(b!),at(c!),[0,1,0]);
}
