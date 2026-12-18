import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {branchArchiveAxis,branchRailRuns} from "../northeast-kamskaya-branch-walk";
import source from "./source.json";
export const vodBrickBorderSource=source;

const vec=(v:readonly number[]):XZ=>[v[0]!,v[1]!],up:XYZ=[0,1,0];
const lerp=(a:number,b:number,q:number)=>a+(b-a)*q;
const mix=(a:XZ,b:XZ,q:number):XZ=>[lerp(a[0],b[0],q),lerp(a[1],b[1],q)];
const len=(a:XZ,b:XZ)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const direction=(a:XZ,b:XZ):XZ=>[(b[0]-a[0])/len(a,b),(b[1]-a[1])/len(a,b)];
const key=([x,,z]:XYZ)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const lift=([x,z]:XZ,y:number):XYZ=>[x,y,z];
type Bounds=[number,number,number,number];
const bounds:Record<string,Bounds>={};
function bound(id:string,[x,,z]:XYZ,pad=0){
 const r=bounds[id]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[id]=[Math.min(r[0],x-pad),Math.min(r[1],z-pad),Math.max(r[2],x+pad),Math.max(r[3],z+pad)];
}
const [start,end]=source.spanM as [number,number], [openLo,openHi]=source.flushM as [number,number];
function cursor(axis:readonly XZ[]){
 const ds=[0];for(let i=1;i<axis.length;i++)ds.push(ds[i-1]!+len(axis[i-1]!,axis[i]!));
 return(s:number):XZ=>{
  const j=ds.findIndex(t=>t>=s);
  return j<0?axis.at(-1)!:j===0?axis[0]!:mix(axis[j-1]!,axis[j]!, (s-ds[j-1]!)/(ds[j]!-ds[j-1]!));
 };
}
const original=cursor(branchArchiveAxis), axis=cursor(source.axis.map(vec));
const outAt=(p:(s:number)=>XZ,s:number):XZ=>{const [x,z]=direction(p(s-1.10),p(s+1.10));return [z,-x];};
const previousRail=branchRailRuns.at(-1)!.at(-1)!;
const toe=(f:number)=>{
 const s=Math.min(1,Math.max(0,(f-start)/4));
 // Apply only the old centimetre rounding residual. Do not pin the centreline
 // in the four-metre transition away from the original curb cut.
 const old=original(start),actual=axis(start),a=axis(f),n0=outAt(original,start),n1=outAt(axis,f);
 return {p:[a[0]+(old[0]-actual[0])*(1-s),a[1]+(old[1]-actual[1])*(1-s)] as XZ,n:mix(n0,n1,s)};
};
function section(s:number,d:number,y:number):XYZ{
 const {p,n}=toe(s);
 const k=Math.min(1,Math.max(0,(s<openLo?openLo-s:s>openHi?s-openHi:0)/1.8));
 let h=lerp(.027,y,k);
 if(d>=2.6)h=y; // verge has its own existing grade and never crosses the asphalt.
 return [p[0]+n[0]*(3.299+d),h,p[1]+n[1]*(3.299+d)];
}
export const vodBrickBorderJoin={old:[section(start,0,.121),section(start,.14,.097),section(start,1.83,.065)],previousRail} as const;
type Face={id:string;kind:string;ink:Ink;v:XYZ[];normal:XYZ};
type Rail={a:XYZ;b:XYZ;k:string;id:string};
type Post={p:XYZ;k:string;id:string};
const faces:Face[]=[],clipped:Record<string,Face[]>={},rails:Rail[]=[],posts:Post[]=[];
const prefix="kondratovo.vodBrickBorder.";
function face(id:string,kind:string,ink:Ink,v:XYZ[],normal:XYZ=up){faces.push({id:prefix+id,kind,ink,v,normal});}
function sample(a:number,b:number,step:number){
 const n=Math.ceil((b-a)/step);return Array.from({length:n+1},(_,i)=>lerp(a,b,i/n));
}
const fencePoints=source.fences[0]!.endpoints.map(vec) as [XZ,XZ];
const fenceU=direction(fencePoints[0],fencePoints[1]);
const wedge=(a:XZ,b:XZ)=>a[0]*b[1]-a[1]*b[0];
function vergeWidth(s:number,w:number){
 const {p,n}=toe(s);
 if(s>=openHi+.02){
  const q:XZ=[fencePoints[0][0]-p[0],fencePoints[0][1]-p[1]],det=wedge(n,fenceU);
  if(Math.abs(det)>.01){
   const t=wedge(q,fenceU)/det,along=wedge(q,n)/det;
   if(along>=-.65&&along<=source.fences[0]!.lengthM+.55)return Math.max(w+.35,t-3.299-.165);
  }
 }
 const fade=Math.min(1,Math.max(0,(s-110)/5),Math.max(0,(183.8-s)/5));
 return w+fade*(2.37+.36*Math.sin((s-112)*.14)+.13*Math.sin((s-112)*.43));
}

