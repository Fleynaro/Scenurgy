import {Survey,observedCard,type XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export type ForkOwnerId=keyof typeof source.build;
const up:XYZ=[0,1,0];

/** Exact uncut source groups; a street-facing photograph was not verified. */
export function forkOwner(id:ForkOwnerId){
 const sourceParts=source.build[id],receipt=baked.houses[id];
 function place(s:Survey,cell?:string,overview=false,center=false):boolean{
  if(cell!==undefined&&cell!==receipt.cell)return false;
  const [e,n,E,N]=receipt.bounds,cx=center?(e!+E!)/2:0,cz=center?(n!+N!)/2:0;
  const xyz=(p:readonly number[],h:number):XYZ=>[p[0]!-cx,h,p[1]!-cz];
  for(const [partIndex,part] of sourceParts.entries()){
   const key="kondratovo.yablokovaNorthFork."+id+"."+part.ref.partId,y=overview?.041:part.height;
   for(const [a,b,c] of receipt.roofs[partIndex]!)
    s.tri(key,"archiveMeasuredRoof","fadedZincRoof",xyz(a!,y),xyz(b!,y),xyz(c!,y),up);
   if(overview)continue;
   for(const [i,ring] of part.rings.entries()){
    const points=ring.slice(0,-1);
    const winding=Math.sign(points.reduce((sum,p,k)=>{const q=points[(k+1)%points.length]!;
     return sum+p[0]!*q[1]!-p[1]!*q[0]!;},0))*(i===0?1:-1);
    for(const [k,a] of points.entries()){
     const b=points[(k+1)%points.length]!,e0=b[0]!-a[0]!,n0=b[1]!-a[1]!,len=Math.hypot(e0,n0);
     if(len<.0001)continue;
     s.quad(key+".wall."+i+"."+k,"archiveMeasuredWall","baseGray",
      xyz(a,0),xyz(b,0),xyz(b,y),xyz(a,y),[winding*n0/len,0,-winding*e0/len]);
    }
   }
  }
  return true;
 }
 return {place,card:observedCard("perm-kondratovo-archive-"+id,
  "Исходное строение "+id,"Пермь / Кондратово / Яблокова",
  "Необрезанные контуры и высоты источника. Фасады не сверены по панорамам.",
  lod=>{const s=new Survey(lod);place(s,undefined,false,true);
   return s.model({sourceGroup:id,sourcePartCount:sourceParts.length,maxHeightM:Math.max(...sourceParts.map(p=>p.height)),
    sourceFrame:source.frame,evidence:"Original archive shell only"});})};
}
