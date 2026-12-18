import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const krasavinskayaCentralCourtSource=source;
export const krasavinskayaCentralCourtBounds=baked.bounds;
export const krasavinskayaCentralCourtMetrics={
 newAxisM:baked.newAxisM,actualCrossing:baked.actualCrossing,verges:baked.verges,joins:baked.joins,
 retainedEarlierApproachM:baked.retainedEarlierApproachM,publishedRoadAxis:baked.publishedRoadAxis,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;
type Curb={sourceId:string;heightM:number;a:readonly number[];b:readonly number[]};
const curbCells:Readonly<Record<string,readonly Curb[]>>=baked.curbCells;

export function drawKrasavinskayaCentralCourt(s:Survey,cell?:string){
 let walk=0,verge=0,curb=0;
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [src,tris] of Object.entries(lots)){
   const green=src.startsWith("verge-"),y=green?.012:.054;
   const p=(a:number[]):XYZ=>[a[0]!/1000,y,a[1]!/1000];
   for(const [a,b,c] of tris){
    s.tri("kondratovo.shkolnaya.krasavinskayaCentralCourt."+src+"."+id,
      green?"sourceLawn":"surveyedCourtyardFootway",
      green?"roadsideTurf":"pavement",p(a!),p(b!),p(c!),[0,1,0]);
    if(green)verge++;else walk++;
   }
  }
  if(s.lod!=="far")for(const c of curbCells[id]??[]){
   const dx=c.b[0]!-c.a[0]!,dz=c.b[1]!-c.a[1]!,l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]];
   const center:XYZ=[(c.a[0]!+c.b[0]!)/2,.012+c.heightM/2,(c.a[1]!+c.b[1]!)/2];
   s.box("kondratovo.shkolnaya.krasavinskayaCentralCourt.curb."+c.sourceId+"."+id,
      "observedLowCurb","stone",center,u,n,l,c.heightM,.10);
   curb++;
  }
 }
 return {walk,verge,curb};
}