import type {GalleryValues} from "@scenurgy/asset-sdk";
import {Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import {g1580377784 as archive} from "./g1580377784";
import source from "./g1580377784.review.json";

export const naberezhnaya902Source=source;
const prefix="kondratovo.naber902.g1580377784.";
const up:XYZ=[0,1,0];
const center:XZ=[554,256];
const p2=(p:readonly number[]):XZ=>[p[0]!*0.01,p[1]!*0.01];
const sign=(r:XZ[])=>Math.sign(r.reduce((sum,p,i)=>{const q=r[(i+1)%r.length]!;return sum+p[0]*q[1]-p[1]*q[0];},0));
type Bay=readonly [number,number,number,number];
const bays:readonly Bay[]=[[.175,.275,3.54,4.97],[.431,.559,3.64,5.07],[.781,.856,3.68,5.01]];

/** Only west edge 5 and the distinctive roof are visible across the street
 * scene. Exterior photographic trim never reconstructs an entrance or yard. */
function draw(s:Survey,local:boolean,includeArchive:boolean,overview=false){
 const o=local?center:[0,0];
 const vtx=(p:readonly number[]):XYZ=>[p[0]!-o[0]!,p[1]!,p[2]!-o[1]!];
 let windows=0,sourceHeights=0;
 for(const p of source.sourceParts){
  const main=p.id===source.sourceMain;
  if(!main&&!includeArchive)continue;
  const id=prefix+p.id,poly=p.polys[0]!,rings=poly.rings.map(r=>r.map(p2)),pts=rings.flat();
  sourceHeights++;
  if(main){
   for(const [a,b,c] of source.roof)s.tri(id+".roof","crossValidatedHippedRoof","brownSlateRoof",vtx(a!),vtx(b!),vtx(c!),up);
  }else{
   const at=(q:XZ):XYZ=>[q[0]-o[0]!,p.h,q[1]-o[1]!];
   for(let j=0;j<poly.roof.length;j+=3)s.tri(id+".roof","auxSourceCap","roof",
    at(pts[poly.roof[j]!]!),at(pts[poly.roof[j+1]!]!),at(pts[poly.roof[j+2]!]!),up);
  }
  if(overview)continue;
  const ring=rings[0]!,d=sign(ring);
  for(const [i,a] of ring.entries()){
   const b=ring[(i+1)%ring.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),n:XZ=[d*dz/l,-d*dx/l];
   const k=id+".wall"+i,away:XYZ=[n[0],0,n[1]];
   const P=(u:number,y:number,d=0):XYZ=>[a[0]+u*dx+d*n[0]-o[0]!,y,a[1]+u*dz+d*n[1]-o[1]!];
   const r=(name:string,kind:string,ink:Ink,u:number,v:number,y:number,h:number,offset=.0)=>
    s.quad(k+"."+name,kind,ink,P(u,y,offset),P(v,y,offset),P(v,h,offset),P(u,h,offset),away);
   const clear=main&&i===source.edge;
   const body:Ink=clear?"warmBrick":main?"pale":"umber";
   const h=p.h;
   r("shell","exactSourcePlanExterior",body,0,1,0,h);
   if(main){
    const border=source.borders[i]!;
    for(let j=1;j<border.length;j++){
     const a=border[j-1]!,b=border[j]!,pa=vtx(a),pb=vtx(b);
     if(Math.max(pa[1],pb[1])>h+1e-6)s.quad(k+".support","closedRoofToWall",body,[pa[0],h,pa[2]],[pb[0],h,pb[2]],pb,pa,away);
    }
   }
   if(!clear)continue;
   r("edgeFlash","observedDarkEave","brownSlateRoof",.003,.997,h-.17,h,.034);
   if(s.lod==="far")continue;
   for(const [j,[a,b,y,t]] of bays.entries()){
    r("reveal"+j,"darkWindowReveal","shopWalnut",a-.006,b+.006,y-.08,t+.055,.032);
    r("frame"+j,"observedDarkWindowFrame","black",a-.002,b+.002,y-.030,t+.025,.046);
    r("glass"+j,"witnessedUpperWestGlazing",j===1?"glass2":"smokeGlass",a+.004,b-.004,y+.027,t-.026,.055);
    if(s.lod==="near"){
     if(j===1){const m=(a+b)*.5;r("mullion"+j,"observedWindowMullion","black",m-.002,m+.002,y,t,.066);}
     r("sill"+j,"weatheredWindowSill","sill",a-.006,b+.006,y-.119,y-.073,.069);
    }
    windows++;
   }
  }
 }
 if(!overview){
  const [x,y,z]=vtx(source.chimney),h=Math.max(.85,source.crestEstimateM-.15-y);
  s.box(prefix+"chimney","witnessedMasonryStack","russet",[x,y+(h-.24)*.5,z],[1,0],[0,1],.73,h+.24,.69);
  if(s.lod!=="far")s.box(prefix+"chimneyCap","brickStackCoping","deepBrick",[x,y+h-.02,z],[1,0],[0,1],.81,.10,.76);
  if(s.lod!=="far")for(const [i,[a,b,c,d]] of source.roofLights.entries())
   s.quad(prefix+"sky"+i,"triangulatedRoofLight",i===1?"skyGlass":"fadedZincRoof",vtx(a!),vtx(b!),vtx(c!),vtx(d!),up);
 }
 return {sourceGroup:source.id,sourceHeights,footprintsOnly:0,windowCount:windows,
   crestEstimateM:source.crestEstimateM,sourceHeightM:source.sourceHeightM,
   evidence:"Two matched public roof views; relative roof height only. Lower frontage is obscured."};
}
export function placeNaberezhnaya902(s:Survey,overview:boolean,showArchive:boolean){return draw(s,false,showArchive,overview);}
export const naberezhnaya902={
 ...archive,
 card:{...archive.card,build:(v:GalleryValues)=>{
  if(v.heightMode==="archive"||v.heightMode==="base")return archive.card.build(v);
  const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");return s.model(draw(s,true,true));
 }},
};
