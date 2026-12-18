import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import {lowerVodoprovodnayaSilverGable as silver} from "./g6985986710";
import {lowerVodoprovodnayaLongLowShell as longRoof} from "./g1580376184";

export const lowerVodoprovodnayaGreenFrontCards=[silver.card,longRoof.card] as const;
export const lowerVodoprovodnayaGreenFrontEvidence={
 footway:{id:"1681789",a:[502.664,399.789] as XZ,b:[583.623,486.801] as XZ,widthM:1.55},
 mouth:{id:"11247164",tile:"15/21491/9902",sourceIndex:141,
  first:[498.538,403.597] as XZ,next:[546.468,362.661] as XZ,renderLengthM:9.6,widthM:3.60},
 // Paired azimuths from separate saved 360s, not mapped tree records.
 tallTrees:{ref:["1408467003_648948629_23_1758789053","1408469300_648946259_23_1758789049"],
  positions:[{at:[585.85,466.85] as XZ,height:19.2,width:1.24,seed:.3},
   {at:[582.59,462.20] as XZ,height:18.3,width:1.11,seed:1.96}]},
} as const;
type Bounds=readonly [number,number,number,number];
const bounds:Record<string,Bounds>={"x5-z4":[497.2,377.4,615,466.2],"x6-z4":[581.1,460.7,587.5,468.4]};
const cell=([x,z]:XZ)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const grounds:Record<string,{p:XZ[],ink:Ink,key:string,y:number}[]>={};
function keep(b:Bounds|undefined,p:XZ):Bounds{
 return b?[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])]:[p[0],p[1],p[0],p[1]];
}
const crop=(poly:readonly XZ[],dim:0|1,bar:number,sgn:-1|1)=>{
 const out:XZ[]=[];
 for(const [i,p] of poly.entries()){
  const q=poly[(i+1)%poly.length]!,dp=(p[dim]-bar)*sgn,dq=(q[dim]-bar)*sgn;
  if(dp>=0)out.push(p);
  if((dp>=0)!==(dq>=0)){
   const t=dp/(dp-dq);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
  }
 }
 return out;
};
function ground(poly:readonly XZ[],ink:Ink,key:string,y:number){
 for(let x=5;x<=6;x++)for(let z=4;z<=5;z++){
  const p=crop(crop(crop(crop(poly,0,x*96,1),0,(x+1)*96,-1),1,z*96,1),1,(z+1)*96,-1);
  if(p.length<3)continue;
  const id="x"+x+"-z"+z;
  (grounds[id]??=[]).push({p,ink,key,y});
  for(const a of p)bounds[id]=keep(bounds[id],a);
 }
}
function basis(a:XZ,b:XZ){
 const dx=b[0]-a[0],dz=b[1]-a[1],m=Math.hypot(dx,dz),u:XZ=[dx/m,dz/m],n:XZ=[u[1],-u[0]];
 return (d:number,v:number):XZ=>[a[0]+u[0]*d+n[0]*v,a[1]+u[1]*d+n[1]*v];
}
const {footway,mouth}=lowerVodoprovodnayaGreenFrontEvidence;
const approach=basis(mouth.first,mouth.next);
ground([approach(0,-mouth.widthM/2),approach(0,mouth.widthM/2),approach(mouth.renderLengthM,mouth.widthM/2),
 approach(mouth.renderLengthM,-mouth.widthM/2)],"roadWingTarmac","approach.11247164",.024);
