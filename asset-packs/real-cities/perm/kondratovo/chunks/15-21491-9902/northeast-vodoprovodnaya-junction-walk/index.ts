import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
export const vodJunctionWalkSource=source;

type Bounds=[number,number,number,number];
type Triangle=number[][];
type Ground=Record<string,Record<string,Triangle[]>>;
const ground:Ground=source.ground,up:XYZ=[0,1,0];
const bounds:Record<string,Bounds>={},prefix="kondratovo.vodJunctionWalk.";
const at=(p:readonly number[],y:number):XYZ=>[p[0]!,y,p[1]!];
const point=(p:readonly number[]):XYZ=>[p[0]!,p[1]!,p[2]!];
const key=([x,,z]:XYZ)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
function bound(k:string,[x,,z]:XYZ,pad=0){
 const r=bounds[k]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[k]=[Math.min(r[0],x-pad),Math.min(r[1],z-pad),Math.max(r[2],x+pad),Math.max(r[3],z+pad)];
}
const span=(a:XYZ,b:XYZ,k:number):XYZ=>[(1-k)*a[0]+k*b[0],(1-k)*a[1]+k*b[1],(1-k)*a[2]+k*b[2]];
const ratio=(s:number)=>Math.min(1,Math.max(0,(source.curbEndM-s)/(source.curbEndM-245.90)));
const grade=(s:number,y:number)=>.026+(y-.026)*ratio(s);
type Face={id:string;v:XYZ[];n:XYZ;ink:Ink};
const strips:Record<string,Face[]>={};
function clip(v:XYZ[],dim:0|2,plane:number,sign:number){
 const result:XYZ[]=[];
 for(let i=0;i<v.length;i++){
  const p=v[i]!,q=v[(i+1)%v.length]!,a=(p[dim]-plane)*sign,b=(q[dim]-plane)*sign;
  if(a>=0)result.push(p);
  if(a*b<0){const r=span(p,q,a/(a-b));result.push(dim===0?[plane,r[1],r[2]]:[r[0],r[1],plane]);}
 }
 return result;
}
function face(id:string,v:XYZ[],n:XYZ,ink:Ink){
 for(let x=Math.floor(Math.min(...v.map(q=>q[0]))/96);x<=Math.floor(Math.max(...v.map(q=>q[0]))/96);x++){
  for(let z=Math.floor(Math.min(...v.map(q=>q[2]))/96);z<=Math.floor(Math.max(...v.map(q=>q[2]))/96);z++){
   const k="x"+x+"-z"+z,points=clip(clip(clip(clip(v,0,x*96,1),0,(x+1)*96,-1),2,z*96,1),2,(z+1)*96,-1);
   if(points.length<3)continue;
   (strips[k]??=[]).push({id,v:points,n,ink});for(const p of points)bound(k,p);
  }
 }
}
for(const [i,p] of source.profile.entries()){
 const q=source.profile[i+1];if(!q)break;
 const A=at(p.inner,grade(p.s,.031)),B=at(q.inner,grade(q.s,.031));
 const C=at(q.inner,grade(q.s,.121)),D=at(p.inner,grade(p.s,.121));
 const E=at(p.lip,grade(p.s,.121)),F=at(q.lip,grade(q.s,.121));
 const G=at(p.lip,grade(p.s,.097)),H=at(q.lip,grade(q.s,.097));
 face("curb.front",[A,B,C,D],[-p.normal[0]!,0,-p.normal[1]!],"panelConcrete");
 face("curb.crown",[D,C,F,E],up,"panelConcrete");
 face("curb.back",[E,F,H,G],[p.normal[0]!,0,p.normal[1]!],"panelConcrete");
}
for(const [k,byKind] of Object.entries(ground))for(const list of Object.values(byKind))for(const t of list)for(const p of t)bound(k,point(p));
const railPoints:XYZ[]=[at(source.railJoin,.094)];
const start=185.84,railN=Math.ceil((source.railEndM-start)/2.22);
for(let j=0;j<=railN;j++){
 const station=start+(source.railEndM-start)*j/railN,i=source.profile.findIndex(p=>p.s>=station);
 if(i<=0)continue;
 const a=source.profile[i-1]!,b=source.profile[i]!;
 railPoints.push(span(at(a.rail,.094),at(b.rail,.094),(station-a.s)/(b.s-a.s)));
}
for(const [j,p] of railPoints.entries()){
 if(j===0)continue;
 const a=railPoints[j-1]!,k=key(span(a,p,.5));bound(k,a,.06);bound(k,p,.06);bound(key(p),p,.07);
}
const bench=at(source.placedBench,0),block=at(source.placedBlock,0),seatCell=key(bench);
bound(seatCell,bench,1.3);bound(key(block),block,.45);
export const vodJunctionWalkCellBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** Along the existing main road and flush at the original Slobodskaya
 * apron. No new route, stripe, gate, facility or allocation. */
