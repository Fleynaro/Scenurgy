import type {Survey} from "../../../../construction/observed-model";
import {bush} from "../../../../construction/street-plants";
import type {AreaTile,CM} from "../../area/types";
export const flowerBedEvidence={
 tile:"15/21491/9903",gameCell:"x3-z-2",sourceGreen:"3873338",owner:"1580621614",
 sources:["1408442277_649011870_23_1759224104","1408444037_649010927_23_1759224098","1408445624_649011477_23_1759222393"],
 treatment:"This is one publicly observed, continuous low planting strip. Distribution of twigs, not measured species or an inventory of individual shrubs, is procedural."
} as const;
/** Even/odd parity treats source holes as exclusions. Input centimetres, 3D placement metres. */
export function greenContains(rings:readonly (readonly CM[])[],east:number,north:number):boolean{
 let yes=false;const x=east*100,y=north*100;for(const ring of rings){let a=ring.at(-1);for(const b of ring){
 if(a&&(a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes;a=b;
 }}return yes;
}
/** Public shop frontage seen from three street stations. The *whole* source polygon also has a
 * rear lobe: do not cover that lobe or the footway with vegetation not observed in these views.
 * Ground datum is the mapped surface's datum; no invented terrain or exact trunk coordinates. */
export function drawKamaPlanting(d:Survey,tiles:readonly AreaTile[]):number{
 const polys=tiles.find(t=>t.key===flowerBedEvidence.tile)?.streets.filter(f=>f.kind==="green"&&f.id===flowerBedEvidence.sourceGreen).flatMap(f=>f.polys??[]);if(!polys?.length)return 0;
 const inside=(x:number,z:number)=>polys.some(p=>greenContains(p.rings,x,z));
 let used=0;for(let i=0;i<12;i++){
   const e=328.9+i*.72,n=-157.73+i*.113+.095*Math.sin(i*1.61);
   const size=.61+.16*Math.sin(i*1.13)+.08*Math.cos(i*.61);
   // Keep the complete conservative silhouette within the source boundary, not just its stem.
   if(!Array.from({length:8},(_,j)=>[e+.64*Math.cos(j*Math.PI/4),n+.64*Math.sin(j*Math.PI/4)] as const).every(([x,z])=>inside(x,z)))continue;
   bush(d,"kama.green3873338.frontage.low"+i,e,n,size,true);used++;
 }return used;
}