const pins=[start,end,openLo-1.80,openLo,openHi,openHi+1.80,...sample(start,end,1.85)].sort((a,b)=>a-b).filter((p,i,v)=>!i||p-v[i-1]!>.0001);
function strip(a:number,b:number,tag:string,kind:string,ink:Ink,p:[number,number],q:[number,number],normal=up){
 face(tag,kind,ink,[section(a,...p),section(b,...p),section(b,...q),section(a,...q)],normal);
}
for(let i=1;i<pins.length;i++){
 const a=pins[i-1]!,b=pins[i]!,centre=(a+b)*.5,n=toe(centre).n,gap=centre>openLo&&centre<openHi;
 // Keep the 1.83 m old physical seam exact; only change the visual width cumulatively.
 const w=(s:number)=>lerp(1.83,1.95,Math.min(1,(s-start)/12));
 strip(a,b,"kerb.front","observedRoadKerb","panelConcrete",[0,.031],[0,.121],[-n[0],0,-n[1]]);
 strip(a,b,"kerb.top","observedRoadKerb","panelConcrete",[0,.121],[.14,.121]);
 strip(a,b,"kerb.back","observedRoadKerb","panelConcrete",[.14,.121],[.14,.097],[n[0],0,n[1]]);
 face("walk.surface","observedPublicFootway","pavement",[section(a,.14,.097),section(b,.14,.097),section(b,w(b),.065),section(a,w(a),.065)]);
 if(gap){
  // Visible worn continuation up to the open public-mouth shoulder only.
  // Stop well short of the observed brick boundary; no gate or driveway edge.
  const taper=(x:number)=>Math.min(1,(Math.min(x-openLo,openHi-x))/1.28);
  face("mouth.apron","externalPavementMouth","roadWearDry",[section(a,w(a),.027),section(b,w(b),.027),section(b,w(b)+1.48*taper(b),.026),section(a,w(a)+1.48*taper(a),.026)]);
 }else if(centre>=110&&centre<=184){
  face("verge.grass","observedOuterVerge","roadsideTurf",[section(a,w(a),.057),section(b,w(b),.057),section(b,vergeWidth(b,w(b)),.024),section(a,vergeWidth(a,w(a)),.024)]);
 }
}
function clip(v:XYZ[],axis:0|2,plane:number,sign:number){
 const out:XYZ[]=[];
 for(let i=0;i<v.length;i++){
  const p=v[i]!,q=v[(i+1)%v.length]!,a=(p[axis]-plane)*sign,b=(q[axis]-plane)*sign;
  if(a>=0)out.push(p);
  if(a*b<0){const t=a/(a-b);out.push(axis===0?[plane,lerp(p[1],q[1],t),lerp(p[2],q[2],t)]:[lerp(p[0],q[0],t),lerp(p[1],q[1],t),plane]);}
 }
 return out;
}
for(const f of faces){
 const x=f.v.map(p=>p[0]),z=f.v.map(p=>p[2]);
 for(let e=Math.floor(Math.min(...x)/96);e<=Math.floor(Math.max(...x)/96);e++)for(let n=Math.floor(Math.min(...z)/96);n<=Math.floor(Math.max(...z)/96);n++){
  const v=clip(clip(clip(clip(f.v,0,e*96,1),0,(e+1)*96,-1),2,n*96,1),2,(n+1)*96,-1);
  if(v.length<3)continue;
  const k="x"+e+"-z"+n;(clipped[k]??=[]).push({...f,v});for(const p of v)bound(k,p);
 }
}
const railRuns=[sample(start+1.95,openLo-.64,2.25),sample(openHi+.70,end-.32,2.25)];
for(const [i,range] of railRuns.entries()){
 const first=range.map(s=>section(s,.34,.094)), pts=i===0?[lift(previousRail.p,previousRail.bottom),...first]:first;
 for(const [j,p] of pts.entries()){
  if(i||j)posts.push({p,k:key(p),id:"guard.post"+i+"."+j});
  if(j===0)continue;
  const a=pts[j-1]!,b=p,k=key([(a[0]+b[0])*.5,0,(a[2]+b[2])*.5]);
  rails.push({a,b,k,id:"guard.panel"+i+"."+j});bound(k,a,.06);bound(k,b,.06);
 }
}
const barriers=source.fences.map(f=>{
 const [a,b]=f.endpoints.map(vec) as [XZ,XZ],count=Math.max(1,Math.round(f.lengthM/3.15)),t=direction(a,b),n:XZ=[t[1],-t[0]];
 for(let j=0;j<=count;j++)bound(key(lift(mix(a,b,j/count),0)),lift(mix(a,b,j/count),0),.38);
 for(let j=0;j<count;j++){
  const id=key(lift(mix(a,b,(j+.5)/count),0));
  for(const z of [j,j+1])bound(id,lift(mix(a,b,z/count),0),.24);
 }
 return {id:f.index,a,b,count,t,n,l:f.lengthM};
});
export const vodBrickBorderCellBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** Photographed street-facing only. The original source avenue and building
 * geometry are not replaced, and this apron is never an added routing edge. */