// Mixed verge polygons are sampled in segments after the photographed mouth.
// Inner clearances preserve the path and the turn-in; no parking is implied.
const along=basis(footway.a,footway.b);
for(const [g,runs] of [
 [[11,1.56,4.7],[15,1.4,9.3],[21,1.16,11.3],[30,1.18,13.2],[40,1.15,10.6],[47,1.68,6.6]],
 [[51,2.17,5.1],[55,1.43,8.6],[64,1.20,13.8],[73,1.19,16.3],[81,1.57,15.2],[89,2.42,8.3]],
 [[93,2.50,6.2],[97,1.28,12.4],[105,1.18,15.2],[112.7,1.39,10.1],[117,2.9,5.1]],
].entries()){
 for(let j=1;j<runs.length;j++){
  const [a,ai,ao]=runs[j-1]!,[b,bi,bo]=runs[j]!;
  const am=ai!+(ao!-ai!)*.78,bm=bi!+(bo!-bi!)*.81;
  ground([along(a!,ai!),along(a!,am),along(b!,bm),along(b!,bi!)],"roadsideTurf","turf"+g+"."+j,.019);
  ground([along(a!,am),along(a!,ao!),along(b!,bo!),along(b!,bm)],"vergeDirtTread","soil"+g+"."+j,.017);
 }
}
export const lowerVodoprovodnayaGreenFrontBounds=Object.freeze(bounds);
function narrowPoplar(s:Survey,p:typeof lowerVodoprovodnayaGreenFrontEvidence.tallTrees.positions[number],i:number){
 const [x,z]=p.at,h=p.height,r=p.width,key="kondratovo.vodoprovodnayaGreen.poplar"+i;
 const bend=(v:number)=>.38*v*v;const at=(y:number,xo=0,zo=0):XYZ=>[x+bend(y/h)+xo,y,z+bend(y/h)*.49+zo];
 s.rod(key+".trunk","poplarTrunk","bark",at(.014),at(h*.53),.18,.084,s.lod==="near"?8:5);
 s.rod(key+".leader","poplarTrunk","bark",at(h*.53),at(h*.998),.086,.014,5);
 const near=s.lod==="near",far=s.lod==="far",count=near?41:far?13:24;
 // In both views the trees are almost bare. Build their silhouette from many
 // steep, overlapping branches, not disconnected elliptical leaf masses.
 for(let j=0;j<count;j++){
  const q=(j+.21)/count,a=p.seed+2.399963*j,amp=.24+.84*Math.pow(Math.sin(Math.PI*q),1.26),
   dx=Math.sin(a)*r*amp,dz=Math.cos(a)*r*amp*.85;
  const y=h*(.137+.770*q),growth=Math.min(h-y-.008,1.08+1.93*Math.sin(q*Math.PI));
  const knee=y+.39*growth,crest=y+.93*growth,root=.049-.029*q;
  s.rod(key+".branch"+j,"poplarBranch","bark",at(y),at(knee,dx*.54,dz*.54),root,root*.57,near?5:3);
  s.rod(key+".branch"+j,"poplarBranch","bark",at(knee,dx*.54,dz*.54),at(crest,dx,dz),root*.57,.008,near?5:3);
  if(!far){
   s.rod(key+".twig"+j,"poplarBranch","bark",at(knee,dx*.54,dz*.54),
    at(y+growth*.82,dx*.96+Math.cos(a)*.25,dz*.96-Math.sin(a)*.25),root*.4,.008,4);
   if(near&&j%2===0)s.rod(key+".twigBoth"+j,"poplarBranch","bark",at(y+growth*.67,dx*.76,dz*.76),
    at(y+growth*.997,dx*1.03-Math.cos(a)*.25,dz*1.03+Math.sin(a)*.25),root*.36,.007,4);
  }
  if(j%4===1&&q>.27&&q<.92){
   // Small dull leaf remnants, attached to real twig tips and much smaller
   // than the columnar envelope, allow the grey sky through.
   const size=.12+.08*Math.sin(q*Math.PI);
   deciduousCrown(s,key+".crown"+j,at(crest-.16,dx*.97,dz*.97),[size,.21+size,size*.50],a,"canopyFadedOchre",true);
  }
 }
}

/** One map cell owns the two buildings; outdoor surfaces are not repeated. */
export function drawLowerVodoprovodnayaGreenFront(s:Survey,id?:string,showBuildings=true,detail=true):number{
 for(const [key,rows] of Object.entries(grounds)){
  if(id!==undefined&&key!==id)continue;
  for(const {p,ink,key:name,y} of rows){
   const at=([x,z]:XZ):XYZ=>[x,y,z];
   for(let j=1;j+1<p.length;j++)s.tri("kondratovo.vodoprovodnayaGreen."+key+"."+name,"streetForeground",ink,at(p[0]!),at(p[j]!),at(p[j+1]!),[0,1,0]);
  }
 }
 // Whole-city overview uses the verge surface only; detailed cells keep both trees at all LODs.
 if(detail)for(const [i,p] of lowerVodoprovodnayaGreenFrontEvidence.tallTrees.positions.entries())
  if(id===undefined||id===cell(p.at))narrowPoplar(s,p,i);
 if(!showBuildings||(id!==undefined&&id!=="x5-z4"))return 0;
 silver.place(s,detail?"panorama":"archive");longRoof.place(s,detail?"panorama":"archive");
 return 2;
}
