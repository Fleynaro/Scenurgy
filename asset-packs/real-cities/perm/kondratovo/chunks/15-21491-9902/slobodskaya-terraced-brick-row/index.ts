import {drawSlobodskayaWarmBoundary,slobodskayaWarmBoundaryBounds} from "./warm-boundary";
import {drawSlobodskayaTerminusWall,slobodskayaTerminusWall} from "./terminus-wall";
import {drawSlobodskayaPineVerge} from "./pine-verge";
import {type Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
export const slobodskayaBrickRowSource=source;
export const slobodskayaBrickRowSourceIds=Object.freeze([...new Set([source.base.ref.id,...source.units.map(x=>x.ref.id)])]);
type Bounds=[number,number,number,number];
type Face={id:string;kind:string;ink:Ink;v:XYZ[];n:XYZ;photoOnly?:boolean;nearOnly?:boolean};
const up:XYZ=[0,1,0],down:XYZ=[0,-1,0],root="kondratovo.slobTerrace.";
const faces:Face[]=[];
const xyz=(p:readonly number[]):XYZ=>[p[0]!,p[1]!,p[2]!];
const pair=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const at=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XYZ,b:XYZ,k:number):XYZ=>[(1-k)*a[0]+k*b[0],(1-k)*a[1]+k*b[1],(1-k)*a[2]+k*b[2]];
const sign=(v:XZ[])=>Math.sign(v.reduce((sum,a,i)=>{const b=v[(i+1)%v.length]!;return sum+a[0]*b[1]-b[0]*a[1];},0));
const shell=(ref:{id:string;part:string})=>root+"g"+ref.id+".p"+ref.part+".";
const add=(id:string,kind:string,ink:Ink,v:XYZ[],n:XYZ=up,photoOnly=false,nearOnly=false)=>faces.push({id,kind,ink,v,n,photoOnly,nearOnly});
const tri=(id:string,kind:string,ink:Ink,vec:number[][][],photo=false,n:XYZ=up)=>vec.forEach(v=>add(id,kind,ink,v.map(xyz),n,photo));

/** The common 6m body is one union in the source. It must not be emitted
 * again under every 8m rooftop group; their bounds and top levels are independent. */
