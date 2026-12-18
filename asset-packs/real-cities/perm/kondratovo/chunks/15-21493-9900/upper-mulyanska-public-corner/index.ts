import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";
import data from "./grounds.generated.json";
import {owner as g0} from "./g4046114838";import s0 from "./g4046114838.source.json";
import {owner as g1} from "./g4714064923";import s1 from "./g4714064923.source.json";
import {owner as g2} from "./g4714068473";import s2 from "./g4714068473.source.json";

type Bounds=readonly[number,number,number,number];
const boxes:Record<string,Bounds>={};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function ownerCell(src:typeof s0){
 const ps=src.parts.flatMap(p=>p.polys.flatMap(q=>q.rings.flat())),xx=ps.map(p=>p[0]!),zz=ps.map(p=>p[1]!);
 const half=(p:number[])=>Math.floor((Math.min(...p)+Math.max(...p))/19200);
 return "x"+half(xx)+"-z"+half(zz);
}
const rows=[
 {owner:g0,src:s0,cell:ownerCell(s0),cap:roughOwner(s0 as unknown as RoughFootprint,{},s0.sourceTile),visible:true},
 {owner:g1,src:s1,cell:ownerCell(s1),cap:g1,visible:false},
 {owner:g2,src:s2,cell:ownerCell(s2),cap:g2,visible:false},
];
function keep(id:string,x:number,z:number){
 const b=boxes[id];boxes[id]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)]:[x,z,x,z];
}
for(const {cell,src} of rows)for(const p of src.parts)for(const poly of p.polys)
 for(const ring of poly.rings)for(const q of ring)keep(cell,q[0]!/100,q[1]!/100);
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy[0]!,xy[1]!);
export const upperMulyanskaPublicCornerBounds=Object.freeze(boxes);
export const upperMulyanskaPublicCornerCards=rows.map(({owner})=>owner.card);
export const upperMulyanskaPublicCornerOwners=rows.map(({src,cell,visible})=>({id:src.id,ownerCell:cell,sourceM:src.parts.map(p=>p.h),panoramaMatch:visible}));
export const upperMulyanskaPublicCornerEvidence={axes:data.axes,pavingM2:data.areas,joins:data.joins,uses:data.uses};
export function drawUpperMulyanskaPublicCorner(s:Survey,id?:string,showBuildings=true,detail=true):number{
 const style:Record<string,readonly [Ink,number]>={
  sourceRoad:["roadWingTarmac",.029],sourceFootway:["roadWingTarmac",.039],
  sourceParking:["roadWearDry",.025],sourceGreen:["roadsideTurf",.018],
 };
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [name,tris] of Object.entries(p)){
   const [ink,y]=style[name]!;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri("kondratovo.upperMulyanskaPublicCorner."+name+"."+cell,name,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(!showBuildings)return 0;
 let n=0;
 for(const v of rows)if(id===undefined||id===v.cell){
  if(detail)v.owner.place(s);else v.cap.placeOverview(s);
  n++;
 }
 return n;
}
