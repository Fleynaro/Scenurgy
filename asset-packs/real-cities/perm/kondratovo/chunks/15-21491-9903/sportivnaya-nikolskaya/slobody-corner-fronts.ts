import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";

type Kind="steep-gable"|"hip-with-chimneys"|"pavilion"|"open-carport";
type Entry={ring:readonly [XZ,XZ,XZ,XZ];streetEdge:number;kind:Kind;sourceHeight:number;eave:number;rise:number;wall:Ink;roof:Ink;photos:readonly [string,string]};
// Ordered original public-map rings. The local visual treatment separates actually seen
// roof form and open sides from archive height, which remains unchanged in strict/overview mode.
export const slobodyNikolskayaCornerOwners:Readonly<Record<string,Entry>>={
 "1580411544":{ring:[[736.53,-662.11],[743.20,-677.07],[732.73,-681.84],[726.06,-666.60]],streetEdge:0,kind:"steep-gable",sourceHeight:8,eave:8,rise:3.1,wall:"warmBrick",roof:"brownSlateRoof",photos:["1408485979_649063067_23_1759225118","1408487154_649065840_23_1759225123"]},
 "1580411584":{ring:[[796.89,-652.90],[801.33,-663.69],[785.78,-670.08],[781.33,-659.25]],streetEdge:2,kind:"hip-with-chimneys",sourceHeight:8,eave:8,rise:1.9,wall:"honey",roof:"brownSlateRoof",photos:["1408485979_649063067_23_1759225118","1408487154_649065840_23_1759225123"]},
 "6457135072":{ring:[[770.22,-664.65],[767.05,-656.71],[772.76,-654.49],[775.94,-662.42]],streetEdge:0,kind:"pavilion",sourceHeight:6,eave:2.22,rise:1.08,wall:"pale",roof:"brownSlateRoof",photos:["1408485979_649063067_23_1759225118","1408487154_649065840_23_1759225123"]},
 "6799063294":{ring:[[739.70,-654.18],[747.64,-650.68],[750.18,-657.35],[742.56,-660.84]],streetEdge:1,kind:"open-carport",sourceHeight:6,eave:2.67,rise:.19,wall:"warmBrick",roof:"agedBrownRibbedMetal",photos:["1408484690_649060216_23_1759225114","1408485979_649063067_23_1759225118"]},
};
const xyz=([x,z]:XZ,y:number):XYZ=>[x,y,z];
const mix=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
class CornerOnlyPass extends Survey {
 constructor(readonly out:Survey,readonly key:string,readonly edge:number,readonly replaceAll:boolean){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cn?:readonly [XYZ,XYZ,XYZ]){
  if(this.replaceAll||id===this.key+".cap"||id.startsWith(this.key+`.r0.w${this.edge}.base.`))return;
  this.out.tri(id,k,ink,a,b,c,away,cn);
 }
}
function roof(s:Survey,id:string,p:Entry,c:readonly [XZ,XZ,XZ,XZ]){
 const [a,b,d,e]=c,front=mix(a,b),back=mix(e,d),y=p.eave,r=p.eave+p.rise;
 if(p.kind==="open-carport"){
  const A=xyz(a,y),B=xyz(b,y),C=xyz(d,r),D=xyz(e,r);
  s.quad(id+".carportSkin","observedMetalCanopy",p.roof,A,B,C,D,[0,1,0]);
  const q=(v:XYZ):XYZ=>[v[0],v[1]-.12,v[2]];
  s.quad(id+".carportSoffit","observedMetalCanopy",p.roof,q(A),q(B),q(C),q(D),[0,-1,0]);
  for(const [a0,b0] of [[A,B],[B,C],[C,D],[D,A]] as const){
   const n:XYZ=[-(b0[2]-a0[2]),0,b0[0]-a0[0]];
   s.quad(id+".carportFascia","observedMetalCanopy",p.roof,a0,b0,q(b0),q(a0),n);
  }
  return;
 }
 const hip=p.kind!=="steep-gable",u=xyz(mix(front,back,hip?.36:0),r),v=xyz(mix(front,back,hip?.64:1),r);
 s.quad(id+".roofLeft","observedPitchedRoof",p.roof,xyz(a,y),xyz(e,y),v,u,[0,1,0]);
 s.quad(id+".roofRight","observedPitchedRoof",p.roof,xyz(b,y),u,v,xyz(d,y),[0,1,0]);
 const edgeNormal=([x,z]:XZ,[X,Z]:XZ):XYZ=>[-(Z-z),0,X-x];
 s.tri(id+".roofFront",hip?"observedHippedRoof":"observedPublicGable",hip?p.roof:p.wall,xyz(a,y),xyz(b,y),u,hip?[0,1,0]:edgeNormal(a,b));
 s.tri(id+".roofBack",hip?"observedHippedRoof":"approximateBackGable",hip?p.roof:p.wall,xyz(d,y),xyz(e,y),v,hip?[0,1,0]:edgeNormal(d,e));
 if(p.kind!=="pavilion")for(const [i,t] of (p.kind==="steep-gable"?[.41]:[.34,.71]).entries()){
  const on=mix(front,back,t),h=i===0?1.20:.95;
  s.box(id+".chimney","observedBrickChimney","russet",xyz(on,r+h*.29),[1,0],[0,1],.57,h,.53);
  if(s.lod!=="far")s.box(id+".chimneyCap","observedChimneyCap","black",xyz(on,r+h*.81),[1,0],[0,1],.65,.083,.62);
 }
}
function streetWall(s:Survey,id:string,p:Entry,a:XZ,b:XZ){
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),du:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],dn:XZ=[-du[1],du[0]],n:XYZ=[dn[0],0,dn[1]];
 const pt=(u:number,y:number,d=0):XYZ=>[a[0]+u*du[0]+d*dn[0],y,a[1]+u*du[1]+d*dn[1]];
 const panel=(name:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,d=0)=>s.quad(id+"."+name,name,ink,pt(u0,y0,d),pt(u1,y0,d),pt(u1,y1,d),pt(u0,y1,d),n);
 panel("publicBaseCourse","deepBrick",0,l,0,.49);panel("publicMasonry",p.wall,0,l,.49,p.eave);
 const light=(u:number,w:number,y0:number,y1:number,div:number)=>{
  const left=u-w/2,right=u+w/2,sz=w/div;panel("observedWindowFrame","sill",left,right,y0,y1,.016);
  for(let i=0;i<div;i++)panel("observedGlass",i%2?"smokeGlass":"glass2",left+i*sz+.039,left+(i+1)*sz-.039,y0+.034,y1-.033,.033);
 };
 if(p.kind==="steep-gable"){
  light(l*.16,1.63,3.98,5.25,2);light(l*.84,1.57,3.48,4.89,3);
  const u=l*.502,y=p.eave+.43,x=.67;
  s.tri(id+".gableLight","observedAtticWindow","glass2",pt(u-x,y,.029),pt(u+x,y,.029),pt(u,y+.83,.029),n);
  light(l*.49,1.96,6.45,7.86,3);
  panel("observedGarageDoor","sill",l*.087,l*.31,.26,2.38,.022);
  const door=l*.59;panel("observedCoveredEntrance","door",door-.72,door+.72,.72,2.97,.024);
  light(door+.99,1.68,.78,2.79,3);
  if(s.lod!=="far"){
   s.box(id+".observedLanding","photographedEntryLanding","warmBand",pt(door,.60,.74),du,dn,3.22,.25,1.52);
   for(let j=0;j<4;j++)s.box(id+".observedStep","photographedEntryStair","warmBand",pt(door,(4-j)*.081,1.02+j*.27),du,dn,1.54,(4-j)*.162,.32);
   s.quad(id+".porchRoof","observedEntryCanopy",p.roof,pt(door-1.89,3.43,.017),pt(door+1.89,3.43,.017),pt(door+1.89,3.11,1.53),pt(door-1.89,3.11,1.53),[0,1,0]);
   for(const side of [-1,1])s.rod(id+".porchSupport","observedEntryCanopyPost","agedBrownRibbedMetal",pt(door+side*1.6,.72,1.44),pt(door+side*1.6,3.13,1.44),.042,.042,6);
  }
 }else{
  light(l*.26,1.51,1.12,2.49,2);light(l*.71,1.40,1.26,2.55,2);
  light(l*.28,1.46,4.15,5.59,2);light(l*.67,1.43,4.20,5.68,2);
  panel("observedWarmMasonryCourse","warmBand",0,l,3.64,3.76,.013);
 }
}
function lowStructure(s:Survey,id:string,p:Entry,c:readonly [XZ,XZ,XZ,XZ]){
 // A pavilion waits on the existing outline; the west canopy is open, so do not paint brick walls where photos show daylight.
 const [a,b,d,e]=c,isOpen=p.kind==="open-carport",du:XZ=[(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]),(b[1]-a[1])/Math.hypot(b[0]-a[0],b[1]-a[1])],dn:XZ=[-du[1],du[0]];
 if(!isOpen){
  for(let i=0;i<4;i++){
   const A=c[i]!,B=c[(i+1)%4]!,m=xyz(mix(A,B),p.eave*.5),distance=Math.hypot(B[0]-A[0],B[1]-A[1]),v:XZ=[(B[0]-A[0])/distance,(B[1]-A[1])/distance];
   if(i===0){
    // In both oblique street photos, the pale screen ends before the north corner;
    // the same roof continues over an open covered bay toward the vegetation.
    const width=distance*.64;
    s.box(id+".lightweightWall","observedPavilionInfill","blankDrum",xyz(mix(A,B,.32),p.eave*.5),v,[-v[1],v[0]],width,p.eave,.16);
    s.box(id+".openPavilionPost","observedPavilionPost","shopWalnut",xyz(mix(A,B,.655),p.eave/2),v,[-v[1],v[0]],.12,p.eave,.14);
   }else s.box(id+".lightweightWall","observedPavilionInfill",p.wall,m,v,[-v[1],v[0]],distance,p.eave,.16);
  }
 }
 for(const row of [0,1])for(const t of [0,.5,1]){
  if(!isOpen&&t===.5)continue;
  const x=mix(row?e:a,row?d:b,t),width=isOpen?.37:.16,tall=p.eave+(isOpen&&row?p.rise:0)-.052;
  s.box(id+".column","observedMasonryCanopyColumn",isOpen?"goldBrick":"shopWalnut",xyz(x,tall/2),du,dn,width,tall,width);
 }
}
export function placeSlobodyNikolskayaCorner(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 const p=slobodyNikolskayaCornerOwners[id];if(!p)return owner.placeBase(s);
 const c=p.ring.map((_,i)=>p.ring[(i+p.streetEdge)%4]!) as [XZ,XZ,XZ,XZ];
 const low=p.kind==="pavilion"||p.kind==="open-carport",tag=`nikolskayaObserved${id}`;
 const core=owner.placeBase(new CornerOnlyPass(s,`rough${id}.p0.d0`,p.streetEdge,low));
 roof(s,tag,p,c);
 if(low)lowStructure(s,tag,p,c);else streetWall(s,tag,p,c[0],c[1]);
 return {...core,photographicKind:p.kind,approximateEaveM:p.eave,approximateRoofRiseM:p.rise};
}
