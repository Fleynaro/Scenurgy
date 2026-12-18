import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import data from "./grounds.generated.json";
import {owner as g0} from "./g2029437336"; import s0 from "./g2029437336.source.json";
import {owner as g1} from "./g1624800169"; import s1 from "./g1624800169.source.json";
import {owner as g2} from "./g1624799769"; import s2 from "./g1624799769.source.json";
import {owner as g3} from "./g6802825044"; import s3 from "./g6802825044.source.json";
import {owner as g4} from "./g6457021762"; import s4 from "./g6457021762.source.json";
import {owner as g5} from "./g6803026544"; import s5 from "./g6803026544.source.json";
import {owner as g6} from "./g6802821104"; import s6 from "./g6802821104.source.json";
import {owner as g7} from "./g4754490913"; import s7 from "./g4754490913.source.json";
import {owner as g8} from "./g1624800039"; import s8 from "./g1624800039.source.json";
import {owner as g9} from "./g1624799989"; import s9 from "./g1624799989.source.json";
import {owner as g10} from "./g1624801409"; import s10 from "./g1624801409.source.json";
import {owner as g11} from "./g6803026534"; import s11 from "./g6803026534.source.json";
import {owner as g12} from "./g6992601790"; import s12 from "./g6992601790.source.json";
import {owner as g13} from "./g3551033615"; import s13 from "./g3551033615.source.json";
import {owner as g14} from "./g6457021772"; import s14 from "./g6457021772.source.json";
import {owner as g15} from "./g3436390935"; import s15 from "./g3436390935.source.json";
import {owner as g16} from "./g1624801969"; import s16 from "./g1624801969.source.json";
import {owner as g17} from "./g1624802399"; import s17 from "./g1624802399.source.json";
import {owner as g18} from "./g1624802109"; import s18 from "./g1624802109.source.json";
import {owner as g19} from "./g1624802259"; import s19 from "./g1624802259.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

type Bounds=readonly [number,number,number,number];
const boxes:Record<string,Bounds>={};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function ownerCell(src:typeof s0){
 const ps=src.parts.flatMap(p=>p.polys.flatMap(q=>q.rings.flat())),xx=ps.map(p=>p[0]!),zz=ps.map(p=>p[1]!);
 const half=(p:number[])=>Math.floor((Math.min(...p)+Math.max(...p))/19200);
 return "x"+half(xx)+"-z"+half(zz);
}
const exactCaps=roughOwner(s0 as unknown as RoughFootprint,{},s0.sourceTile);
const rows=[{owner:g0,src:s0,cell:ownerCell(s0),visible:true},{owner:g1,src:s1,cell:ownerCell(s1),visible:false},{owner:g2,src:s2,cell:ownerCell(s2),visible:false},{owner:g3,src:s3,cell:ownerCell(s3),visible:false},{owner:g4,src:s4,cell:ownerCell(s4),visible:false},{owner:g5,src:s5,cell:ownerCell(s5),visible:false},{owner:g6,src:s6,cell:ownerCell(s6),visible:false},{owner:g7,src:s7,cell:ownerCell(s7),visible:false},{owner:g8,src:s8,cell:ownerCell(s8),visible:false},{owner:g9,src:s9,cell:ownerCell(s9),visible:false},{owner:g10,src:s10,cell:ownerCell(s10),visible:false},{owner:g11,src:s11,cell:ownerCell(s11),visible:false},{owner:g12,src:s12,cell:ownerCell(s12),visible:false},{owner:g13,src:s13,cell:ownerCell(s13),visible:false},{owner:g14,src:s14,cell:ownerCell(s14),visible:false},{owner:g15,src:s15,cell:ownerCell(s15),visible:false},{owner:g16,src:s16,cell:ownerCell(s16),visible:false},{owner:g17,src:s17,cell:ownerCell(s17),visible:false},{owner:g18,src:s18,cell:ownerCell(s18),visible:false},{owner:g19,src:s19,cell:ownerCell(s19),visible:false}];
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
export const vstrechnayaMulyanskaBlockBounds=Object.freeze(boxes);
export const vstrechnayaMulyanskaBlockCards=rows.map(({owner})=>owner.card);
export const vstrechnayaMulyanskaBlockOwners=rows.map(({src,cell,visible})=>({id:src.id,ownerCell:cell,sourceM:src.parts.map(p=>p.h),panoramaMatch:visible}));
export const vstrechnayaMulyanskaBlockEvidence={axes:data.axes,pavingM2:data.areas,
 roadTileSeam:data.tileJoinMain,footwayTileSeam:data.tileJoinWalk,
 mainTileGapM:data.tileMainGap,walkTileGapM:data.tileWalkGap,previousWalkEnd:data.previousWalkEnd,
 previousMainEnd:data.previousMainEnd,joins:data.joinpoints,groveCount:data.grove.length};

/** Map vegetation supplies the domain, not tree-by-tree positions. The understory
 * is schematic, deliberately sparse near the surveyed traffic and walking axes. */
function groveCluster(s:Survey,p:typeof data.grove[number],i:number){
 const [x,z]=p.at as unknown as XZ,h=p.height,r=p.radius;
 const key="kondratovo.vstrechnayaMulyanskaBlock.grove"+i;
 s.rod(key+".trunk","firstPassGroveTrunk","bark",[x,.008,z],[x+.09,h*.66,z-.06],.08,.033,s.lod==="near"?6:4);
 const n=s.lod==="near"?4:s.lod==="mid"?3:1;
 for(let j=0;j<n;j++){
  const a=i*.97+j*2.39,k=(j===0?.12:.49)*r,y=h*(j===0?.73:.61);
  deciduousCrown(s,key+".leaf"+j,[x+Math.cos(a)*k,y,z+Math.sin(a)*k],
   [r*(j===0?.70:.47),h*(j===0?.25:.17),r*(j===0?.69:.42)],a,
   i%6===0?"canopyFadedOchre":"canopyOlive",true);
 }
}
export function drawVstrechnayaMulyanskaBlock(s:Survey,id?:string,showBuildings=true,detail=true):number{
 const style:Record<string,readonly [Ink,number]>={
  sourceMain:["roadWearDark",.030],sourceBranch:["vergeDirtTread",.026],sourceAccess:["vergeDirtTread",.024],
  sourceFootway:["roadWingTarmac",.039],sourceTrail:["vergeDirtTread",.038],sourceWood:["roadsideTurf",.017],
 };
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [name,tris] of Object.entries(p)){
   const [ink,y]=style[name]!;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri("kondratovo.vstrechnayaMulyanskaBlock."+name+"."+cell,name,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(detail)for(const [i,p] of data.grove.entries())if(id===undefined||id===treeOwner(p.at))groveCluster(s,p,i);
 if(!showBuildings)return 0;
 let n=0;
 for(const v of rows)if(id===undefined||id===v.cell){
  if(detail)v.owner.place(s);
  else if(v.src.id===s0.id)exactCaps.placeOverview(s);
  else if("placeOverview" in v.owner)v.owner.placeOverview(s);
  n++;
 }
 return n;
}
