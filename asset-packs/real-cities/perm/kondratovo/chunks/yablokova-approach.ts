import {type Survey,type XYZ,type XZ} from "../../../construction/observed-model";
import {sourceSeamPatch} from "../area/source-seam";
import {vodoprovodnayaTail} from "./15-21491-9902/northeast-expansion/vodoprovodnaya-tail.source";
import {yablokovaFirstPage} from "./15-21491-9901/northeast-expansion/yablokova-first-page.source";

export const yablokovaApproachSource=[vodoprovodnayaTail,yablokovaFirstPage] as const;
export const yablokovaApproachRoadId=vodoprovodnayaTail.id;
/** Same presentation width as archiveDistrict for class 7. It is not a
 * surveyed real-world lane width. No embankment, sidewalk or lane is inferred. */
export const yablokovaApproachRibbonWidthM=6.5;
const HALF=yablokovaApproachRibbonWidthM/2;
const ROAD_Y=.025,UP=[0,1,0] as const;
const dist=(a:XZ,b:XZ)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const direction=(a:XZ,b:XZ):XZ=>{const n=dist(a,b);return [(b[0]-a[0])/n,(b[1]-a[1])/n];};
const norm=([x,z]:XZ):XZ=>[-z,x];
const dot=(a:XZ,b:XZ)=>a[0]*b[0]+a[1]*b[1];
const cm=(p:XZ):XZ=>[p[0]*100,p[1]*100];
const length=(p:readonly XZ[])=>p.slice(1).reduce((sum,b,i)=>sum+dist(p[i]!,b),0);
const south=vodoprovodnayaTail.points,north=yablokovaFirstPage.points;
export const yablokovaApproachMetrics=Object.freeze({
 oldCut:[...vodoprovodnayaTail.cutoff.end],
 newT:[...yablokovaFirstPage.verifiedFork.point],
 preservedPageGapM:dist(south.at(-1)!,north[0]!),
 southFragmentM:length(south), northFragmentM:length(north),
 oldToYablokovaM:length(south)+dist(south.at(-1)!,north[0]!)+length(north.slice(0,8)),
 eastOfYablokovaTLengthM:length(north.slice(7)),
 terrainYIsNominal:true,
});
const y=(p:XZ):XYZ=>[p[0],ROAD_Y,p[1]];
const oldDir=direction(vodoprovodnayaTail.cutoff.previous,vodoprovodnayaTail.cutoff.end);
type Surface={key:string;poly:readonly XZ[]};
function ribbon(nodes:readonly XZ[],k:string,oldDir?:XZ):Surface[]{
 // One miter cross-section per genuine source vertex, with no overlapping
 // coplanar quads at the inside of a turn. Ends remain exact source caps.
 const sides=nodes.map((p,i)=>{
  const prior=i>0?direction(nodes[i-1]!,p):oldDir,
    next=i+1<nodes.length?direction(p,nodes[i+1]!):undefined;
  const a=norm(prior??next!),b=norm(next??prior!);
  const c=Math.hypot(a[0]+b[0],a[1]+b[1]),m:XZ=[(a[0]+b[0])/c,(a[1]+b[1])/c];
  const d=HALF/dot(m,b);
  const [offset,scale]=i===0&&oldDir?[norm(oldDir),HALF] as const:[m,d] as const;
  return [[p[0]+offset[0]*scale,p[1]+offset[1]*scale],[p[0]-offset[0]*scale,p[1]-offset[1]*scale]] as const;
 });
 return sides.slice(1).map((b,i)=>({key:k+"."+i,poly:[sides[i]![0],sides[i]![1],b[1],b[0]]}));
}
const seam=sourceSeamPatch([cm(south.at(-2)!),cm(south.at(-1)!),cm(north[0]!),cm(north[1]!)],yablokovaApproachRibbonWidthM);
if(!(yablokovaApproachMetrics.preservedPageGapM<.065&&yablokovaApproachMetrics.preservedPageGapM>.025&&seam.length>=3))
 throw Error("Revalidate the reviewed 7678982 source seam before adding geometry");
const surfaces=[...ribbon(south,"south9902",oldDir),{key:"archivePageSeam",poly:seam},...ribbon(north,"north9901")];
function clip(poly:readonly XZ[],axis:0|1,limit:number,sign:number){
 const result:XZ[]=[];
 for(const [i,a] of poly.entries()){
  const b=poly[(i+1)%poly.length]!,dp=(a[axis]-limit)*sign,dq=(b[axis]-limit)*sign;
  if(dp>=0)result.push(a);
  if(dp*dq<0){const t=dp/(dp-dq);result.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
 }return result;
}
const area=(p:readonly XZ[])=>Math.abs(p.reduce((a,b,i)=>{const c=p[(i+1)%p.length]!;return a+b[0]*c[1]-b[1]*c[0];},0))*.5;
const gameCells=new Map<string,Surface[]>();
for(const {key,poly} of surfaces){
 const xs=poly.map(p=>p[0]),ns=poly.map(p=>p[1]),f=(n:number)=>Math.floor(n/96);
 for(let e=f(Math.min(...xs));e<=f(Math.max(...xs));e++)for(let n=f(Math.min(...ns));n<=f(Math.max(...ns));n++){
  let p=clip(poly,0,e*96,1);p=clip(p,0,(e+1)*96,-1);p=clip(p,1,n*96,1);p=clip(p,1,(n+1)*96,-1);
  if(p.length<3||area(p)<.000001)continue;
  const id="x"+e+"-z"+n,cell=gameCells.get(id)??[];
  cell.push({key,poly:p});gameCells.set(id,cell);
 }
}
export const yablokovaApproachCells=[...gameCells.keys()].sort();
export const yablokovaApproachCellBounds=Object.fromEntries([...gameCells.entries()].map(([key,v])=>{
 const points=v.flatMap(s=>s.poly),e=points.map(a=>a[0]),n=points.map(a=>a[1]);
 return [key,[Math.min(...e),Math.min(...n),Math.max(...e),Math.max(...n)] as const];
}));
/** Full preview and gameplay consume the exact same partitions. This is a
 * selectable additive strip; the existing 342 owners/adjacent town never change. */
export function drawKondratovoYablokovaApproach(s:Survey,gameCell?:string){
 let planArea=0,seamArea=0,renderedCells=0;
 for(const [id,p] of gameCells){if(gameCell&&gameCell!==id)continue;renderedCells++;
  for(const {key,poly} of p){
   const h="kondratovo.expansion.road."+yablokovaApproachRoadId+"."+id+"."+key;
   for(let i=2;i<poly.length;i++)s.tri(h,key==="archivePageSeam"?"sourceRoadSeam":"sourceRoadContinuation","roadWingTarmac",
     y(poly[0]!),y(poly[i-1]!),y(poly[i]!),UP);
   const v=area(poly);planArea+=v;if(key==="archivePageSeam")seamArea+=v;
  }
 }
 return {id:yablokovaApproachRoadId,renderedCells,planArea:+planArea.toFixed(5),seamArea:+seamArea.toFixed(5)};
}
