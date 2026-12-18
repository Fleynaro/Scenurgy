import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import data from "./grounds.generated.json";
import {owner as g0} from "./g4346308066"; import s0 from "./g4346308066.source.json";
import {owner as g1} from "./g4414369560"; import s1 from "./g4414369560.source.json";
import {owner as g2} from "./g4414369710"; import s2 from "./g4414369710.source.json";
import {owner as g3} from "./g4414369090"; import s3 from "./g4414369090.source.json";
import {owner as g4} from "./g4346338776"; import s4 from "./g4346338776.source.json";
import {owner as g5} from "./g4414368900"; import s5 from "./g4414368900.source.json";
import {owner as g6} from "./g4414368750"; import s6 from "./g4414368750.source.json";

type Bounds=readonly [number,number,number,number];
function ownerCell(src:typeof s0){
 const ps=src.parts.flatMap(p=>p.polys.flatMap(q=>q.rings.flat())),
  xx=ps.map(p=>p[0]!),zz=ps.map(p=>p[1]!);
 const half=(p:number[])=>Math.floor((Math.min(...p)+Math.max(...p))/19200);
 return "x"+half(xx)+"-z"+half(zz);
}

const rows=[{owner:g0,src:s0,cell:ownerCell(s0)},{owner:g1,src:s1,cell:ownerCell(s1)},{owner:g2,src:s2,cell:ownerCell(s2)},{owner:g3,src:s3,cell:ownerCell(s3)},{owner:g4,src:s4,cell:ownerCell(s4)},{owner:g5,src:s5,cell:ownerCell(s5)},{owner:g6,src:s6,cell:ownerCell(s6)}] as const;
const boxes:Record<string,Bounds>={};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function keep(id:string,x:number,z:number){
 const b=boxes[id];boxes[id]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)]:[x,z,x,z];
}
for(const {cell,src} of rows)for(const p of src.parts)for(const poly of p.polys)for(const ring of poly.rings)
 for(const point of ring)keep(cell,point[0]!/100,point[1]!/100);
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy[0]!,xy[1]!);
export const eastFootpathCourtsBounds=Object.freeze(boxes);
export const eastFootpathCourtsCards=rows.map(({owner})=>owner.card);
export const eastFootpathCourtsFootprints=Object.freeze(rows.map(({src,cell})=>({id:src.id,ownerCell:cell,sourceParts:src.parts.length})));
export const eastFootpathCourtsEvidence={axes:data.axes,greens:data.greens,
 preparedLawnM2:data.greenAreaM2,preparedPathM2:data.pathAreaM2};
function seam(s:Survey,capOnly:boolean){
 // Adjacent original vector fragments have a tiny centimetre clipping gap.
 // A coplanar cap closes that seam, not a rescaled or convex-hulled source.
 const x0=893.41,x1=893.45,z0=885.66,z1=888.79;
 const at=(x:number,y:number,z:number):XYZ=>[x,y,z];
 s.quad("kondratovo.eastFootpathCourts.4346308066.sourceTileSeam","sourceTileSeam",capOnly?"roof":"weatheredAnthraciteRoof",
  at(x0,3,z0),at(x1,3,z0),at(x1,3,z1),at(x0,3,z1),[0,1,0]);
 if(capOnly)return;
 for(const z of [z0,z1])s.quad("kondratovo.eastFootpathCourts.4346308066.facadeTileSeam"+z,"sourceTileSeam","panelConcrete",
  at(x0,.005,z),at(x1,.005,z),at(x1,3,z),at(x0,3,z),[0,0,z===z0?-1:1]);
}
/** Near tiles own independent rough shells. A distant map can show only
 * caps. Footway surfaces and mapped greens are never represented as roads. */
export function drawEastFootpathCourts(s:Survey,id?:string,showBuildings=true,detail=true):number{
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [name,tris] of Object.entries(p)){
   const ink:Ink=name==="sourceFootway"?"footwayLinkPaving":"roadsideTurf",y=name==="sourceFootway"?.042:.018;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri("kondratovo.eastFootpathCourts."+name+"."+cell,name,ink,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(!showBuildings)return 0;
 let n=0;
 for(const v of rows)if(id===undefined||id===v.cell){
  if(detail)v.owner.place(s);else v.owner.placeOverview(s);
  if(v.src.id==="4346308066")seam(s,!detail);n++;
 }
 return n;
}
