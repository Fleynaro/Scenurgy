import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";
import layout from "./garden-entry-apron.json";

const entry="2048243170",side="2048243420";
const fronts={
 [entry]:[[497.02,-123.88],[489.72,-125.16],[488.13,-116.27],[495.11,-114.68]],
 [side]:[[507.81,-119.76],[498.60,-121.66],[497.02,-114.36],[506.22,-112.46]],
} as const;
export const gardenEntryEvidence={
 fronts,photo:"1408459242_649011264_23_1759224430",
 approachPhotos:["1408459242_649011264_23_1759224430","1408456176_649011107_23_1759224422"],
 note:"The first narrow elevation is clear; only part of the second south facade is readable under the willow. The second roof remains archive-derived.",
} as const;
export const gardenEntryApronSource=layout;
const P=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
class PublicElevationPass extends Survey {
 constructor(readonly out:Survey,readonly key:string,readonly replaceRoof:boolean){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cn?:readonly [XYZ,XYZ,XYZ]){
  if((this.replaceRoof&&id===this.key+".cap")||id.startsWith(this.key+".r0.w0."))return;
  this.out.tri(id,k,ink,a,b,c,away,cn);
 }
}
export function placeGardenEntryFacade(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 if(id!==entry&&id!==side)return undefined;
 const first=id===entry,base=owner.placeBase(new PublicElevationPass(s,"rough"+id+".p0.d0",first));
 const [a,b,c,d]=fronts[id],l=Math.hypot(b[0]-a[0],b[1]-a[1]),du:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],dn:XZ=[-du[1],du[0]],n:XYZ=[dn[0],0,dn[1]],tag="gardenEntry."+id;
 const pt=(u:number,y:number,v:number):XYZ=>[a[0]+u*du[0]+v*dn[0],y,a[1]+u*du[1]+v*dn[1]];
 const panel=(name:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,z=0)=>s.quad(tag+"."+name,name,ink,pt(x0,y0,z),pt(x1,y0,z),pt(x1,y1,z),pt(x0,y1,z),n);
 panel("observedPaleSkirting","seamConcrete",0,l,0,.12);
 panel("observedSouthCladding",first?"creamSlat":"chalk",0,l,.12,3);
 panel("observedEaveTrim",first?"pale":"chalk",0,l,2.88,3.015,.026);
 const windows=first?[[.46,.75,1.39,2.56]]:[[.78,.53,1.41,2.20],[.59,.48,1.43,2.24]];
 for(const [i,[at,w,bot,top]] of windows.entries()){
  const x=at!*l-w!/2;
  panel("observedDarkWindowFrame."+i,"shopWalnut",x,x+w!,bot!,top!,.018);
  panel("observedNarrowWindow."+i,first?"curtain":"smokeGlass",x+.069,x+w!-.069,bot!+.073,top!-.072,.033);
 }
 if(first){
  const u=blend(blend(a,b),blend(d,c),.37),v=blend(blend(a,b),blend(d,c),.63),h=3,r=5.28,roof:Ink="brownSlateRoof";
  s.tri(tag+".roofSouth","observedHippedRoof",roof,P(a,h),P(b,h),P(u,r),[0,1,0]);
  s.tri(tag+".roofNorth","observedHippedRoof",roof,P(d,h),P(v,r),P(c,h),[0,1,0]);
  s.quad(tag+".roofWest","observedHippedRoof",roof,P(b,h),P(c,h),P(v,r),P(u,r),[0,1,0]);
  s.quad(tag+".roofEast","observedHippedRoof",roof,P(a,h),P(u,r),P(v,r),P(d,h),[0,1,0]);
  if(s.lod!=="far")for(let k=0;k<11;k++){
   const h=.29+k*.225;
   panel("observedHorizontalSidingJoint."+k,"pale",.033,l-.033,h,h+.017,.015);
  }
  // Blue public plaque is visible high on the southwest corner; lettering is not reproduced.
  panel("observedStreetPlaque","darkBlue",l-.93,l-.13,2.62,2.77,.035);
 }
 return base;
}
// Envelope and approximate trunk positions are inferred from the same
// public view, and placed outside the intact recorded footpath's clear width.
const edgeTrees=[
 {p:[487.3,-123.65],kind:"roundCherry",height:5.7,r:2.60},
 {p:[508.08,-126.91],kind:"droopingWillow",height:7.3,r:3.20},
] as const;
function drawEntryTree(s:Survey,t:(typeof edgeTrees)[number]){
 const [x,z]=t.p,h=t.height,r=t.r,willow=t.kind==="droopingWillow",key="gardenEntry.photoApproximateTree."+t.kind;
 s.rod(key+".trunk","photoPlacedTreeTrunk","bark",[x,.012,z],[x+.09,h*.77,z-.11],.19,.060);
 const angleOffset=willow?.8:.2,lim=s.lod==="near"?8:s.lod==="mid"?5:3;
 for(let k=0;k<lim;k++){
  const a=angleOffset+k*2.399,dx=Math.sin(a)*r*(.39+k%4*.11),dz=Math.cos(a)*r*(.38+k%3*.15),b=h*(.47+k%3*.05);
  const c:XYZ=[x+dx,b+.46,z+dz];
  if(s.lod!=="far")s.rod(key+".branch","photoEstimatedBranch","bark",[x,h*.36,z],c,.079,.031,5);
  s.rod(key+".crown","photoEstimatedCanopy",k%3?"canopyOlive":"canopyFadedOchre",c,[x+dx*.68,h*(.88+.04*(k%3)),z+dz*.73],.57,r*(willow?.19:.25),s.lod==="near"?8:6);
  s.rod(key+".tips","photoEstimatedCanopyTips",k%3?"canopyCool":"canopyLeafTip",[x+dx*.64,h*(.87+.04*(k%3)),z+dz*.72],[x+dx*.4,h*(.96+.01*(k%3)),z+dz*.44],r*.25,.06,s.lod==="near"?8:6);
  if(willow&&s.lod!=="far")for(let j=0;j<3;j++){
   const shift=.22*(j-1),y=h*(.65+.043*((k+j)%3));
   s.rod(key+".droopingLeafyTwig","photoEstimatedHangingWillow","canopyCool",[x+dx*.79+shift,y,z+dz*.76],[x+dx+shift,y-1.10-j*.3,z+dz],.26,.06,6);
  }
 }
}
export function drawGardenEntryApron(s:Survey,activeGameCell?:string,overview=false){
 if(overview||activeGameCell&&activeGameCell!==layout.cell)return {apronTriangles:0};
 const q=(p:number[]):XYZ=>[p[0]!/1000,.018,p[1]!/1000];
 let n=0;
 for(const [a,b,c] of layout.triangles){
  s.tri("gardenEntry.apron."+layout.cell,"publicSidePhotographicAsphalt","roadWearDry",q(a!),q(b!),q(c!),[0,1,0]);n++;
 }
 for(const t of edgeTrees)drawEntryTree(s,t);
 return {apronTriangles:n};
}
