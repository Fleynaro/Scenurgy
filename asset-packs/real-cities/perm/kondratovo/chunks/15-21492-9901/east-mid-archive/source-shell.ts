import {Survey,observedCard,type XYZ} from "../../../../../construction/observed-model";

/** MapToGame's vector-layer building primitive, not a reconstruction from a photograph.
 * Preserve every polygon, hole, part height, lower edge, and source cap triangulation.
 * The generated JSON uses the same district ENU centimetres as neighbouring archive tiles. */
interface Source {id:string;parts:{id:string;h:number;minH:number;polys:{rings:number[][][];roof:number[]}[]}[]}
export function archiveOwner(src:Source){
 const points=src.parts.flatMap(p=>p.polys.flatMap(s=>s.rings.flat()));
 const xy=(axis:number)=>points.map(p=>p[axis]!/100);
 const axisCenter=(a:number[])=>.5*(Math.min(...a)+Math.max(...a));
 const cx=axisCenter(xy(0)),cz=axisCenter(xy(1));
 function draw(s:Survey,center=false){
  const pos=(p:number[],y:number):XYZ=>[p[0]!/100-(center?cx:0),y,p[1]!/100-(center?cz:0)];
  for(const p of src.parts) for(const [j,g] of p.polys.entries()){
   const tag="archiveEastMid."+src.id+"."+p.id+"."+j;
   const vertices=g.rings.flat();
   for(let i=0;i<g.roof.length;i+=3)s.tri(tag+".roof","archiveRoof","roof",pos(vertices[g.roof[i]!]!,p.h),pos(vertices[g.roof[i+1]!]!,p.h),pos(vertices[g.roof[i+2]!]!,p.h),[0,1,0]);
   for(const [ri,r] of g.rings.entries()){
    const signed=r.reduce((a,v,i)=>{const w=r[(i+1)%r.length]!;return a+v[0]!*w[1]!-w[0]!*v[1]!;},0);
    const orientation=Math.sign(signed)*(ri===0?1:-1);
    for(const [i,v] of r.entries()){
     const w=r[(i+1)%r.length]!,dx=w[0]!-v[0]!,dz=w[1]!-v[1]!,l=Math.hypot(dx,dz);
     if(l<1)continue;
     s.quad(tag+".wall"+ri+"."+i,"archiveWall","stone",pos(v,p.minH),pos(w,p.minH),pos(w,p.h),pos(v,p.h),[orientation*dz/l,0,-orientation*dx/l]);
    }
   }
  }
  return {sourceGroup:src.id,sourcePartCount:src.parts.length,maxHeightM:Math.max(...src.parts.map(p=>p.h)),sourceFrame:"perm-kondratovo-enu-v1"};
 }
 const card=observedCard("perm-kondratovo-archive-"+src.id,"Кондратово · "+src.id,"Пермь / Кондратово / Дома","Исходные части и высоты MapToGame. Фасады пока не уточнены.",lod=>{const s=new Survey(lod);return s.model(draw(s,true));});
 return {place:(s:Survey)=>draw(s),card};
}
