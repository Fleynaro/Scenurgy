import type {GalleryValues} from "@scenurgy/asset-sdk";
import {observedCard,Survey,type Ink,type LOD,type XYZ} from "../../../construction/observed-model";
import type {ArchivePart,CM} from "../area/types";

/** A separate owner and independent module per source building. Reuse construction
 * primitives, not a generic replacement for the identities or shapes of the houses. */
export interface RoughFootprint {readonly id:string;readonly parts:readonly ArchivePart[]}
export interface RoughProfile {
  type?:string;number?:string;description?:string;wall?:Ink;cap?:Ink;provisionalHeightM?:number;
  /** Inferred openings are optional, are never doors and aren't evidence of an entrance.
   * Do not enable them on occluded, anonymous or ambiguous walls. */
  inferBays?:boolean; suppressBays?:boolean;
  /** An independently matched public-street source may specify an observed facing.
   * Other faces keep their neutral prior; this must not promote the entire house. */
  publicFace?:{ outward:readonly [number,number];wall:Ink;source:string;};
}
type Mode="archive"|"panorama";
const frame=(g:RoughFootprint)=>{
 let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
 for(const p of g.parts)for(const d of p.polys)for(const r of d.rings)for(const [x,z] of r){
   x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
 }
 return {cx:(x0+x1)*.005,cz:(z0+z1)*.005};
};
/** Source triangulation already accounts for holes and multipart boundaries, including
 * extra vertices introduced when clipping a roof. Never convex-hull or reorient the group. */
export function roughOwner(g:RoughFootprint,profile:RoughProfile={},tile=""){
 const {cx,cz}=frame(g);
 const partKey="rough"+g.id;
 const kind=profile.type??"unknown";
 const base:Ink=profile.wall??(kind==="urban-sport"?"panelConcrete":kind==="urban-edu"?"pale":"chalk");
 const cap:Ink=profile.cap??(kind==="urban-edu"||kind==="urban-sport"?"roof":"fadedZincRoof");
 function draw(s:Survey,mode:Mode,local=false,capsOnly=false){
   let inferredHeights=0,sourceHeights=0,footprintsOnly=0,windowCount=0,maxY=0;
   const xyz=(p:CM,h:number):XYZ=>[p[0]/100-(local?cx:0),h,p[1]/100-(local?cz:0)];
   for(let pidx=0;pidx<g.parts.length;pidx++){
     const part=g.parts[pidx]!,has=part.h!=null&&Number.isFinite(part.h)&&part.h>0;
     const h=has?part.h!:mode==="panorama"&&profile.provisionalHeightM!=null&&profile.provisionalHeightM>0?profile.provisionalHeightM:.013;
     if(has)sourceHeights++;else if(h>.014)inferredHeights++;else footprintsOnly++;
     maxY=Math.max(h,maxY);
     for(const [di,d] of part.polys.entries()){
       const id=partKey+".p"+pidx+".d"+di,flat=[...d.rings.flat(),...(d.extra??[])];
       for(let i=0;i<d.roof.length;i+=3)s.tri(id+".cap","roof",mode==="archive"?"roof":cap,
         xyz(flat[d.roof[i]!]!,h),xyz(flat[d.roof[i+1]!]!,h),xyz(flat[d.roof[i+2]!]!,h),[0,1,0]);
       if(capsOnly||h<=.014)continue;
       for(const [ri,ring] of d.rings.entries()){
         const area2=ring.reduce((sum,a,i)=>{const b=ring[(i+1)%ring.length]!;return sum+a[0]*b[1]-b[0]*a[1]},0);
         const sign=Math.sign(area2)*(ri===0?1:-1);
         for(let i=0;i<ring.length;i++){
           const a=ring[i]!,b=ring[(i+1)%ring.length]!,dx=(b[0]-a[0])*.01,dz=(b[1]-a[1])*.01,l=Math.hypot(dx,dz);
           if(l<.015)continue;
           const tx=dx/l,tz=dz/l,nx=sign*tz,nz=-sign*tx,n:XYZ=[nx,0,nz],aa=xyz(a,0);
           const v=(u:number,y:number,offset=0):XYZ=>[aa[0]+tx*u+nx*offset,y,aa[2]+tz*u+nz*offset];
           const rect=(tag:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,o=0)=>
             s.quad(id+"."+tag,tag==="inferredBay"?"window":"wall",ink,v(u0,y0,o),v(u1,y0,o),v(u1,y1,o),v(u0,y1,o),n);
           const photo=profile.publicFace;
           const wall=mode==="archive"?"stone":photo&&nx*photo.outward[0]+nz*photo.outward[1]>.8?photo.wall:base;
           if(mode==="archive"||s.lod==="far"||h<1){
             rect("wall",wall,0,l,0,h);continue;
           }
           // Pigment breaks share the actual wall plane. No extra offset/floating plinth or fascia.
           const plinth=Math.min(.38,h*.11),eave=h-Math.min(.12,h*.035);
           rect("base","seamConcrete",0,l,0,plinth);rect("wall",wall,0,l,plinth,eave);rect("edge",cap,0,l,eave,h);
           if(ri||!profile.inferBays||profile.suppressBays||l<4.2||h<2.8)continue;
           const floors=Math.max(1,Math.min(14,Math.round(h/3))),bays=Math.min(36,Math.floor(l/3.35));
           for(let floor=0;floor<floors;floor++)for(let j=0;j<bays;j++){
             const u=(j+.5)*l/bays,mid=(floor+.52)*h/floors,half=Math.min(.59,l/bays*.22),hh=Math.min(.64,h/floors*.22);
             if(s.lod==="near")rect("inferredReveal","sill",u-half-.06,u+half+.06,mid-hh-.06,mid+hh+.06,.011);
             rect("inferredBay","smokeGlass",u-half,u+half,mid-hh,mid+hh,.019);windowCount++;
           }
         }
       }
     }
   }
   return {sourceGroup:g.id,sourceOwner:tile,sourceVolumes:g.parts.length,sourceHeights,inferredHeights,footprintsOnly,windowCount,
     maxHeightM:maxY,facadeEvidence:"rough; unreviewed planes and openings are schematic, not photographic evidence",sourceType:kind,
     ...(profile.publicFace?{publicFaceSource:profile.publicFace.source}:{})};
 }
 const build=(lod:LOD,mode:Mode)=>{const s=new Survey(lod);return s.model(draw(s,mode,true));};
 const alt=profile.number?"№ "+profile.number:"объект "+g.id;
 const card=observedCard("perm-kondratovo-rough-"+g.id,"Кондратово, "+alt+" · черновик","Пермь / Кондратово / Дома",profile.description??
   "Независимый черновик по исходному контуру. Высоты без источника и проёмы, если показаны, приблизительны.",lod=>build(lod,"panorama"));
 return {card:{...card,fields:[...card.fields,{key:"heightMode",kind:"select" as const,label:"Высоты",group:"Источник",
    options:[{value:"panorama",label:"Рабочий черновик"},{value:"archive",label:"Только архив"}]}],
    build:(v:GalleryValues)=>build(v.lod==="far"?"far":v.lod==="mid"?"mid":"near",v.heightMode==="archive"?"archive":"panorama")},
   place:(s:Survey,mode:Mode="panorama")=>draw(s,mode),
   placeOverview:(s:Survey)=>draw(s,"archive",false,true)};
}
