import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";
export const podlesnayaSurveyCrossSource=source, podlesnayaSurveyCrossBake=baked;
export const podlesnayaSurveyCrossBounds=baked.bounds;

/** The photographed single-carriageway zebra; do not extend it to the neighboring unmodeled lane. */
export function drawPodlesnayaSurveyCross(s:Survey,cell?:string):void {
 for(const [id,layers] of Object.entries(baked.ground)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [k,ts] of Object.entries(layers)){
   const paint=k==="paint"||k==="divider";
   const h=paint?.041:k==="walk"?.032:.026;
   const ink:Ink=paint?"roadPaintHistoricWhite":k==="walk"?"footwayLinkPaving":"roadWearDark";
   const p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)
    s.tri("kondratovo.podlesnayaSurveyCross.ground."+id+"."+k,"visiblePublicCrossing",ink,p(a!),p(b!),p(c!),[0,1,0]);
  }
 }
}
