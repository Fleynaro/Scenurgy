import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import road from "../yablokova-middle-link/source.json";
import geometry from "./east-through-crossing.generated.json";
import source from "./east-through-crossing.source.json";

type Kind="approach"|"white"|"yellow";
const cells:Readonly<Record<string,Readonly<Partial<Record<Kind,readonly number[][][]>>>>>=geometry.cells;
const inks={
 approach:["signedCrossingApproach","footwayLinkPaving"],
 white:["observedZebraWhite","roadPaintFadedWhite"],
 yellow:["observedZebraYellow","roadPaintFadedYellow"]
} as const satisfies Record<Kind,readonly [string,Ink]>;
const owner="kondratovo.expansion.yablokova.throughCrossing."+source.id+".";
const first=road.originalRun[0]![1]!,last=road.originalRun.at(-1)![1]!;
const {southHeightM,northHeightM}=road.edgeSupport;
const deckAt=(n:number)=>southHeightM+(northHeightM-southHeightM)*Math.max(0,Math.min(1,(n-first)/(last-first)));
export const eastThroughCrossingBounds=geometry.bounds;
export const eastThroughCrossingMetrics=geometry.metrics;
export const eastThroughCrossingSource=source;

/** The road remains owned by 7678982. Both recorded pedestrian legs join
 * the existing road edges; yellow-white pigment symbolises the 2025 crossing.
 * Pole positions are from panorama ground rays only, not a traffic survey. */
export function drawEastThroughCrossing(s:Survey,cell?:string,overview=false):void{
 for(const [id,p] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const kind of ["approach","white","yellow"] as const){
   if(overview&&kind!=="approach")continue;
   const [label,ink]=inks[kind],at=(p:number[]):XYZ=>{
    const n=p[1]!/1000;return [p[0]!/1000,kind==="approach"?.051:deckAt(n)+.006,n];
   };
   for(const [a,b,c] of p[kind]??[])s.tri(owner+kind+"."+id,label,ink,at(a!),at(b!),at(c!),[0,1,0]);
  }
 }
 if(!overview)for(const sign of source.signs){
  const [e,n]=sign.anchoredAt,x=e!,z=n!,id="x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
  if(cell!==undefined&&cell!==id)continue;
  roadSign(s,owner+sign.label,"crossing",x,z,sign.facing,true,2.77);
  if(sign.hump)roadSign(s,owner+sign.label+".raisedFeatureBoard","hump-board",x,z,sign.facing,false,1.98);
 }
}
