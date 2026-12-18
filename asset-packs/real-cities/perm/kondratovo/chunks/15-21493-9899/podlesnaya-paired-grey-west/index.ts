import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import {greyPanelBake} from "./builders";
import {southPanelHome} from "./g1594678536";
import {northPanelHome} from "./g1594678426";
export {greyPanelSource,greyPanelBake} from "./builders";
export const greyPanelBounds=greyPanelBake.bounds;
export const greyPanelCards=[southPanelHome.card,northPanelHome.card];
export function drawGreyPanelHomes(s:Survey,cell?:string):number{
 return southPanelHome.draw(s,cell)+northPanelHome.draw(s,cell);
}
export function drawGreyPanelGround(s:Survey,cell?:string):void {
 for(const [id,layers] of Object.entries(greyPanelBake.ground)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [k,ts] of Object.entries(layers)){
   const h=k==="walk"?.032:.018,ink:Ink=k==="walk"?"footwayLinkPaving":"roadsideTurf";
   const p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)
    s.tri("kondratovo.podlesnayaGrey.ground."+id+"."+k,"sourceWestFrontageSurface",ink,p(a!),p(b!),p(c!),[0,1,0]);
  }
 }
}
export function drawGreyPanelOverview(s:Survey):void {
 const at=(a:readonly number[]):XYZ=>[a[0]!,.042,a[1]!];
 for(const [id,h] of Object.entries(greyPanelBake.owners))
  for(const [a,b,c] of h.cityRoof)
   s.tri("kondratovo.podlesnayaGrey.overview."+id,"sourceFootprint","roof",at(a!),at(b!),at(c!),[0,1,0]);
}
