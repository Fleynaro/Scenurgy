import {Survey,observedCard,type XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

const up:XYZ=[0,1,0];
export type NorthArchiveId=keyof typeof source.build;
export const northBoundaryArchiveSource=source;
export const northBoundaryArchiveBounds=baked.bounds;
export const northBoundaryArchiveMetrics=baked.metrics;
export const northBoundaryArchiveBoxes=baked.houses;

/** Roles are archival: an inferred blank envelope must remain distinguishable
 * from a panorama-authored facade and retain the standard archive toggle. */
export function makeNorthArchiveHouse(id:NorthArchiveId){
 const raw=source.build[id],g=baked.houses[id];
 const key="kondratovo.mulyanka.extensionNorth."+id;
 const draw=(s:Survey,cell?:string,overview=false,center=false):boolean=>{
  if(cell!==undefined&&cell!==g.cell)return false;
  const [e,n,E,N]=g.bounds,cx=center?(e!+E!)*.5:0,cz=center?(n!+N!)*.5:0;
  const xyz=(p:readonly number[],h:number):XYZ=>[p[0]!-cx,h,p[1]!-cz];
  const h=overview?.041:raw.height;
  for(const [a,b,c] of g.roof)s.tri(key+".roof","archiveMeasuredRoof","fadedZincRoof",xyz(a!,h),xyz(b!,h),xyz(c!,h),up);
  if(overview)return true;
  for(const [i,ring] of raw.rings.entries()){
   const p=ring.slice(0,-1); // Archive polygon repeats the first corner only to close its ring.
   const sign=Math.sign(p.reduce((a,b,k)=>{const c=p[(k+1)%p.length]!;return a+b[0]!*c[1]!-b[1]!*c[0]!;},0))*(i===0?1:-1);
   for(const [k,a] of p.entries()){
    const b=p[(k+1)%p.length]!,e=b[0]!-a[0]!,n=b[1]!-a[1]!,len=Math.hypot(e,n);
    s.quad(key+".facade."+i+"."+k,"archiveMeasuredWall","baseGray",xyz(a,0),xyz(b,0),xyz(b,h),xyz(a,h),[sign*n/len,0,-sign*e/len]);
   }
  }
  return true;
 };
 return {place:draw,card:observedCard("perm-kondratovo-archive-"+id,
  "Северное расширение · контур "+id,"Пермь / Кондратово / Архив",
  "Полный исходный контур и указанная на карте высота. Фасады пока не сверены.",
  lod=>{const s=new Survey(lod);draw(s,undefined,false,true);
   return s.model({sourceGroup:id,sourcePartCount:1,maxHeightM:raw.height,sourceFrame:source.frame,evidence:"Original archive shell only"});})};
}

export function drawNorthBoundaryArchiveRoads(d:Survey,cell?:string):void{
 for(const [id,ts] of Object.entries(baked.road)){
  if(cell!==undefined&&cell!==id)continue;
  const P=(p:readonly number[]):XYZ=>[p[0]!/1000,.029,p[1]!/1000];
  const tag="kondratovo.mulyanka.extensionNorth.legacyAccess."+id;
  for(const [a,b,c] of ts)d.tri(tag,"archiveConnectedStreet","roadWingTarmac",P(a!),P(b!),P(c!),up);
 }
}
