import type {Survey,XYZ} from "../../../../../construction/observed-model";
import {owner as g105886587} from "./g105886587";
import {owner as g105902967} from "./g105902967";
import baked from "./generated.json";
export {kufoninaNorthCrossPageSource,kufoninaNorthCrossPageMetrics} from "./housing";
export const kufoninaNorthCrossPageBounds=baked.bounds;
export const kufoninaNorthCrossPageCards=[g105902967.card,g105886587.card];
export function drawKufoninaNorthCrossPageHomes(s:Survey,cell?:string):number{
 return Number(g105902967.draw(s,cell))+Number(g105886587.draw(s,cell));
}
export function drawKufoninaNorthCrossPageStreet(s:Survey,cell?:string):void{
 for(const [id,ts] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  const point=(v:readonly number[]):XYZ=>[v[0]!/1000,.029,v[1]!/1000];
  for(const [a,b,c] of ts)
   s.tri("kondratovo.kufoninaNorth.street."+id,"archiveAcrossPageFrontage","roadWingTarmac",point(a!),point(b!),point(c!),[0,1,0]);
 }
}

export function drawKufoninaNorthCrossPageOverview(s:Survey):void {
 drawKufoninaNorthCrossPageStreet(s);
 const q=(p:readonly number[]):XYZ=>[p[0]!,.042,p[1]!];
 for(const [id,r] of Object.entries(baked.owners))
  for(const [a,b,c] of r.roof)
   s.tri("kondratovo.kufoninaNorth.overview."+id,"sourceFootprint","roof",q(a!),q(b!),q(c!),[0,1,0]);
}