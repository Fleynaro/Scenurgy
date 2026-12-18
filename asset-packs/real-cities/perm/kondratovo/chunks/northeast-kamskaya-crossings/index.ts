import type {Survey,Ink,XZ,XYZ} from "../../../../construction/observed-model";
import {kamskayaNorthPaint} from "../15-21490-9902/northeast-kamskaya-crossings/observed-4954355";
import {kamskayaSouthPaint} from "../15-21491-9902/northeast-kamskaya-crossings/observed-4948630";
import type {CrossingPaint} from "./types";
export const northeastCrossings=[kamskayaNorthPaint,kamskayaSouthPaint] as const;
export const northeastCrossingAxisIds:ReadonlySet<string>=new Set(northeastCrossings.map(x=>x.id));

type Stripe={id:string;ink:Ink;poly:readonly XZ[]};
function createStripes(p:CrossingPaint):Stripe[]{
 const [[ax,az],[bx,bz]]=p.axis,L=Math.hypot(bx-ax,bz-az),tx=(bx-ax)/L,tz=(bz-az)/L;
 const point=(u:number,v:number):XZ=>[p.centre[0]+u*tx-v*tz,p.centre[1]+u*tz+v*tx];
 return Array.from({length:p.bands},(_,i)=>{
  const center=(p.width-p.barWidth)*(i/(p.bands-1)-.5),a=center-p.barWidth*.5,b=center+p.barWidth*.5,v=p.depth*.5;
  return {id:`kondratovo.ne.cross${p.id}.band${i}`,ink:i%2?(p.colour==="clear"?"roadPaintBrightYellow":"roadPaintFadedYellow"):(p.colour==="clear"?"roadPaintHistoricWhite":"roadPaintFadedWhite"),
   poly:[point(a,-v),point(b,-v),point(b,v),point(a,v)]};
 });
}
const stripes=northeastCrossings.flatMap(createStripes);
function cut(poly:readonly XZ[],k:0|1,x:number,side:number):XZ[]{
 const result:XZ[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i]!,b=poly[(i+1)%poly.length]!,da=(a[k]-x)*side,db=(b[k]-x)*side;
  if(da>=0)result.push(a);
  if((da<0&&db>0)||(da>0&&db<0)){const t=da/(da-db);result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
 }
 return result;
}
const fragments=new Map<string,Stripe[]>();
// A drawn stripe can cross a GAME cell even though the archive crossing has a
// single stable ID. Split vertices, never replicate the whole 2D face per cell.
for(const s of stripes){
 const xs=s.poly.map(p=>p[0]),zs=s.poly.map(p=>p[1]);const lo=(v:number[])=>Math.floor(Math.min(...v)/96),hi=(v:number[])=>Math.floor(Math.max(...v)/96);
 for(let x=lo(xs);x<=hi(xs);x++)for(let z=lo(zs);z<=hi(zs);z++){
  const p=cut(cut(cut(cut(s.poly,0,x*96,1),0,(x+1)*96,-1),1,z*96,1),1,(z+1)*96,-1);
  if(p.length<3)continue;
  const key=`x${x}-z${z}`,bucket=fragments.get(key)??[];bucket.push({...s,poly:p});fragments.set(key,bucket);
 }
}
export const northeastCrossingCells:ReadonlySet<string>=new Set(fragments.keys());
/** Static and game-cell geometry share the same 26 physical strips. No sign,
 * vehicle, sidewalk, access route or replacement road is generated here. */
export function drawNortheastRecordedCrossings(d:Survey,cell?:string):number{
 let n=0;
 for(const s of cell?fragments.get(cell)??[]:stripes){
  const at=(p:XZ):XYZ=>[p[0],.047,p[1]];
  for(let i=2;i<s.poly.length;i++)d.tri(s.id,"publicRoadCrossingPaint",s.ink,at(s.poly[0]!),at(s.poly[i-1]!),at(s.poly[i]!),[0,1,0]);
  n++;
 }
 return n;
}
