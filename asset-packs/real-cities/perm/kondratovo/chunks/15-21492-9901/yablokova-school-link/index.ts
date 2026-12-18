import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./school-link.source.json";
import baked from "./school-link.generated.json";
import {drawObservedShkolnayaCrossing} from "../observed-shkolnaya-crossing";

type Patches=Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const patches:Patches=baked.cells;
export const yablokovaSchoolLinkSource=source;
export const yablokovaSchoolLinkCellBounds=baked.bounds;
export const yablokovaSchoolLinkMetrics=baked.metrics;
const v=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];

/** Emit only the original east-page Shkolnaya approach and its two marked
 * pedestrian axes. Nothing is built beyond the archive tile boundary. */
export function drawYablokovaSchoolLink(s:Survey,cell?:string){
 let triangles=0;
 for(const [id,parts] of Object.entries(patches)){
  if(cell!==undefined&&id!==cell)continue;
  for(const [sourceId,tris] of Object.entries(parts)){
   const road=sourceId===source.road.id,y=road?.025:.12;
   const kind=road?"sourceRoadContinuation":"sourceWalkway",ink=road?"roadWingTarmac":"footwayLinkPaving";
   for(const [a,b,c] of tris){
    s.tri("kondratovo.shkolnaya."+sourceId+"."+id,kind,ink,v(a!,y),v(b!,y),v(c!,y),[0,1,0]);
    triangles++;
   }
  }
 }
 return triangles+drawObservedShkolnayaCrossing(s,cell);
}
