import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";
import data from "./grounds.generated.json";
import src from "./g4713984073.source.json";
import {owner} from "./g4713984073";

type Bounds=readonly[number,number,number,number];
const boxes:Record<string,Bounds>={};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function keep(id:string,x:number,z:number){
 const b=boxes[id];boxes[id]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)]:[x,z,x,z];
}
const ring=src.parts[0]!.polys[0]!.rings[0]!,xs=ring.map(p=>p[0]!),zs=ring.map(p=>p[1]!);
const half=(n:number[])=>Math.floor((Math.min(...n)+Math.max(...n))/19200);
const slot="x"+half(xs)+"-z"+half(zs);
const cap=roughOwner(src as unknown as RoughFootprint,{},src.sourceTile);
for(const [x,z] of ring)keep(slot,x!/100,z!/100);
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy[0]!,xy[1]!);
export const secondMulyanskaNorthSideApproachBounds=Object.freeze(boxes);
export const secondMulyanskaNorthSideApproachCards=[owner.card];
export const secondMulyanskaNorthSideApproachOwners=[{id:src.id,ownerCell:slot,sourceM:src.parts.map(p=>p.h),panoramaMatch:true}];
export const secondMulyanskaNorthSideApproachEvidence={axes:data.axes,pavingM2:data.areas,joins:data.joins};
export function drawSecondMulyanskaNorthSideApproach(s:Survey,id?:string,showBuildings=true,detail=true):number{
 const style:Record<string,readonly [Ink,number]>={
  sourceSideAccess:["roadWingTarmac",.029],sourceSideFootway:["roadWingTarmac",.039],
 };
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [name,tris] of Object.entries(p)){
   const [ink,y]=style[name]!;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri("kondratovo.secondMulyanskaNorthSideApproach."+name+"."+cell,name,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(!showBuildings||(id!==undefined&&id!==slot))return 0;
 if(detail)owner.place(s);else cap.placeOverview(s);
 return 1;
}