tri(root+"road16017385.asphalt","sourceSlobodskayaContinuation","pavement",source.southRoad.road);
tri(root+"road16017385.shoulder","observedUnsealedShoulder","vergeDirtTread",source.southRoad.shoulder);
const body=source.base,bodyID=shell(body.ref);
tri(bodyID+"roofBase","sourceSupportedCap","roof",body.cap);
const northFaces=new Set(source.facadeEdges);
function walls(polys:number[][][][],id:string,y0:number,y1:number,ink:Ink,photos=(a:XZ,b:XZ,n:XZ,i:number,p:number)=>{}){
 for(const [j,g] of polys.entries())for(const [r,raw] of g.entries()){
  const ring=raw.map(pair),d=sign(ring)*(r?-1:1);
  for(const [i,a] of ring.entries()){
   const b=ring[(i+1)%ring.length]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(l<1e-6)continue;
   const n:XZ=[d*(b[1]-a[1])/l,-d*(b[0]-a[0])/l];
   add(id+"wall."+j+"."+r+"."+i,"sourceExactWall",ink,[at(a,y0),at(b,y0),at(b,y1),at(a,y1)],[n[0],0,n[1]]);
   if(!r)photos(a,b,n,i,j);
  }
 }
}
type Band=[u0:number,u1:number,y0:number,y1:number];
const bays:Readonly<Record<number,Band[]>>={
 1:[[.16,.33,3.83,5.08],[.60,.79,3.78,5.11]],
 3:[[.07,.14,3.78,5.19],[.24,.32,3.80,5.07],[.42,.51,3.76,5.16],[.60,.67,3.84,5.01],[.78,.85,3.70,5.15],[.91,.96,3.74,5.1]],
 5:[[.14,.36,3.74,5.13],[.58,.78,3.85,5.16]],
 7:[[.16,.32,3.81,5.15],[.43,.57,3.8,5.19],[.69,.84,3.87,5.11]],
 9:[[.11,.37,3.86,5.01],[.62,.83,3.9,5.11]],
 11:[[.14,.31,3.82,5.10],[.45,.59,3.84,5.09],[.72,.86,3.90,5.12]],
};
walls(body.rings,bodyID,0,6,"warmBrick",(a,b,n,i,j)=>{
 if(j!==0||!northFaces.has(i))return;
 const t=(p:number,y:number,d:number):XYZ=>[a[0]+p*(b[0]-a[0])+n[0]*d,y,a[1]+p*(b[1]-a[1])+n[1]*d],normal:XYZ=[n[0],0,n[1]];
 const id=bodyID+"streetFace."+i+".";
 const panel=(name:string,kind:string,ink:Ink,p:Band,d:number,close=false)=>{const [f,l,y0,y1]=p;add(id+name,kind,ink,[t(f,y0,d),t(l,y0,d),t(l,y1,d),t(f,y1,d)],normal,true,close);};
 panel("plinth","observedMasonryPlinth","warmBand",[.001,.999,.0,.73],.025);
 panel("eave","observedDarkEave","shopWalnut",[.001,.999,5.81,5.986],.043);
 for(const [j,v] of (bays[i]??[]).entries()){
  const [f,l,y0,y1]=v,m=(f+l)*.5;
  panel("frame"+j,"observedUpperWindowFrame","shopCharcoal",[f-.006,l+.006,y0-.048,y1+.049],.036);
  panel("pane"+j,"observedUpperGlazing",j%3===2?"smokeGlass":"glass2",v,.046);
  panel("mullion"+j,"observedUpperMullion","shopWalnut",[m-.004,m+.004,y0,y1],.059,true);
  panel("sill"+j,"observedUpperSill","sill",[f-.012,l+.012,y0-.093,y0-.045],.065,true);
 }
});
for(const f of source.aux){
 const id=shell(f.ref);
 const h=faces.length;
 walls(f.rings,id,0,f.ref.height,"pale");
 tri(id+"roof","sourceAuxiliaryCap","roof",f.cap);
 for(let j=h;j<faces.length;j++)faces[j]!.kind="archiveAlt."+faces[j]!.kind;
 const hp=faces.length;
 walls(f.rings,id,0,2.52,"warmBrick",(a,b,n,i,j)=>{
  if(j!==0||i!==f.streetEdge)return;
  const normal:XYZ=[n[0],0,n[1]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const m=f.ref.index===939?.47:.58,r=Math.min(.325,1.22/l);
  const t=(u:number,y:number,d:number):XYZ=>[a[0]+u*(b[0]-a[0])+n[0]*d,y,a[1]+u*(b[1]-a[1])+n[1]*d];
  const draw=(name:string,kind:string,ink:Ink,u:number,v:number,y:number,Y:number,d:number,close=false)=>add(id+name,kind,ink,[t(u,y,d),t(v,y,d),t(v,Y,d),t(u,Y,d)],normal,true,close);
  draw("shutterFrame","observedGarageFrame","shopWalnut",m-r-.014,m+r+.014,.01,2.24,.037);
  draw("shutter","observedGarageShutter","agedBrownRibbedMetal",m-r,m+r,.06,2.18,.047);
  for(let k=1;k<11;k++)draw("shutterSeam"+k,"observedShutterSeam","shopWalnut",m-r,m+r,.11+k*.177,.124+k*.177,.058,true);
 });
 for(let j=hp;j<faces.length;j++)faces[j]!.photoOnly=true;
 tri(id+"observedAuxRoof","observedGarageGableRoof",f.ref.index===939?"brownSlateRoof":"wineSheetRoof",f.roof,true);
 const norm=sign(f.rings[0]![0]!.map(pair));
 for(const [j,g0] of f.gable.entries()){
  const w=g0.map(xyz),[a,b]=w as [XYZ,XYZ,...XYZ[]],l=Math.hypot(b[0]-a[0],b[2]-a[2])||1;
  add(id+"garageGable."+j,"observedGarageGable","shopWalnut",w,[norm*(b[2]-a[2])/l,0,-norm*(b[0]-a[0])/l],true);
 }
}
for(const [i,u] of source.units.entries()){
 const id=shell(u.ref);
 if(!u.photo)tri(bodyID+"sectionFallback."+u.ref.part,"maskedNeutralCap","roof",u.hiddenFallbackCap);
 // Source roof components are supported at six metres. Up to 1% at
 // some edges lies outside the support polygon; close its physical soffit.
 tri(id+"overhangSoffit","sourceOverhangSoffit","shopWalnut",u.soffit,false,down);
 const n0=faces.length;walls(u.rings,id,6,u.ref.height,i>2?"pale":"warmBrick");
 tri(id+"archiveRoof","sourceLayeredCap","roof",u.archiveCap);
 const n1=faces.length;
 if(u.photo){
  for(let j=n0;j<n1;j++)faces[j]!.kind="archiveAlt."+faces[j]!.kind;
  tri(id+"surveyedRoof","observedRidgeRoof","brownSlateRoof",u.roof,true);
  // A perimeter slab has two legal sides. Determine the real outside from
  // its source ring, not an arbitrary normal based on Babylon's handedness.
  const norm=sign(u.rings[0]![0]!.map(pair));
  for(const [j,w0] of u.gables.entries()){
   const w=w0.map(xyz),[a,b]=w as [XYZ,XYZ,...XYZ[]],l=Math.hypot(b[0]-a[0],b[2]-a[2])||1;
   add(id+"eaveGable."+j,"observedRoofgable","deepBrick",w,[norm*(b[2]-a[2])/l,0,-norm*(b[0]-a[0])/l],true);
  }
 }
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
 for(let e=Math.floor(Math.min(...x)/96);e<=Math.floor(Math.max(...x)/96);e++)for(let n=Math.floor(Math.min(...z)/96);n<=Math.floor(Math.max(...z)/96);n++){
  const points=clip(clip(clip(clip(f.v,0,e*96,1),0,(e+1)*96,-1),2,n*96,1),2,(n+1)*96,-1);
  if(points.length<3)continue;
  const k="x"+e+"-z"+n;(byCell[k]??=[]).push({...f,v:points});
  const q=bounds[k]??[Infinity,Infinity,-Infinity,-Infinity];
  bounds[k]=[Math.min(q[0],...points.map(p=>p[0])),Math.min(q[1],...points.map(p=>p[2])),Math.max(q[2],...points.map(p=>p[0])),Math.max(q[3],...points.map(p=>p[2]))];
 }
}
const barrierCell=slobodskayaTerminusWall.ownerCell,current=bounds[barrierCell]!;
const [[x0,z0],[x1,z1]]=slobodskayaTerminusWall.endpoints;
const barrierPad=slobodskayaTerminusWall.profileDepthM*.5;
bounds[barrierCell]=[Math.min(current[0],x0-barrierPad),Math.min(current[1],z0-barrierPad),
 Math.max(current[2],x1+barrierPad),Math.max(current[3],z1+barrierPad)];
for(const [id,b] of Object.entries(slobodskayaWarmBoundaryBounds)){
 const a=bounds[id]!; bounds[id]=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])];
}
export const slobodskayaBrickRowBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** Exactly one common support owner and one named upper component per recorded part. */
export function drawSlobodskayaBrickRow(s:Survey,cell?:string,overview=false,panorama=true,showArchiveShells=true){
 const stats={triangles:0,walls:0,cap:0,roof:0};
 for(const [k,list] of Object.entries(byCell)){
  if(cell&&cell!==k)continue;
  for(const f of list){
   const archiveAlt=f.kind.startsWith("archiveAlt.");
   if(f.photoOnly&&!panorama||archiveAlt&&panorama||f.nearOnly&&s.lod!=="near")continue;
   if(f.kind==="maskedNeutralCap"&&showArchiveShells)continue;
   const neutralArchive=f.id.includes("g1580386864.")||f.id.includes(".p6986029510.");
   if(!showArchiveShells&&neutralArchive)continue;
   if(overview&&(!f.n.every((q,i)=>q===up[i])||f.kind.startsWith("observedUpper")))continue;
   for(let i=2;i<f.v.length;i++)s.tri(f.id,archiveAlt?f.kind.slice(11):f.kind,f.ink,f.v[0]!,f.v[i-1]!,f.v[i]!,f.n);
   stats.triangles+=f.v.length-2;
   if(f.kind.includes("Wall"))stats.walls++;
   if(f.kind.includes("Cap"))stats.cap++;
   if(f.kind==="observedRidgeRoof")stats.roof++;
  }
 }
 if(!overview&&panorama){
  drawSlobodskayaPineVerge(s,cell);
  drawSlobodskayaTerminusWall(s,cell);
  drawSlobodskayaWarmBoundary(s,cell);
 }
 return stats;
}
