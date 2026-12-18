import type {Survey,XYZ,XZ,Ink} from "../../../../construction/observed-model";
import {northeastPublicEdges,type EdgeSpec} from "./evidence";
export {northeastPublicEdges} from "./evidence";
/** Keep this mapped axis in source mode. No painted marking is visible
 * in either sufficiently close exterior direction. */
export const northeastUnpaintedReviewedAxes:ReadonlySet<string>=new Set(["734605"]);
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const up=[0,1,0] as const;
const dist=(a:XZ,b:XZ)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
interface Face{ id:string; type:string; ink:Ink; points:readonly XYZ[]; normal:XYZ };
const world=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const edges=new Map<string,Face[]>();
export const northeastPublicEdgeCells:ReadonlySet<string>=new Set(["x2-z1","x2-z2","x3-z-1","x3-z0"]);
/** The ordinary road projection is the union of the original segment
 * ribbons. A small blend may meet the edge of two existing segments, but
 * does not offset their centreline, move the junction or change shares. */
function nearestEdge(p:XZ,s:EdgeSpec){
 let d=Infinity;
 for(const f of s.roads)for(let i=1;i<f.path.length;i++){
  const a=f.path[i-1]!,b=f.path[i]!,x=b[0]-a[0],z=b[1]-a[1],
   u=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z)));
  d=Math.min(d,dist(p,blend(a,b,u))-f.halfWidthM);
 }
 return d;
}
function blendIntoRoad(p:XZ,s:EdgeSpec):XZ {
 // Bracket the *first* stamped edge as we move only toward the existing
 // road, rather than snapping onto a foreign intersection route.
 if(nearestEdge(p,s)<=-.045)return p;
 const L=dist(s.inside,p),step=Math.min(.036,.16/(L||1));
 let hi=step;
 for(;hi<1&&nearestEdge(blend(p,s.inside,hi),s)>-.045;hi+=step){}
 let lo=Math.max(0,hi-step);hi=Math.min(1,hi);
 for(let i=0;i<16;i++){
  const m=(lo+hi)/2;if(nearestEdge(blend(p,s.inside,m),s)>-.045)lo=m;else hi=m;
 }
 return blend(p,s.inside,hi);
}
function facing(t:readonly XZ[],i:number,s:EdgeSpec):XZ{
 const a=t[Math.max(0,i-1)]!,b=t[Math.min(t.length-1,i+1)]!,p=t[i]!,
  n=Math.hypot(b[0]-a[0],b[1]-a[1])||1,x=(b[1]-a[1])/n,z=(a[0]-b[0])/n,
  sign=x*(p[0]-s.inside[0])+z*(p[1]-s.inside[1])>=0?1:-1;return [sign*x,sign*z];
}
/** Subdivide a surveyed bend without moving either endpoint or swinging
 * beyond the manually bounded corridor. The worn gravel edge is kept
 * more irregular, rather than making it look like a new cast kerb. */
function soften(trace:readonly XZ[]):XZ[]{
 let v=trace.slice();
 for(let k=0;k<2;k++){
  const out=[v[0]!];
  for(let i=1;i<v.length;i++)out.push(blend(v[i-1]!,v[i]!,.25),blend(v[i-1]!,v[i]!,.75));
  out.push(v.at(-1)!);v=out;
 }return v;
}
function curbClearance(p:XZ,s:EdgeSpec):XZ {
 // The original daylight fit is metre-approximate. Where smoothing
 // grazes a swept source road, register the physical lip just beyond
 // the archived asphalt instead of stealing the outside of its lane.
 const d=dist(p,s.inside)||1,away:XZ=[(p[0]-s.inside[0])/d,(p[1]-s.inside[1])/d];
 for(let i=0;i<32;i++){
  const q:XZ=[p[0]+away[0]*i*.018,p[1]+away[1]*i*.018];
  if(nearestEdge(q,s)>=.038)return q;
 }
 throw Error("Observed kerb exceeds its alignment tolerance: "+s.id);
}
/** Rounded kerb geometry is shared by the corner pavement and its street-facing
 * trim so the rail shoes cannot move independently of their supporting walk. */
