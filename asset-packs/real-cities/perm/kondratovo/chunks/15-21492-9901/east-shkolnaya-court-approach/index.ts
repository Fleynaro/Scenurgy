import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import data from "./grounds.generated.json";
import {owner as g0} from "./g6981345970"; import s0 from "./g6981345970.source.json";
import {owner as g1} from "./g6981371040"; import s1 from "./g6981371040.source.json";
import {owner as g2} from "./g6981345700"; import s2 from "./g6981345700.source.json";
import {owner as g3} from "./g4414366560"; import s3 from "./g4414366560.source.json";
import {owner as g4} from "./g4414366440"; import s4 from "./g4414366440.source.json";
import {owner as g5} from "./g6981371360"; import s5 from "./g6981371360.source.json";
import {owner as g6} from "./g6981351000"; import s6 from "./g6981351000.source.json";
import {owner as g7} from "./g6981350640"; import s7 from "./g6981350640.source.json";

type Bounds=readonly [number,number,number,number];
const boxes:Record<string,Bounds>={};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function ownerCell(src:typeof s0){
 const ps=src.parts.flatMap(p=>p.polys.flatMap(q=>q.rings.flat())),
  xx=ps.map(p=>p[0]!),zz=ps.map(p=>p[1]!);
 const half=(p:number[])=>Math.floor((Math.min(...p)+Math.max(...p))/19200);
 return "x"+half(xx)+"-z"+half(zz);
}
const rows=[{owner:g0,src:s0,cell:ownerCell(s0)},{owner:g1,src:s1,cell:ownerCell(s1)},{owner:g2,src:s2,cell:ownerCell(s2)},{owner:g3,src:s3,cell:ownerCell(s3)},{owner:g4,src:s4,cell:ownerCell(s4)},{owner:g5,src:s5,cell:ownerCell(s5)},{owner:g6,src:s6,cell:ownerCell(s6)},{owner:g7,src:s7,cell:ownerCell(s7)}] as const;
function keep(id:string,x:number,z:number){
 const b=boxes[id];boxes[id]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)]:[x,z,x,z];
}
for(const {cell,src} of rows)for(const p of src.parts)for(const poly of p.polys)for(const ring of poly.rings)
 for(const point of ring)keep(cell,point[0]!/100,point[1]!/100);
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy[0]!,xy[1]!);
export const eastShkolnayaCourtApproachBounds=Object.freeze(boxes);
export const eastShkolnayaCourtApproachCards=rows.map(({owner})=>owner.card);
export const eastShkolnayaCourtApproachOwners=Object.freeze(rows.map(({src,cell})=>({id:src.id,ownerCell:cell,sourceM:src.parts[0]!.h})));
export const eastShkolnayaCourtApproachEvidence={axes:data.axes,pavingM2:data.pavingM2,greenM2:data.greenM2,greens:data.greens,
 mainStreetJoin:data.mainStreetJoin,branchJoin:data.branchJoin};
/** The side road meets the existing Shkolnaya branch at its shared source
 * node. No arterial carriageway or duplicate adjacent verges here. */
export function drawEastShkolnayaCourtApproach(s:Survey,id?:string,showBuildings=true,detail=true):number{
 const style:Record<string,readonly [Ink,number]>={
  sourceAccess:["roadWingTarmac",.024],sourceFootway:["footwayLinkPaving",.041],sourceGreen:["roadsideTurf",.018],
 };
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [name,tris] of Object.entries(p)){
   const [ink,y]=style[name]!;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri("kondratovo.eastShkolnayaCourtApproach."+name+"."+cell,name,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(!showBuildings)return 0;
 let n=0;
 for(const v of rows)if(id===undefined||id===v.cell){
  if(detail)v.owner.place(s);else v.owner.placeOverview(s);
  n++;
 }
 return n;
}
