import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
import {drawObservedPrigorodnayaStreet} from "./observed-prigorodnaya-street";
import baked from "./generated.json";
import {owner as g1579903913} from "./g1579903913";
import {owner as g1579941483} from "./g1579941483";
import {owner as g1579941613} from "./g1579941613";
import {owner as g2001207517} from "./g2001207517";
import {owner as g3435838305} from "./g3435838305";
import {owner as g6457357762} from "./g6457357762";
import {owner as g6457357772} from "./g6457357772";
import {owner as g6457485862} from "./g6457485862";
import {owner as g6457021412} from "./g6457021412";
import {owner as g3861754700} from "./g3861754700";
import {owner as g1579912423} from "./g1579912423";
import {owner as g6798362244} from "./g6798362244";
import {owner as g6798361584} from "./g6798361584";
import {owner as g1579912313} from "./g1579912313";
import {owner as g3904869500} from "./g3904869500";
import {owner as g4178873733} from "./g4178873733";
import {owner as g1579908263} from "./g1579908263";
import {owner as g1579908293} from "./g1579908293";
import {owner as g1579908613} from "./g1579908613";
import {owner as g1579908583} from "./g1579908583";
import {owner as g2001210407} from "./g2001210407";
import {owner as g1579912453} from "./g1579912453";
import {owner as g1579912953} from "./g1579912953";
import {owner as g1579913053} from "./g1579913053";
import {owner as g3435838885} from "./g3435838885";
import {owner as g1579912773} from "./g1579912773";
import {owner as g1579912713} from "./g1579912713";
import {owner as g1579891743} from "./g1579891743";
import {owner as g1579914563} from "./g1579914563";
import {owner as g1579914113} from "./g1579914113";
import {owner as g1579813053} from "./g1579813053";
const owners=[g1579914113,g1579813053,g1579891743,g1579914563,g3435838885,g1579912773,g1579912713,g1579912453,g1579912953,g1579913053,g6457021412,g3861754700,g1579912423,g6798362244,g6798361584,g1579912313,g3904869500,g4178873733,g1579908263,g1579908293,g1579908613,g1579908583,g2001210407,g1579903913,g1579941483,g1579941613,g2001207517,g3435838305,g6457357762,g6457357772,g6457485862];
export const yablokovaNorthForkCards=owners.map(o=>o.card);
export const yablokovaNorthForkBounds=baked.bounds;
export const yablokovaNorthForkEvidence=source;
export const yablokovaNorthForkMetrics=baked.metrics;
export function drawYablokovaNorthForkHouses(s:Survey,cell?:string,overview=false,showArchiveShells=true):number{
 return owners.reduce((n,owner)=>n+Number((showArchiveShells||!!owner.review)&&owner.place(s,cell,overview,false,showArchiveShells)),0);
}

type Surface="road"|"walk"|"green"|"axis"|"verge"|"apron"|"photoGrass"|"photoGravel";
const materials:Record<Surface,readonly[Ink,number,string]>={
 road:["roadWingTarmac",.029,"archiveConnectedStreet"],
 walk:["footwayLinkPaving",.032,"archivePublicFootway"],
 green:["roadsideTurf",.018,"archiveVegetationOutline"],
 axis:["roadWearDark",.034,"archiveCenterlineOnlyUnverifiedWidth"],
 verge:["roadsideTurf",.018,"photographedVergeSchematicWidth"],
 apron:["roadWearDry",.027,"photographedGarageApronApproximateEdges"],
 photoGrass:["roadsideTurf",.018,"photographedLocalGrassShoulder"],
 photoGravel:["vergeDirtTread",.022,"photographedLocalGravelShoulder"],
};
const up:XYZ=[0,1,0];
export function drawYablokovaNorthForkSurfaces(s:Survey,cell?:string,roadsOnly=false):void{
 if(!roadsOnly)drawObservedPrigorodnayaStreet(s,cell);
 for(const [id,parts] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [label,ts] of Object.entries(parts) as [Surface,number[][][]][]){
   if(roadsOnly&&label!=="road"&&label!=="axis")continue;
   const [ink,h,tag]=materials[label],name="kondratovo.yablokovaNorthFork."+label+"."+id;
   const p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)s.tri(name,tag,ink,p(a!),p(b!),p(c!),up);
  }
 }
}