export function publicTurnKerbPaths():readonly (readonly XZ[])[] {
 const spec=northeastPublicEdges.find(q=>q.id==="kamskayaPublicTurn")!;
 return spec.parts.map(p=>resolvedKerb(p.trace,spec));
}
const resolvedKerb=(trace:readonly XZ[],spec:EdgeSpec)=>soften(trace).map(q=>curbClearance(q,spec));
function build(spec:EdgeSpec):Face[]{
 const out:Face[]=[];
 function face(kind:string,tag:string,ink:Ink,points:readonly XYZ[],normal:XYZ=up){
  out.push({id:"kondratovo.ne.publicEdges."+spec.id+"."+kind,type:tag,ink,points,normal});
 }
 for(const [object,p] of spec.parts.entries()){
  const curve=p.kerb?resolvedKerb(p.trace,spec):p.trace,k="edge"+object;
  if(spec.material==="asphalt"){
    // The shallow apron joins the existing road beyond the ends of the
    // newly modelled lip. These documented transitions make the join
    // continuous instead of leaving two bare triangles at the old ends.
    // They add asphalt only, never an unobserved curb along the rest.
    const blendLine=[...(p.fitStart??[]),...curve,...(p.fitEnd??[])];
    for(let i=1;i<blendLine.length;i++)face(k+".asphalt","publicRoadEdgeBlend","roadWingTarmac",
      [world(blendLine[i-1]!,.031),world(blendLine[i]!,.031),world(spec.inside,.031)]);
  }
  for(let i=1;i<curve.length;i++){
   const j=i-1,a=curve[j]!,b=curve[i]!,ai=blendIntoRoad(a,spec),bi=blendIntoRoad(b,spec);
   const shift=(q:XZ,k:number,index:number,h:number):XYZ=>{const [e,n]=facing(curve,index,spec);return [q[0]+k*e,h,q[1]+k*n];};
   // The road colour is unchanged under a thin join. The edge of the
   // worn forecourt instead feathers into a second gravel swatch, with
   // a stable narrow irregular band from the two compatible witnesses.
   if(spec.material==="gravel"){
    const q=(outer:XZ,inner:XZ,i:number)=>blend(outer,inner,.33+Math.sin(i*2.9)*.082);
    const aa=q(a,ai,j),bb=q(b,bi,i);
    face(k+".asphalt","publicRoadEdgeBlend","roadWearDry",[world(aa,.033),world(bb,.033),world(bi,.030),world(ai,.030)]);
    face(k+".gravel","wornPublicShoulder","vergeDirtTread",[world(a,.026),world(b,.026),world(bb,.033),world(aa,.033)]);
   }
   if(!p.kerb)continue;
   face(k+".paving","observedPublicFootway","pavement",
    [shift(a,.14,j,.097),shift(b,.14,i,.097),shift(b,p.walkWidthM,i,.065),shift(a,p.walkWidthM,j,.065)]);
   const front=facing(curve,i,spec),normal:XYZ=[-front[0],0,-front[1]];
   face(k+".kerb","observedRoadKerb","panelConcrete",[world(a,.029),world(b,.029),world(b,.121),world(a,.121)],normal);
   face(k+".kerb","observedRoadKerb","panelConcrete",[world(a,.121),world(b,.121),shift(b,.14,i,.121),shift(a,.14,j,.121)]);
   face(k+".kerb","observedRoadKerb","panelConcrete",[shift(a,.14,j,.121),shift(b,.14,i,.121),shift(b,.14,i,.097),shift(a,.14,j,.097)],[front[0],0,front[1]]);
  }
 }
 return out;
}
/** Clipping the triangles in world axes retains identical surfaces when
 * the public apron near the kiosk straddles the game-cell limit at Z=0. */
function cut(poly:readonly XYZ[],axis:0|2,bound:number,sign:number):XYZ[]{
 const dst:XYZ[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i]!,b=poly[(i+1)%poly.length]!,da=(a[axis]-bound)*sign,db=(b[axis]-bound)*sign;
  if(da>=0)dst.push(a);
  if((da<0&&db>0)||(da>0&&db<0)){const t=da/(da-db);dst.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);}
 }return dst;
}
const entries=northeastPublicEdges.flatMap(build);
for(const e of entries){
 const p=e.points;
 for(let j=2;j<p.length;j++){
  const tri=[p[0]!,p[j-1]!,p[j]!];
  const lo=(axis:0|2)=>Math.floor(Math.min(...tri.map(v=>v[axis]))/96),
   hi=(axis:0|2)=>Math.floor(Math.max(...tri.map(v=>v[axis]))/96);
  for(let x=lo(0);x<=hi(0);x++)for(let z=lo(2);z<=hi(2);z++){
   const face=cut(cut(cut(cut(tri,0,x*96,1),0,(x+1)*96,-1),2,z*96,1),2,(z+1)*96,-1);
   if(face.length<3)continue;
   const cell="x"+x+"-z"+z,b=edges.get(cell)??[];
   b.push({...e,points:face});edges.set(cell,b);
  }
 }
}
export function drawNortheastPublicEdges(s:Survey,cell?:string):number{
 let polys=0;for(const e of cell===undefined?entries:edges.get(cell)??[]){
  for(let i=2;i<e.points.length;i++)s.tri(e.id,e.type,e.ink,e.points[0]!,e.points[i-1]!,e.points[i]!,e.normal);
  polys++;
 }
 return polys;
}
