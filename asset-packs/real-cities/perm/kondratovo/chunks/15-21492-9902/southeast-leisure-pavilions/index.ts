import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import data from "./grounds.generated.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";
import {owner as g0} from "./g5180849976"; import s0 from "./g5180849976.source.json";
import {owner as g1} from "./g5180850766"; import s1 from "./g5180850766.source.json";
import {owner as g2} from "./g4211067023"; import s2 from "./g4211067023.source.json";
import {owner as g3} from "./g5180850516"; import s3 from "./g5180850516.source.json";
import {owner as g4} from "./g5180849256"; import s4 from "./g5180849256.source.json";
import {owner as g5} from "./g6457021622"; import s5 from "./g6457021622.source.json";
import {owner as g6} from "./g3697814994"; import s6 from "./g3697814994.source.json";
import {owner as g7} from "./g5180851016"; import s7 from "./g5180851016.source.json";
import {owner as g8} from "./g3435835795"; import s8 from "./g3435835795.source.json";
import {owner as g9} from "./g4123511142"; import s9 from "./g4123511142.source.json";
import {owner as g10} from "./g4123511182"; import s10 from "./g4123511182.source.json";
import {owner as g11} from "./g6624222582"; import s11 from "./g6624222582.source.json";
import {owner as g12} from "./g4346270386"; import s12 from "./g4346270386.source.json";
import {owner as g13} from "./g6798557474"; import s13 from "./g6798557474.source.json";

type Bounds=readonly [number,number,number,number];
const boxes:Record<string,Bounds>={};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function ownerCell(src:typeof s0){
 const ps=src.parts.flatMap(p=>p.polys.flatMap(q=>q.rings.flat())),
  xx=ps.map(p=>p[0]!),zz=ps.map(p=>p[1]!);
 const half=(p:number[])=>Math.floor((Math.min(...p)+Math.max(...p))/19200);
 return "x"+half(xx)+"-z"+half(zz);
}
const featuredArchiveCaps=roughOwner(s2 as unknown as RoughFootprint,{type:"urban-leisure",suppressBays:true},s2.sourceTile);
const rows=[{owner:g0,src:s0,cell:ownerCell(s0),front:false},{owner:g1,src:s1,cell:ownerCell(s1),front:false},{owner:g2,src:s2,cell:ownerCell(s2),front:true},{owner:g3,src:s3,cell:ownerCell(s3),front:false},{owner:g4,src:s4,cell:ownerCell(s4),front:false},{owner:g5,src:s5,cell:ownerCell(s5),front:false},{owner:g6,src:s6,cell:ownerCell(s6),front:false},{owner:g7,src:s7,cell:ownerCell(s7),front:false},{owner:g8,src:s8,cell:ownerCell(s8),front:false},{owner:g9,src:s9,cell:ownerCell(s9),front:false},{owner:g10,src:s10,cell:ownerCell(s10),front:false},{owner:g11,src:s11,cell:ownerCell(s11),front:false},{owner:g12,src:s12,cell:ownerCell(s12),front:false},{owner:g13,src:s13,cell:ownerCell(s13),front:false}] as const;
function keep(id:string,x:number,z:number){
 const b=boxes[id];boxes[id]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)]:[x,z,x,z];
}
for(const {cell,src} of rows)for(const p of src.parts)for(const poly of p.polys)for(const ring of poly.rings)
 for(const point of ring)keep(cell,point[0]!/100,point[1]!/100);
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy[0]!,xy[1]!);
const treeOwner=([e,n]:readonly number[])=>`x${Math.floor(e!/96)}-z${Math.floor(n!/96)}`;
for(const q of data.grove){
 const key=treeOwner(q.at),[x,z]=q.at;
 keep(key,x!-q.radius,z!-q.radius);keep(key,x!+q.radius,z!+q.radius);
}
export const southeastLeisurePavilionsBounds=Object.freeze(boxes);
export const southeastLeisurePavilionsCards=rows.map(({owner})=>owner.card);
export const southeastLeisurePavilionsOwners=rows.map(({src,cell})=>({id:src.id,ownerCell:cell,sourceM:src.parts.map(p=>p.h)}));
export const southeastLeisurePavilionsEvidence={roads:data.axes,measuredAreaM2:data.pavingM2,greenM2:data.greenM2,greens:data.greens,
 approachJoin:data.approachJoin,spineJoin:data.spineJoin,groveCount:data.grove.length};
/** Schematic forest edge within archived vegetation polygons only; tree
 * positions, leaf state and heights are not mapped individuals. */
function groveCluster(s:Survey,p:typeof data.grove[number],i:number){
 const [x,z]=p.at as unknown as XZ,h=p.height,r=p.radius;
 const key="kondratovo.southeastLeisurePavilions.grove"+i;
 s.rod(key+".trunk","firstPassGroveTrunk","bark",[x,.008,z],[x+.11,h*.61,z-.06],.11,.047,s.lod==="near"?6:4);
 const n=s.lod==="near"?4:s.lod==="mid"?3:1;
 for(let j=0;j<n;j++){
  const a=i*.97+j*2.38,k=(j===0?.12:.49)*r,y=h*(j===0?.73:.61);
  deciduousCrown(s,key+".leaf"+j,[x+Math.cos(a)*k,y,z+Math.sin(a)*k],
   [r*(j===0?.66:.43),h*(j===0?.25:.17),r*(j===0?.65:.39)],a,
   i%3===0?"canopyFadedOchre":"canopyOlive",true);
 }
}
export function drawSoutheastLeisurePavilions(s:Survey,id?:string,showBuildings=true,detail=true):number{
 const style:Record<string,readonly [Ink,number]>={
  sourceAccess:["vergeDirtTread",.024],sourceFootway:["courtyardPaver",.041],sourceGreen:["roadsideTurf",.018],
 };
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [name,tris] of Object.entries(p)){
   const [ink,y]=style[name]!;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri("kondratovo.southeastLeisurePavilions."+name+"."+cell,name,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(detail)for(const [i,p] of data.grove.entries())if(id===undefined||id===treeOwner(p.at))groveCluster(s,p,i);
 if(!showBuildings)return 0;
 let n=0;
 for(const v of rows)if(id===undefined||id===v.cell){
  if(v.front){
   if(detail)v.owner.place(s);else featuredArchiveCaps.placeOverview(s);
  }else if(detail)v.owner.place(s);
  else if("placeOverview" in v.owner)v.owner.placeOverview(s);
  n++;
 }
 return n;
}
