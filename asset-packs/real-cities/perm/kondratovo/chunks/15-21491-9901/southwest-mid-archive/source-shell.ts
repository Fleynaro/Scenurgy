import {Survey,observedCard,type XYZ} from "../../../../../construction/observed-model";

import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";
import {southwestBaseProfile} from "./panorama-baseline";

interface Source {id:string;parts:{id:string;h:number|null;polys:{rings:number[][][];roof:number[];extra?:number[][]}[]}[]}

/** The footprint, top and openings in the cap come from the source plan. The
 * layer contains outer envelopes only; it is not a recorded facade survey. */
export function archiveOwner(src:Source){
 const points=src.parts.flatMap(p=>p.polys.flatMap(s=>s.rings.flat()));
 const xy=(axis:number)=>points.map(p=>p[axis]!/100);
 const axisCenter=(a:number[])=>.5*(Math.min(...a)+Math.max(...a));
 const cx=axisCenter(xy(0)),cz=axisCenter(xy(1));
 function draw(s:Survey,center=false){
  const pos=(p:number[],y:number):XYZ=>[p[0]!/100-(center?cx:0),y,p[1]!/100-(center?cz:0)];
  for(const p of src.parts) for(const [j,g] of p.polys.entries()){
   const tag="archiveSouthwestMid."+src.id+"."+p.id+"."+j;
   const vertices=[...g.rings.flat(),...(g.extra??[])];
   // A footprint with no height needs a tiny paint offset to prevent z-fighting.
   // Do not turn the display offset into walls or a guessed architectural elevation.
   const h=p.h??.013,unknown=p.h===null;
   for(let i=0;i<g.roof.length;i+=3)s.tri(tag+(unknown?".plan":".roof"),unknown?"archiveFootprint":"archiveRoof",unknown?"stone":"roof",pos(vertices[g.roof[i]!]!,h),pos(vertices[g.roof[i+1]!]!,h),pos(vertices[g.roof[i+2]!]!,h),[0,1,0]);
   if(unknown)continue;
   for(const [ri,r] of g.rings.entries()){
    const signed=r.reduce((a,v,i)=>{const w=r[(i+1)%r.length]!;return a+v[0]!*w[1]!-w[0]!*v[1]!;},0),orientation=Math.sign(signed)*(ri===0?1:-1);
    for(const [i,v] of r.entries()){
     const w=r[(i+1)%r.length]!,dx=w[0]!-v[0]!,dz=w[1]!-v[1]!,l=Math.hypot(dx,dz);
     if(l<1)continue;
     s.quad(tag+".wall"+ri+"."+i,"archiveWall","stone",pos(v,0),pos(w,0),pos(w,h),pos(v,h),[orientation*dz/l,0,-orientation*dx/l]);
    }
   }
  }
  return {sourceGroup:src.id,sourcePartCount:src.parts.length,maxHeightM:Math.max(0,...src.parts.map(p=>p.h??0)),missingHeightParts:src.parts.filter(p=>p.h===null).length,sourceFrame:"perm-kondratovo-enu-v1"};
 }
 const base=roughOwner(src as unknown as RoughFootprint,southwestBaseProfile(src.id),"15/21491/9901");
 const card=observedCard("perm-kondratovo-archive-"+src.id,"Кондратово · "+src.id,"Пермь / Кондратово / Дома","Исходные оболочки MapToGame. Если высоты нет в архиве, показан плоский контур.",lod=>{const s=new Survey(lod);return s.model(draw(s,true));});
 return {place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="panorama"?base.placeBase(s):draw(s),placeBase:base.placeBase,card:{...base.card,id:card.id,name:card.name}};
}