export function drawVodBrickBorder(s:Survey,cell?:string,overview=false,panorama=true){
 const out={faces:0,rails:0,walls:0};
 if(overview||!panorama)return out;
 for(const [k,list] of Object.entries(clipped)){
  if(cell&&k!==cell)continue;
  for(const f of list){
   for(let j=2;j<f.v.length;j++)s.tri(f.id,f.kind,f.ink,f.v[0]!,f.v[j-1]!,f.v[j]!,f.normal);
   out.faces++;
  }
 }
 for(const p of posts)if(!cell||cell===p.k)s.box(prefix+p.id,"pedestrianBarrierPost","blankDrum",[p.p[0],.51,p.p[2]],[1,0],[0,1],.047,.84,.047);
 for(const r of rails){
  if(cell&&cell!==r.k)continue;
  const a:XZ=[r.a[0],r.a[2]],b:XZ=[r.b[0],r.b[2]],t=direction(a,b),n:XZ=[t[1],-t[0]],l=len(a,b),m=mix(a,b,.5),id=prefix+r.id;
  s.box(id+".top","pedestrianBarrierTop","blankDrum",lift(m,.892),t,n,l+.002,.039,.037);
  if(s.lod!=="far"){
   s.box(id+".base","pedestrianBarrierBase","blankDrum",lift(m,.283),t,n,l+.002,.033,.036);
   for(const [j,h] of [.30,.879].entries())s.rod(id+".cross"+j,"pedestrianBarrierBrace","blankDrum",lift(mix(a,b,.02),h),lift(mix(a,b,.98),1.179-h),.0145,.0145,4);
  }
  out.rails++;
 }
 for(const f of barriers){
  const cut=f.l/f.count,id=prefix+"wall."+f.id;
  for(let i=0;i<=f.count;i++){
   const p=mix(f.a,f.b,i/f.count);
   if(cell&&cell!==key(lift(p,0)))continue;
   s.box(id+".pier"+i,"streetBrickFencePier","warmBrick",lift(p,.765),f.t,f.n,.355,1.53,.39);
   s.box(id+".pierCap"+i,"streetBrickFenceCap","sill",lift(p,1.544),f.t,f.n,.413,.041,.44);
  }
  for(let i=0;i<f.count;i++){
   const p=mix(f.a,f.b,(i+.5)/f.count);
   if(cell&&cell!==key(lift(p,0)))continue;
   s.box(id+".bay"+i,"streetBrickFenceInfill",i%3===1?"goldBrick":"warmBrick",lift(p,.69),f.t,f.n,cut-.30,1.33,.245);
   s.box(id+".coping"+i,"streetBrickFenceCoping","warmBand",lift(p,1.373),f.t,f.n,cut-.31,.078,.28);
   out.walls++;
  }
 }
 return out;
}
