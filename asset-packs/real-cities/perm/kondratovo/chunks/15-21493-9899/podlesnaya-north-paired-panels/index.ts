import type {Survey,XYZ} from "../../../../../construction/observed-model";
import {owner as g1594678576} from "./g1594678576";
import {owner as g1594678606} from "./g1594678606";
import baked from "./generated.json";
export {podlesnayaNorthPanelSource,podlesnayaNorthPanelMetrics} from "./housing";
export const podlesnayaNorthPanelBounds=baked.bounds;
export const podlesnayaNorthPanelCards=[g1594678606.card,g1594678576.card];
export function drawPodlesnayaNorthPanels(s:Survey,cell?:string):number{
 return Number(g1594678606.draw(s,cell))+Number(g1594678576.draw(s,cell));
}
export function drawPodlesnayaNorthPanelOverview(s:Survey):void {
 const q=(p:readonly number[]):XYZ=>[p[0]!,.042,p[1]!];
 for(const [id,r] of Object.entries(baked.owners))
  for(const [a,b,c] of r.cityRoof)
   s.tri("kondratovo.podlesnayaNorth.overview."+id,"sourceFootprint","roof",q(a!),q(b!),q(c!),[0,1,0]);
}
