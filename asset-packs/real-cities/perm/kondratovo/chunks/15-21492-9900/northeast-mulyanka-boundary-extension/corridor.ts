import {Survey,observedCard,type XYZ} from "../../../../../construction/observed-model";
import {drawNorthFieldRoof,northPhotoFieldEvidence} from "../northeast-photo-field-edge";
import source from "./corridor.source.json";
import baked from "./corridor.generated.json";

const up:XYZ=[0,1,0];
export type NorthCorridorId=keyof typeof source.build;
export const northCorridorSource=source;
export const northCorridorBounds=baked.bounds;
export const northCorridorMetrics=baked.metrics;
export const northCorridorHouses=baked.houses;

/** Each original group has a stable catalogue entry and one 96m owner.
 * Multipart originals keep their individual heights/rings; no feature from a
 * neighbouring lot is copied or implicitly moved to the owner-cell boundary. */
export function makeNorthCorridorOwner(id:NorthCorridorId){
 const raw=source.build[id],g=baked.houses[id];
 const key="kondratovo.mulyanka.northCorridor."+id;
 const draw=(s:Survey,cell?:string,overview=false,center=false):boolean=>{
  if(cell!==undefined&&cell!==g.cell)return false;
  const [e,n,E,N]=g.bounds,cx=center?(e!+E!)*.5:0,cz=center?(n!+N!)*.5:0;
  const xyz=(p:readonly number[],h:number):XYZ=>[p[0]!-cx,h,p[1]!-cz];
  for(const [partIndex,part] of raw.entries()){
   const name=key+"."+part.ref.partId,y=overview?.041:part.height;
   const shaped=overview?undefined:drawNorthFieldRoof(s,name,id,
    part.rings[0]!.slice(0,-1).map(p=>[p[0]!-cx,p[1]!-cz] as const),y);
   if(shaped===undefined)for(const [a,b,c] of g.roofs[partIndex]!)
    s.tri(name+".roof","archiveMeasuredRoof","fadedZincRoof",xyz(a!,y),xyz(b!,y),xyz(c!,y),up);
   if(overview)continue;
   for(const [i,ring] of part.rings.entries()){
    const points=ring.slice(0,-1);
    const sign=Math.sign(points.reduce((sum,p,k)=>{const q=points[(k+1)%points.length]!;
     return sum+p[0]!*q[1]!-p[1]!*q[0]!;},0))*(i===0?1:-1);
    for(const [k,a] of points.entries()){
     const b=points[(k+1)%points.length]!,e=b[0]!-a[0]!,n=b[1]!-a[1]!,len=Math.hypot(e,n);
     if(len<.0001)continue;
     s.quad(name+".wall."+i+"."+k,"archiveMeasuredWall","baseGray",
      xyz(a,0),xyz(b,0),xyz(b,shaped??y),xyz(a,shaped??y),[sign*n/len,0,-sign*e/len]);
    }
   }
  }
  return true;
 };
 return {place:draw,card:observedCard("perm-kondratovo-archive-"+id,
  "Архивная группа "+id,"Пермь / Кондратово / Север",
  "Полные исходные контуры и измеренные высоты. Фасады пока не сверены.",
  lod=>{const s=new Survey(lod);draw(s,undefined,false,true);
   return s.model({sourceGroup:id,sourcePartCount:raw.length,maxHeightM:Math.max(...raw.map(p=>p.height)),
    sourceFrame:source.frame,evidence:id===northPhotoFieldEvidence.upperFront.owner?
     "Original footprint and maximum height; roof and visible pale upper gable checked against two panorama directions, other walls neutral":
     "Original archive shell only"});})};
}

export function drawNorthCorridorRoads(s:Survey,cell?:string):void{
 for(const [id,ts] of Object.entries(baked.road)){
  if(cell!==undefined&&cell!==id)continue;
  const p=(a:readonly number[]):XYZ=>[a[0]!/1000,.029,a[1]!/1000];
  const name="kondratovo.mulyanka.northCorridor.road."+id;
  for(const [a,b,c] of ts)s.tri(name,"archiveConnectedStreet","roadWingTarmac",p(a!),p(b!),p(c!),up);
 }
}
