import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";
import apron from "./north-garage-apron.json";

const lightId="4155243146",entryId="4155243176";
const g={
 [lightId]:{
  ring:[[573.56,-128.95],[565.90,-130.54],[569.43,-146.41],[562.09,-145.78],[557.64,-125.46],[571.97,-122.29]],
  roof:[1,2,3,1,5,0,1,3,4,5,1,4],
 },
 [entryId]:{
  ring:[[573.87,-138.16],[580.54,-138.79],[579.59,-147.68],[572.92,-147.05]],
 },
} as const;
export const northCentralGarageEvidence={
 [lightId]:{sourceFace:2,photo:"1408466281_649012050_23_1759224444",screenedView:"1408464355_649010602_23_1759224698",detail:"visible light masonry, dark opening and shed slope behind foliage"},
 [entryId]:{sourceFace:2,photo:"1408469336_649012376_23_1759224452",screenedView:"1408466281_649012050_23_1759224444",detail:"shallow separate garage roof, closed dark leaves and the near paved edge"},
} as const;
export const northCentralGarageApronSource=apron;
const P=(q:XZ,y:number):XYZ=>[q[0],y,q[1]];
const blend=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
function edge(a:XZ,b:XZ){
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),d:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],dn:XZ=[-d[1],d[0]],n:XYZ=[dn[0],0,dn[1]];
 return {l,n,d,dn,pt:(u:number,y:number,v=0):XYZ=>[a[0]+u*d[0]+v*dn[0],y,a[1]+u*d[1]+v*dn[1]]};
}
function frontage(s:Survey,key:string,a:XZ,b:XZ){
 const f=edge(a,b);
 return {...f,rect:(kind:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,z=0)=>
  s.quad(key+"."+kind,kind,ink,f.pt(x0,y0,z),f.pt(x1,y0,z),f.pt(x1,y1,z),f.pt(x0,y1,z),f.n)};
}
class NorthGaragePass extends Survey {
 constructor(readonly out:Survey,readonly key:string){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cn?:readonly [XYZ,XYZ,XYZ]){
  if(id===this.key+".cap"||id.startsWith(this.key+".r0.w2."))return;
  this.out.tri(id,k,ink,a,b,c,away,cn);
 }
}
function oneGarage(s:Survey){
 const {ring,roof}=g[lightId],key="centralNorthGarage."+lightId;
 const h=(p:XZ)=>3+.79*(p[0]-557.64)/(573.56-557.64);
 for(let i=0;i<roof.length;i+=3){
  const [a,b,c]=roof.slice(i,i+3).map(k=>ring[k]!);
  s.tri(key+".roof","observedDarkShedRoof","weatheredAnthraciteRoof",P(a!,h(a!)),P(b!,h(b!)),P(c!,h(c!)),[0,1,0]);
 }
 for(let i=0;i<ring.length;i++){
  const a=ring[i]!,b=ring[(i+1)%ring.length]!,{n}=edge(a,b);
  s.quad(key+".highEaveClosure","observedLightMasonryEave","warmBrick",P(a,3),P(b,3),P(b,h(b)),P(a,h(a)),n);
  s.quad(key+".roofLip","observedPaleEaveLip","pale",P(a,h(a)-.10),P(b,h(b)-.10),P(b,h(b)),P(a,h(a)),n);
 }
 const {l,rect}=frontage(s,key+".street",ring[2],ring[3]);
 rect("paleWalls","goldBrick",0,l,.19,3);
 rect("pavingPlinth","seamConcrete",0,l,0,.19);
 rect("recessedOpeningReveal","shopWalnut",l*.18,l*.69,.09,2.38,.024);
 rect("closedDarkGarageLeaf","shopCharcoal",l*.197,l*.675,.123,2.30,.041);
}
function adjacentGarage(s:Survey){
 const [a,b,c,d]=g[entryId].ring,key="centralNorthGarage."+entryId,h=3,r=3.79,u=blend(d,a),v=blend(c,b),roof:Ink="brownSlateRoof";
 s.quad(key+".streetSlope","observedLowPitchedRoof",roof,P(d,h),P(c,h),P(v,r),P(u,r),[0,1,0]);
 s.quad(key+".rearSlope","observedLowPitchedRoof",roof,P(a,h),P(u,r),P(v,r),P(b,h),[0,1,0]);
 s.tri(key+".westRoofGable","observedDarkGable","shopCharcoal",P(a,h),P(d,h),P(u,r),edge(d,a).n);
 s.tri(key+".eastRoofGable","observedDarkGable","shopCharcoal",P(b,h),P(c,h),P(v,r),edge(b,c).n);
 const {l,rect,pt,d:du,dn}=frontage(s,key+".street",c,d);
 rect("warmMasonry","warmBrick",0,l,.22,h);
 rect("winterGrayPlinth","seamConcrete",0,l,0,.22);
 rect("visibleWideLeaf","shopWalnut",l*.084,l*.59,.12,2.44,.029);
 rect("visibleNarrowLeaf","agedBrownRibbedMetal",l*.67,l*.94,.12,2.40,.029);
 rect("darkEave","shopCharcoal",0,l,2.81,3.015,.064);
 if(s.lod!=="far")for(const [i,t] of [.058,.63,.959].entries()){
  s.box(key+".yellowMasonrySupport."+i,"observedBrickGaragePier","honey",pt(l*t,1.52,.092),du,dn,.27,2.86,.228);
 }
}
export function placeNorthCentralGarage(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 if(id!==lightId&&id!==entryId)return undefined;
 const r=owner.placeBase(new NorthGaragePass(s,"rough"+id+".p0.d0"));
 if(id===lightId)oneGarage(s);else adjacentGarage(s);
 return r;
}
export function drawNorthGarageApron(s:Survey,activeGameCell?:string,overview=false){
 if(overview)return {apronTriangles:0};
 const q=(p:number[]):XYZ=>[p[0]!/1000,.018,p[1]!/1000];
 let n=0;
 for(const [cell,tris] of Object.entries(apron.cells)){
  if(activeGameCell&&activeGameCell!==cell)continue;
  for(const [a,b,c] of tris){s.tri("northCentralGarage.apron."+cell,"visibleGarageApproach","roadWearDry",q(a!),q(b!),q(c!),[0,1,0]);n++;}
 }
 return {apronTriangles:n};
}