export function drawVodJunctionWalk(s:Survey,cell?:string,overview=false,panorama=true){
 const stats={walk:0,apron:0,turf:0,rail:0,bench:0};
 if(overview||!panorama)return stats;
 const paints={walk:"pavement",apron:"roadWearDry",turf:"roadsideTurf"} as const;
 for(const [k,layers] of Object.entries(ground)){
  if(cell&&cell!==k)continue;
  for(const name of ["walk","apron","turf"] as const)for(const t of layers[name]??[]){
   const [a,b,c]=t.map(point) as [XYZ,XYZ,XYZ];s.tri(prefix+name+"."+k,name==="walk"?"publicFootway":"observedJunctionVerge",paints[name],a,b,c,up);stats[name]++;
  }
 }
 for(const [k,list] of Object.entries(strips)){
  if(cell&&cell!==k)continue;
  for(const f of list)for(let i=2;i<f.v.length;i++)s.tri(prefix+f.id,"observedRoadKerb",f.ink,f.v[0]!,f.v[i-1]!,f.v[i]!,f.n);
 }
 for(const [j,p] of railPoints.entries()){
  if(j===0)continue;
  const a=railPoints[j-1]!,q=span(a,p,.5),k=key(q),d=Math.hypot(p[0]-a[0],p[2]-a[2]),t:XZ=[(p[0]-a[0])/d,(p[2]-a[2])/d],n:XZ=[t[1],-t[0]];
  if(!cell||cell===key(p))s.box(prefix+"rail.post"+j,"pedestrianBarrierPost","blankDrum",[p[0],.51,p[2]],t,n,.047,.84,.047);
  if(cell&&cell!==k)continue;
  const id=prefix+"rail.panel"+j;
  s.box(id+".top","pedestrianBarrierTop","blankDrum",[q[0],.892,q[2]],t,n,d+.002,.039,.037);
  if(s.lod!=="far"){
   s.box(id+".base","pedestrianBarrierBase","blankDrum",[q[0],.285,q[2]],t,n,d+.001,.033,.036);
   for(const [i,h] of [.30,.879].entries())s.rod(id+".cross"+i,"pedestrianBarrierBrace","blankDrum",[a[0],h,a[2]],[p[0],1.179-h,p[2]],.0145,.0145,4);
  }
  stats.rail++;
 }
 const t:XZ=[.65,.759934],n:XZ=[t[1],-t[0]],pt=([x,,z]:XYZ,u:number,v:number,y:number):XYZ=>[x+t[0]*u+n[0]*v,y,z+t[1]*u+n[1]*v];
 if(!cell||cell===seatCell){
  // Photograph shows a low backless seat. No guessed back, trash can or sign.
  const pad=[[-1.60,-.81],[-.65,-1.15],[1.64,-.83],[1.54,.56],[.83,.87],[-1.66,.68]].map(p=>pt(bench,p[0]!,p[1]!,.028));
  for(let i=2;i<pad.length;i++)s.tri(prefix+"bench.gravel","observedBenchGravel","vergeDirtTread",pad[0]!,pad[i-1]!,pad[i]!,up);
  for(const [i,u] of [-.61,.61].entries())s.box(prefix+"bench.leg"+i,"benchConcreteSupport","seamConcrete",pt(bench,u,0,.24),t,n,.235,.395,.355);
  const slats=s.lod==="far"?1:4;
  for(let i=0;i<slats;i++)s.box(prefix+"bench.seat"+i,"benchTimberSlat",i===2?"observedLarch":"observedLarchPale",pt(bench,0,(i-(slats-1)*.5)*.117,.452),t,n,1.83,.072,slats===1?.44:.106);
  stats.bench++;
 }
 if(!cell||cell===key(block))s.box(prefix+"bench.sideBlock","observedLowStoneBlock","panelConcrete",[block[0],.19,block[2]],t,n,.40,.366,.36);
 return stats;
}
