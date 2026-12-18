import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";
import layout from "./slobodskaya-timber-evidence.json";

export const slobodskayaTimberOwner="3319948705";
export const slobodskayaTimberSource=layout;
export const slobodskayaTimberEvidence={
 photos:["1408467606_649020269_23_1759225049","1408468685_649023042_23_1759225054"],
 basis:"A steep, timber-fronted annex and vine-covered fence photographed from both public approach directions. No inferred entrance or interior.",
} as const;
const V=(a:number[])=>a as unknown as XYZ;
const X=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
const edge=(a:XZ,b:XZ)=>{
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),d:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],out:XZ=[-d[1],d[0]],n:XYZ=[out[0],0,out[1]];
 return {l,d,out,n,pt:(u:number,y:number,v=0):XYZ=>[a[0]+u*d[0]+v*out[0],y,a[1]+u*d[1]+v*out[1]]};
};
class TimberFacadePass extends Survey {
 constructor(readonly out:Survey){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cn?:readonly [XYZ,XYZ,XYZ]){
  if(id==="rough3319948705.p0.d0.cap")return;
  if(id.startsWith("rough3319948705.p0.d0.r0.w5.")||id.startsWith("rough3319948705.p0.d0.r0.w6."))return;
  this.out.tri(id,k,ink,a,b,c,away,cn);
 }
}
export function placeSlobodskayaTimberAnnex(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 if(id!==slobodskayaTimberOwner)return undefined;
 const base=owner.placeBase(new TimberFacadePass(s)),t=layout.annex,tag="slobodskayaTimberAnnex."+id;
 for(const [a,b,c] of t.faces)s.tri(tag+".pitch","observedTallTimberAnnexRoof","agedBrownRibbedMetal",V(a!),V(b!),V(c!),[0,1,0]);
 for(const [a,b,c,d,n] of t.closures)s.quad(tag+".closedGable","observedTimberAnnexGable","bark",V(a!),V(b!),V(c!),V(d!),V(n!));
 for(const k of [5,6]){
  const [a,b]=[t.ring[k],t.ring[(k+1)%t.ring.length]] as [unknown,unknown] as [XZ,XZ];
  const {l,n,d,out,pt}=edge(a,b);
  const plate=(key:string,ink:Ink,y0:number,y1:number,o=0)=>
   s.quad(tag+"."+key,key,ink,pt(0,y0,o),pt(l,y0,o),pt(l,y1,o),pt(0,y1,o),n);
  plate("observedStonePlinth","darkBrick",0,.43);
  plate("observedTimberCladding","bark",.43,4);
  plate("observedDarkEaves","shopWalnut",3.80,4,.036);
  if(s.lod!=="far")for(let j=0;j<(s.lod==="near"?15:9);j++){
   const h=.48+j*(s.lod==="near"?.216:.362);
   s.box(tag+".timberCourse."+k+"."+j,"observedHorizontalTimberCourse",j%5===1?"shopWalnut":"bark",pt(l*.5,h,.028),d,out,l,.055,.062);
  }
 }
 return base;
}
export function drawSlobodskayaTimberFence(s:Survey,activeGameCell?:string,overview=false){
 const f=layout.fence;if(overview||activeGameCell&&activeGameCell!==f.cell)return {fences:0};
 const [A,B,C,D]=f.ring as unknown as readonly [XZ,XZ,XZ,XZ],h=1.92,y0=.010,tag="slobodskayaTimberYard.fence_a.648";
 s.quad(tag+".cap","observedFenceCoping","agedBrownRibbedMetal",X(A,h),X(B,h),X(C,h),X(D,h),[0,1,0]);
 for(const [a,b] of [[A,B],[B,C],[C,D],[D,A]] as const){
  const {l,n,pt}=edge(a,b);
  const panel=(name:string,ink:Ink,lo:number,hi:number)=>s.quad(tag+"."+name,name,ink,pt(0,lo),pt(l,lo),pt(l,hi),pt(0,hi),n);
  panel("base","deepBrick",y0,.20);panel("honeyBrick","goldBrick",.20,h-.065);panel("coping","agedBrownRibbedMetal",h-.065,h);
 }
 const a=blend(A,B),b=blend(C,D),{l,d,out,pt}=edge(a,b);
 for(let i=0;i<8;i++){
  const u=(i+.52)*l/8;
  s.box(tag+".pier."+i,"observedHoneyBrickPier","honey",pt(u,(h+.12)*.5),d,out,.35,h+.12,.41);
  if(s.lod!=="far")s.box(tag+".pierCap."+i,"observedMasonryPierCap","agedBrownRibbedMetal",pt(u,h+.141),d,out,.45,.069,.48);
 }
 if(s.lod!=="far")for(let j=0;j<(s.lod==="near"?37:16);j++){
  const n=s.lod==="near"?37:16,u=(j+.37+.18*Math.sin(j*3.1))*l/n;
  if(Math.sin(j*1.82)<-.68)continue;
  const rustling=.24+.57*Math.sin(j*2.99)**4;
  // Irregular clusters of small leaves and stems rather than a row of large
  // prisms. The photo only locates vegetation on this existing fence section.
  for(let k=0;k<(s.lod==="near"?6:3);k++){
   const shift=.22*Math.sin(k*2.4+j),q=rustling*(k+.3)/(s.lod==="near"?6:3),v=.18+.065*Math.sin(j+k*3);
   const m=(.106+.075*Math.cos(k*1.91+j)**2)*(1-.41*q);
   s.rod(tag+".vine."+j+"."+k,"photographicAutumnVineLeafCluster",k%3?"canopyFadedOchre":"canopyOlive",
    pt(u+shift,h+.063-q,v),pt(u+shift*.9,h-.022-q,v+.045),m,m*.56,5);
  }
 }
 return {fences:1};
}
