import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
export const slobodskayaEastSource=source;
export const slobodskayaEastOwners=Object.freeze([...new Set(source.parts.map(p=>p.id))]);
type Bounds=[number,number,number,number];
type Face={id:string;kind:string;ink:Ink;v:XYZ[];n:XYZ;detail?:boolean;neutral?:boolean;near?:boolean};
const up:XYZ=[0,1,0];
const faces:Face[]=[];
const xyz=(p:readonly number[]):XYZ=>[p[0]!,p[1]!,p[2]!];
const point=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const at=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XYZ,b:XYZ,k:number):XYZ=>[a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1]),a[2]+k*(b[2]-a[2])];
const areaSign=(r:XZ[])=>Math.sign(r.reduce((sum,a,i)=>{const b=r[(i+1)%r.length]!;return sum+a[0]*b[1]-b[0]*a[1];},0));
type Bay=readonly [number,number,number,number];

/** Two source groups, independently authored front elevations. Only the street-oriented
 * surfaces have glazing/doors. The inaccessible sides retain the continuous walls. */
const photographed={
 931:{body:"goldBrick",roof:"brownSlateRoof",bays:[[.26,.34,2.38,4.0],[.47,.53,2.28,3.54],[.74,.90,1.13,2.61]],opening:[.12,.235,.38,2.42]},
 1045:{body:"warmBrick",roof:"brownSlateRoof",bays:[[.08,.23,2.79,4.09],[.30,.42,2.84,4.14],[.58,.72,2.84,4.13],[.79,.92,2.85,4.04],[.79,.92,1.04,2.22]],opening:[.49,.575,.20,2.40]},
} as const satisfies Record<number,{body:Ink;roof:Ink;bays:readonly Bay[];opening:Bay}>;
const frontage:Readonly<Record<number,(typeof photographed)[keyof typeof photographed]>>=photographed;
for(const p of source.parts){
 const prefix="kondratovo.slobEast.g"+p.id+".p"+p.partId+".";
 const aux=p.index===930,neutral=p.index===1043,facade=frontage[p.index];
 const body=facade?.body??(aux?"goldBrick":"pale");
 const ring=p.ring.map(point),hand=areaSign(ring);
 const add=(id:string,kind:string,ink:Ink,v:XYZ[],n:XYZ=up,detail=false,near=false)=>{
  // Deduplicate repeated ridge intersections on nominally straight edges.
  if(v.length<3||v.every(q=>Math.abs(q[1]-v[0]![1])<1e-8)&&kind==="observedRoofEnd")return;
  faces.push({id:prefix+id,kind,ink,v,n,detail,neutral,near});
 };
 for(const [i,a] of ring.entries()){
  const b=ring[(i+1)%ring.length]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const n:XYZ=[hand*(b[1]-a[1])/len,0,hand*(a[0]-b[0])/len];
  if(!p.sharedEdges.includes(i)){
   add("wall"+i,"sourceExactCottageWall",body,[at(a,0),at(b,0),at(b,p.eave),at(a,p.eave)],n);
   const upper=p.margins[i]!.map(xyz);
   for(let j=1;j<upper.length;j++){
    const q=upper[j-1]!,r=upper[j]!;
    if(Math.hypot(q[0]-r[0],q[2]-r[2])>1e-6&&Math.max(q[1],r[1])>p.eave+1e-6)
      add("gable"+i+"."+j,"observedRoofEnd",body,[[q[0],p.eave,q[2]],[r[0],p.eave,r[2]],r,q],n);
   }
  }
  if(i!==p.front||!facade&&!aux)continue;
  const P=(u:number,y:number,d:number):XYZ=>[a[0]+u*(b[0]-a[0])+n[0]*d,y,a[1]+u*(b[1]-a[1])+n[2]*d];
  const panel=(name:string,kind:string,ink:Ink,[a,b,y,z]:Bay,d:number,close=false)=>add(name,kind,ink,[P(a,y,d),P(b,y,d),P(b,z,d),P(a,z,d)],n,true,close);
  panel("plinth","observedLowerMasonry","warmBand",[.001,.999,.0,aux?.31:.51],.019);
  for(const [j,g] of (facade?.bays??[]).entries()){
   const [u,v,y,z]=g,m=(u+v)/2;
   panel("jamb"+j,"observedDarkWindowJamb","shopWalnut",[u-.006,v+.006,y-.063,z+.066],.035);
   panel("glass"+j,"observedDarkGlazing",j%2?"glass2":"smokeGlass",g,.044);
   panel("muntin"+j,"observedWindowMuntin","shopCharcoal",[m-.004,m+.004,y,z],.05,true);
   panel("sill"+j,"observedWindowSill","sill",[u-.011,v+.011,y-.11,y-.053],.068,true);
  }
  if(aux){
   panel("garageFrame","observedGarageJamb","shopWalnut",[.153,.867,.015,2.21],.036);
   panel("garageShutter","observedDarkGarageShutter","agedBrownRibbedMetal",[.175,.85,.042,2.12],.051);
   for(let j=1;j<11;j++)panel("garageJoint"+j,"observedHorizontalJoint","shopWalnut",[.177,.849,.09+j*.178,.109+j*.178],.057,true);
  }
  if(facade){
   const [u,v,y,z]=facade.opening;
   panel("closedPortalFrame","observedClosedPortalFrame","shopWalnut",[u-.01,v+.01,y-.055,z+.063],.035);
   panel("closedPortal","observedClosedPortal","door",facade.opening,.049);
   const l=u-.030,r=v+.028,top=z+.39,outer=z+.18,d=.62;
   add("portalAwning","observedAttachedAwning","brownSlateRoof",[P(l,top,0),P(r,top,0),P(r,outer,d),P(l,outer,d)],up,true);
   add("portalAwningReturn0","observedAwningReturn","shopWalnut",[P(l,top,0),P(l,outer,d),P(l,outer,0)],[a[0]-b[0],0,a[1]-b[1]],true,true);
   add("portalAwningReturn1","observedAwningReturn","shopWalnut",[P(r,top,0),P(r,outer,0),P(r,outer,d)],[b[0]-a[0],0,b[1]-a[1]],true,true);
  }
 }
 for(const v of p.roof)add("roof",neutral?"archiveAuxiliaryRoof":"observedSlopedRoof",facade?.roof??(aux?"brownSlateRoof":"roof"),v.map(xyz));
}
const byCell:Record<string,Face[]>={},bounds:Record<string,Bounds>={};
function clip(v:XYZ[],dim:0|2,plane:number,sign:number){
 const result:XYZ[]=[];
 for(let i=0;i<v.length;i++){
  const p=v[i]!,q=v[(i+1)%v.length]!,a=(p[dim]-plane)*sign,b=(q[dim]-plane)*sign;
  if(a>=0)result.push(p);
  if(a*b<0){const r=blend(p,q,a/(a-b));result.push(dim===0?[plane,r[1],r[2]]:[r[0],r[1],plane]);}
 }
 return result;
}
for(const f of faces){
 const x=f.v.map(p=>p[0]),z=f.v.map(p=>p[2]);
 for(let e=Math.floor(Math.min(...x)/96);e<=Math.floor(Math.max(...x)/96);e++) for(let n=Math.floor(Math.min(...z)/96);n<=Math.floor(Math.max(...z)/96);n++){
  const v=clip(clip(clip(clip(f.v,0,e*96,1),0,(e+1)*96,-1),2,n*96,1),2,(n+1)*96,-1);
  if(v.length<3)continue;
  const k="x"+e+"-z"+n;(byCell[k]??=[]).push({...f,v});
  const a=bounds[k]??[Infinity,Infinity,-Infinity,-Infinity];
  bounds[k]=[Math.min(a[0],...v.map(p=>p[0])),Math.min(a[1],...v.map(p=>p[2])),Math.max(a[2],...v.map(p=>p[0])),Math.max(a[3],...v.map(p=>p[2]))];
 }
}
export const slobodskayaEastBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** Called only for Panorama; raw Archive keeps the source footprint plan. */
export function drawSlobodskayaEastCottages(s:Survey,cell?:string,overview=false,showArchiveShells=true){
 let emitted=0;
 for(const [k,list] of Object.entries(byCell)){
  if(cell&&k!==cell)continue;
  for(const f of list){
   if(f.neutral&&!showArchiveShells||f.near&&s.lod!=="near"||f.detail&&(overview||s.lod==="far"))continue;
   for(let i=2;i<f.v.length;i++){s.tri(f.id,f.kind,f.ink,f.v[0]!,f.v[i-1]!,f.v[i]!,f.n);emitted++;}
  }
 }
 return emitted;
}
