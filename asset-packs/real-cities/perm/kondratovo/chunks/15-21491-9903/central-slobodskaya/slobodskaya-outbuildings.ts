import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";
import layout from "./slobodskaya-outbuilding-roof.json";
const woodId="3904267820",darkId="3905221780";
const shade="shopWalnut",band="bark";
const darkRing=[[630.11,-469.67],[638.05,-465.86],[640.59,-471.26],[632.65,-475.07]] as const;
export const slobodskayaOutbuildingEvidence={
 [woodId]:{photoFront:"1408476219_649040175_23_1759225082",oblique:"1408474859_649037223_23_1759225077",basis:"timber outbuilding behind the separately owned garage; the lower west face is only partly visible"},
 [darkId]:{photoFront:"1408477496_649043083_23_1759225086",oblique:"1408478611_649045957_23_1759225091",basis:"dark broken-pitch gable and single pale attic window; southeast view largely obscured by a separate residence"},
} as const;
const P=(q:XZ,y:number):XYZ=>[q[0],y,q[1]];
const blend=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
function frame(a:XZ,b:XZ){
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),d:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],out:XZ=[-d[1],d[0]],n:XYZ=[out[0],0,out[1]];
 return {l,n,d,out,pt:(u:number,y:number,v=0):XYZ=>[a[0]+u*d[0]+v*out[0],y,a[1]+u*d[1]+v*out[1]]};
}
function plates(s:Survey,key:string,a:XZ,b:XZ){
 const t=frame(a,b);
 return {...t,rect:(kind:string,ink:Ink,l:number,r:number,y0:number,y1:number,z=0)=>
  s.quad(key+"."+kind,kind,ink,t.pt(l,y0,z),t.pt(r,y0,z),t.pt(r,y1,z),t.pt(l,y1,z),t.n)};
}
const V=(a:number[])=>a as unknown as XYZ;
class OutbuildingPublicFace extends Survey {
 constructor(readonly out:Survey,readonly key:string,readonly edges:readonly number[]){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cn?:readonly [XYZ,XYZ,XYZ]){
  if(id===this.key+".cap"||this.edges.some(e=>id.startsWith(this.key+".r0.w"+e+".")))return;
  this.out.tri(id,k,ink,a,b,c,away,cn);
 }
}
function timberLow(s:Survey){
 const tag="slobodskayaObservedOutbuilding."+woodId;
 for(const [a,b,c] of layout.faces)s.tri(tag+".roof","observedLowTimberRoof","agedBrownRibbedMetal",V(a!),V(b!),V(c!),[0,1,0]);
 for(const [a,b,c,d,n] of layout.closures)s.quad(tag+".closedGable","observedWoodenGable",band,V(a!),V(b!),V(c!),V(d!),V(n!));
 for(const k of [6,8]){
  const a=layout.ring[k] as unknown as XZ,b=layout.ring[(k+1)%layout.ring.length] as unknown as XZ;
  const {l,rect}=plates(s,tag+".westFace."+k,a,b);
  rect("darkPlinth","darkBrick",0,l,0,.26);
  rect("observedHorizontalTimber",band,0,l,.26,3);
  rect("darkEave",shade,0,l,2.78,3,.034);
  if(k===6){
   rect("observedDarkBayFrame",shade,l*.13,l*.85,1.08,2.53,.022);
   rect("observedDarkBay","smokeGlass",l*.15,l*.83,1.17,2.46,.048);
   if(s.lod!=="far")rect("observedBayTransom",band,l*.15,l*.83,1.91,2.00,.067);
  }
  if(s.lod==="near")for(let j=0;j<10;j++){
   const h=.38+j*.235;
   // The underside of the open bay is hidden by garden plants in the source;
   // do not ornament it with a guessed door or trim at metre-scale offsets.
   if(k===6&&h>1.08&&h<2.53)continue;
   rect("horizontalCourse."+j,shade,.03,l-.03,h,h+.018,.016);
  }
 }
}
function weatheredMansard(s:Survey){
 const [a,b,c,d]=darkRing,key="slobodskayaObservedOutbuilding."+darkId;
 const stations=[[0,3],[.22,4.41],[.5,5.45],[.78,4.41],[1,3]] as const;
 const F=stations.map(([t,h])=>P(blend(b,c,t),h)),B=stations.map(([t,h])=>P(blend(a,d,t),h));
 for(let k=0;k<4;k++){
  s.quad(key+".mansard."+k,"observedBrokenPitchRoof","brownSlateRoof",F[k]!,F[k+1]!,B[k+1]!,B[k]!,[0,1,0]);
  const U:XYZ=[F[k]![0],3,F[k]![2]],V:XYZ=[F[k+1]![0],3,F[k+1]![2]];
  const X:XYZ=[B[k]![0],3,B[k]![2]],Y:XYZ=[B[k+1]![0],3,B[k+1]![2]];
  s.quad(key+".observedDarkGable."+k,"observedTimberAtticEnd",shade,U,V,F[k+1]!,F[k]!,frame(b,c).n);
  s.quad(key+".backClosure."+k,"schematicAtticClosure",shade,X,Y,B[k+1]!,B[k]!,frame(d,a).n);
 }
 const {l,rect}=plates(s,key+".eastFace",b,c);
 rect("darkSill","darkBrick",0,l,0,.18);
 rect("observedWeatheredCladding",shade,0,l,.18,3);
 const w=l*.5;
 rect("atticWindowFrame","frame",w-.39,w+.39,3.98,4.63,.036);
 rect("atticWindowGlassLeft","curtain",w-.327,w-.043,4.037,4.571,.056);
 rect("atticWindowGlassRight","sill",w+.043,w+.327,4.037,4.571,.056);
 rect("observedSmallTimberDoor",band,l*.73,l*.91,.15,2.17,.029);
 if(s.lod!=="far")for(let j=0;j<13;j++){
  const h=.29+j*.19;
  rect("observedDarkSidingCourse."+j,"darkBrick",l*.04,l*.70,h,h+.017,.013);
 }
}
export function placeSlobodskayaOutbuilding(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 if(id!==woodId&&id!==darkId)return undefined;
 const wooden=id===woodId,base=owner.placeBase(new OutbuildingPublicFace(s,"rough"+id+".p0.d0",wooden?[6,8]:[1]));
 if(wooden)timberLow(s);else weatheredMansard(s);
 return base;
}
