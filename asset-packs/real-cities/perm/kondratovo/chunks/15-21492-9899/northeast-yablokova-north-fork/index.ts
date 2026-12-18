import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";
import {owner as g1579903913} from "./g1579903913";
import {owner as g1579941483} from "./g1579941483";
import {owner as g1579941613} from "./g1579941613";
import {owner as g2001207517} from "./g2001207517";
import {owner as g3435838305} from "./g3435838305";
import {owner as g6457357762} from "./g6457357762";
import {owner as g6457357772} from "./g6457357772";
import {owner as g6457485862} from "./g6457485862";
const owners=[g1579903913,g1579941483,g1579941613,g2001207517,g3435838305,g6457357762,g6457357772,g6457485862];
export const yablokovaNorthForkCards=owners.map(o=>o.card);
export const yablokovaNorthForkBounds=baked.bounds;
export const yablokovaNorthForkEvidence=source;
export const yablokovaNorthForkMetrics=baked.metrics;
export function drawYablokovaNorthForkHouses(s:Survey,cell?:string,overview=false):number{
 return owners.reduce((n,owner)=>n+Number(owner.place(s,cell,overview)),0);
}

type Surface="road"|"walk"|"green";
const materials:Record<Surface,readonly[Ink,number,string]>={
 road:["roadWingTarmac",.029,"archiveConnectedStreet"],
 walk:["footwayLinkPaving",.032,"archivePublicFootway"],
 green:["roadsideTurf",.018,"archiveVegetationOutline"],
};
const up:XYZ=[0,1,0];
export function drawYablokovaNorthForkSurfaces(s:Survey,cell?:string,roadsOnly=false):void{
 for(const [id,parts] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [label,ts] of Object.entries(parts) as [Surface,number[][][]][]){
   if(roadsOnly&&label!=="road")continue;
   const [ink,h,tag]=materials[label],name="kondratovo.yablokovaNorthFork."+label+"."+id;
   const p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)s.tri(name,tag,ink,p(a!),p(b!),p(c!),up);
  }
 }
}
