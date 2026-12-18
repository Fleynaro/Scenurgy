import type {GalleryValues} from "@scenurgy/asset-sdk";
import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import {roughOwner,type RoughFootprint,type RoughProfile} from "../../../construction/rough-owner";

type Mode="archive"|"panorama";
type Finish=(s:Survey,shift:XZ)=>Record<string,string|number>;
/** Preserve original archive mode and use one and the same drawing for the streamed
 * site and the centred card. Only the displayed gable eave, not its source data, is lowered. */
export function exterior(source:RoughFootprint,profile:RoughProfile,draw:Finish,eaveM?:number){
 const native=roughOwner(source,profile,"15/21490/9902");
 const points=source.parts.flatMap(p=>p.polys.flatMap(x=>x.rings.flat()));
 const center:XZ=[(Math.min(...points.map(p=>p[0]))+Math.max(...points.map(p=>p[0])))/200,
   (Math.min(...points.map(p=>p[1]))+Math.max(...points.map(p=>p[1])))/200];
 const study=eaveM===undefined?native:roughOwner({...source,parts:source.parts.map(p=>({...p,h:eaveM}))},profile,"15/21490/9902");
 const place=(s:Survey,mode:Mode="panorama")=>{
   if(mode==="archive")return native.place(s,mode);
   const facts=study.place(s,mode);return {...facts,...draw(s,[0,0])};};
 return {place,card:{...native.card,build:(v:GalleryValues)=>{
   const base=(v.heightMode==="archive"?native:study).card.build(v);
   if(v.heightMode==="archive")return base;
   const d=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");const extra=d.model(draw(d,center));
   return {...base,meshes:[...base.meshes,...extra.meshes],facts:{...base.facts,...extra.facts}};
 }}};
}
export function frontage(s:Survey,shift:XZ,a:XZ,b:XZ,id:string){
 const len=Math.hypot(b[0]-a[0],b[1]-a[1]);const u:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:XZ=[u[1],-u[0]];
 const at=(x:number,y:number,d=0):XYZ=>[a[0]-shift[0]+u[0]*x+n[0]*d,y,a[1]-shift[1]+u[1]*x+n[1]*d];
 const pane=(tag:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,d=.025,kind="facadePanel")=>{
  s.quad(id+"."+tag,kind,ink,at(x0,y0,d),at(x1,y0,d),at(x1,y1,d),at(x0,y1,d),[n[0],0,n[1]]);};
 const block=(tag:string,ink:Ink,x:number,y:number,d:number,w:number,h:number,depth:number,kind="facadePanel")=>
  s.box(id+"."+tag,kind,ink,at(x,y,d),u,n,w,h,depth);
 return {len,u,n,at,pane,block};
}
