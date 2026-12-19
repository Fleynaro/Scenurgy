import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import source from "./link.generated.json";

type Kind="dark"|"galvanized"|"timber"|"gate"|"low";
type Span=readonly [kind:Kind,a:XZ,b:XZ];
type Bounds=readonly [number,number,number,number];
const evidenceStation= [1759222612,1759222615,1759222618] as const;
const a:XZ=[-287.50,1136.36],b:XZ=[-291.63,1142.67],c:XZ=[-297.90,1150.12],d:XZ=[-301.41,1153.72],
 e:XZ=[-305.05,1157.90],f:XZ=[-307.17,1160.49],g:XZ=[-309.58,1163.40],h:XZ=[-310.99,1165.14],i:XZ=[-314.64,1169.49];
/** Street-facing pieces reconstructed from nearby panorama rays, not a row
 * of uniform prefabricated fences. Leave the farther uncertain run separated
 * from the previously modeled garage; panos do not confirm a common boundary. */
const intervals:readonly Span[]=[
 ["dark",a,b],["dark",b,c],["low",c,d],["galvanized",d,e],["dark",e,f],["gate",f,g],["timber",g,h],["timber",h,i],
];
const edges=Object.values(source.cells).flat().flatMap(t=>t.map((a,i)=>[a,t[(i+1)%3]!] as const));
const key="kondratovo.kamskaya.mixed-frontage.";
const axis:XZ=[-.769,-.639]; // cross-verge toward the native road, not north
const owner=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const at=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const oldLength=Math.hypot(2.57,1.60),oldNorthEndNormal:XZ=[-2.57/oldLength,-1.60/oldLength];
const crossVerge=(P:XZ):XZ=>{
 const t=Math.min(1,Math.hypot(P[0]-a[0],P[1]-a[1])/2.0),[x,z]=at(oldNorthEndNormal,axis,t),l=Math.hypot(x,z);
 return [x/l,z/l];
};
const calcWidth=(P:XZ)=>{
 const [x,z]=P,n=crossVerge(P);
 let best=Infinity;
 for(const [a,b] of edges){
  const ex=b[0]!-a[0]!,ez=b[1]!-a[1]!,det=n[0]*ez-n[1]*ex;if(Math.abs(det)<1e-10)continue;
  const dx=a[0]!-x,dz=a[1]!-z,t=(dx*ez-dz*ex)/det,f=(dx*n[1]-dz*n[0])/det;
  if(t>0&&f>=0&&f<=1)best=Math.min(best,t);
 }
 return Number.isFinite(best)?Math.max(0,Math.min(best-.09,7)):0;
};
const appearance:Readonly<Record<Kind,readonly [heightM:number,ink:Ink,detailStepM:number]>>={
 dark:[1.66,"agedBrownRibbedMetal",.21],galvanized:[1.58,"kamskayaWeatheredFenceZinc",.24],
 timber:[1.72,"kamskayaSilverTimber",.16],gate:[1.74,"kamskayaSilverTimber",.145],low:[1.49,"kamskayaFenceShade",.24],
};
const foliage=[
 [-289.14,1139.33,1.26,1.55,0],[-290.05,1142.31,1.67,1.93,0],[-290.51,1143.12,1.38,1.28,1],
 [-291.77,1144.01,1.50,2.77,1],[-294.54,1146.43,1.21,1.85,0],[-296.28,1148.74,.94,1.15,0],
 [-300.23,1154.98,1.60,1.83,1],[-300.83,1156.23,.86,1.16,0],[-303.72,1159.40,1.06,2.10,1],
 [-304.44,1159.98,1.52,1.58,0],[-309.70,1165.87,1.02,1.16,1],[-310.83,1167.77,.84,1.77,0],
] as const;
const points:Record<string,Bounds>={};
const extend=(cell:string,a:XZ,b:XZ,m:number)=>{
 const old=points[cell],x=Math.min(a[0],b[0])-m,z=Math.min(a[1],b[1])-m,X=Math.max(a[0],b[0])+m,Z=Math.max(a[1],b[1])+m;
 points[cell]=old?[Math.min(old[0],x),Math.min(old[1],z),Math.max(old[2],X),Math.max(old[3],Z)]:[x,z,X,Z];
};
for(const [,a,b] of intervals){const [x,z]=at(a,b,.5);extend(owner(x,z),a,b,7);}
for(const [x,z,w] of foliage)extend(owner(x,z),[x,z],[x,z],w*1.6);
export const mixedFrontageBounds:Readonly<Record<string,Bounds>>=Object.freeze(points);
export const mixedFrontageEvidence={stations:evidenceStation,spans:intervals};
export function drawMixedFenceFrontage(s:Survey,cell?:string):void{
 const near=s.lod==="near",far=s.lod==="far";
 for(const [i,[kind,a,b]] of intervals.entries()){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),u:XZ=[dx/len,dz/len],n:XZ=[-u[1],u[0]]; // caps and ribs face the public carriageway
  const mid=at(a,b,.5),who=owner(...mid);if(cell!==undefined&&cell!==who)continue;
  const k=key+"span"+i+".",[h,ink,step]=appearance[kind];
  const pt=(t:number,y:number,d=0):XYZ=>[a[0]+t*u[0]+d*n[0],y,a[1]+t*u[1]+d*n[1]];
  const span=kind==="gate"?2:Math.ceil(len/2.5);
  for(let j=0;j<span;j++){
   const l=len/span,t=(j+.5)*l,height=h+((i%3)-1)*.025;
   s.box(k+"leaf"+j,kind==="gate"?"observedKamskayaWoodGate":kind==="galvanized"?"observedGalvanizedFence":"observedNeighborFence",
    ink,pt(t,height/2+.033),u,n,l-.030,height,.055);
   s.box(k+"post"+j,"observedFencePost",kind==="timber"||kind==="gate"?"observedLarch":"agedBrownRibbedMetal",
    pt(j*l,height/2+.050),u,n,.072,height+.04,.091);
   if(near){
    for(let k0=step*.55;k0<l-.075;k0+=step){
     const t=j*l+k0;
     s.box(k+"detail"+j+"."+Math.round(k0*100),"observedFenceBoardSeam",ink,pt(t,height/2+.043,.035),u,n,kind==="timber"||kind==="gate"?.038:.021,height-.051,.021);
    }
    if(kind==="gate")s.box(k+"latch"+j,"observedGateLatch","black",pt(j===0?l-.12:l+.12,1.03,.055),u,n,.075,.047,.061);
   }
  }
  const nstr=Math.ceil(len/.48),greenWidth=kind==="gate"?0:kind==="low"?1.24:kind==="galvanized"?1.28:.97;
  for(let j=0;j<nstr;j++){
   const A=at(a,b,j/nstr),B=at(a,b,(j+1)/nstr),W=calcWidth(A),V=calcWidth(B);
   if(Math.min(W,V)<.02)continue;
   const green=(P:XZ,w:number)=>Math.max(0,Math.min(w-.008,greenWidth?greenWidth+.18*Math.sin(P[0]*1.3)+.13*Math.cos(P[1]*.7):0));
   const [E,F]=[green(A,W),green(B,V)];
   const p=(a:XZ,t:number):XYZ=>{const n=crossVerge(a);return [a[0]+t*n[0],.024,a[1]+t*n[1]];};
   if(E+F>.015)s.quad(k+"grass"+j,"observedMixedGrassMargin","roadsideTurf",p(A,0),p(B,0),p(B,F),p(A,E),[0,1,0]);
   s.quad(k+"ground"+j,kind==="gate"?"observedWoodGateApproach":"observedKamskayaUncurbedVerge",
    kind==="gate"?"weatheredGaragePaving":"vergeDirtTread",p(A,E),p(B,F),p(B,V),p(A,W),[0,1,0]);
  }
 }
 // The near pole and its visible brace are part of the gate-side framing.
 // Do not guess its upstream cables, conductors or other unobserved poles.
 if(cell===undefined||cell===owner(-308.42,1158.95)){
  s.rod(key+"pole-foot","observedKamskayaPoleFoot","stone",[-308.42,.02,1158.95],[-308.42,1.79,1158.95],.14,.13,far?4:8);
  s.rod(key+"pole","observedKamskayaWoodPole","kamskayaSilverTimber",[-308.42,1.77,1158.95],[-308.47,6.91,1158.86],.114,.089,far?4:8);
  s.rod(key+"brace","observedKamskayaPoleBrace","kamskayaSilverTimber",[-307.91,.05,1160.00],[-308.39,5.04,1159.01],.093,.071,far?4:7);
 }
 for(const [j,[x,z,w,h,ch]] of foliage.entries()){
  if(cell!==undefined&&cell!==owner(x,z))continue;
  const k=key+"leaf-clump"+j,c=ch===0?"canopyOlive":"canopyFadedOchre";
  if(!far&&h>1.8)s.rod(k+".stem","observedKamskayaShrubStem","bark",[x,.06,z],[x+.084,h*.75,z+.024],.044,.021,5);
  deciduousCrown(s,k,[x,h*.62,z],[w,h*.54,w*.74],j*2.39,c,far);
  if(!far)for(let k0=0;k0<3;k0++){
   const a=j*2.39+k0*2.1;
   deciduousCrown(s,k+".lobe"+k0,[x+Math.sin(a)*w*.45,h*.34,z+Math.cos(a)*w*.46],[w*.73,h*.34,w*.59],a,k0?c:"canopyCool",true);
  }
 }
}
