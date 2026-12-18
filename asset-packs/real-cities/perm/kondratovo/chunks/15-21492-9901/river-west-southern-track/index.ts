import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import source from "./track.source.json";
import {westMulyankaTrackSource as prior} from "../river-west-public-track";

type Poly=readonly XZ[];
type Surface={readonly source:string;readonly polygon:Poly};
type Bounds=readonly [number,number,number,number];
export const southMulyankaTrackSource=source;
const up=[0,1,0] as const,g=96,w=source.widthM*.5;
const length=(a:XZ,b:XZ)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const normal=(a:XZ,b:XZ):XZ=>{const d=length(a,b);return [-(b[1]-a[1])/d,(b[0]-a[0])/d];};
const vec=(p:readonly number[]):XZ=>[p[0]!/1000,p[1]!/1000];
const area=(p:Poly)=>Math.abs(p.reduce((a,b,i)=>{const c=p[(i+1)%p.length]!;return a+b[0]*c[1]-b[1]*c[0];},0))*.5;
const worth=(p:Poly)=>p.length>=3&&area(p)>1e-6;
/** Miter only at an actual interior source vertex. Each end is a cap at
 * the supplied point; the west end keeps the exact cap of the existing package.
 * @param pts One native ENU centreline in metres.
 * @param matchEnd Optional exact cross section of an already owned continuation. */
function ribbon(pts:Poly,matchEnd?:XZ):Poly[]{
 const edges=pts.map((p,i)=>{
  const prior=i>0?normal(pts[i-1]!,p):undefined,next=i+1<pts.length?normal(p,pts[i+1]!):undefined;
  const a=matchEnd&&i===pts.length-1?matchEnd:prior??next!,b=matchEnd&&i===pts.length-1?matchEnd:next??prior!,sum:XZ=[a[0]+b[0],a[1]+b[1]],l=Math.hypot(...sum),r:XZ=[sum[0]/l,sum[1]/l];
  const k=w/(r[0]*b[0]+r[1]*b[1]),offset:XZ=[r[0]*k,r[1]*k];
  return [[p[0]+offset[0],p[1]+offset[1]],[p[0]-offset[0],p[1]-offset[1]]] as const;
 });
 // Winding CCW in plan so signed half-plane tests can remove overlaps.
 return edges.slice(1).map((b,i)=>[edges[i]![0],edges[i]![1],b[1],b[0]]);
}
/** @param p A convex planar patch. @param d Positive inside half-plane.
 * @returns Retained polygon; no interpolation modifies the source centreline. */
function clip(p:Poly,d:(p:XZ)=>number):Poly{
 const q:XZ[]=[];
 for(let i=0;i<p.length;i++){
  const a=p[i]!,b=p[(i+1)%p.length]!,da=d(a),db=d(b);
  if(da>=0)q.push(a);
  if((da<0&&db>0)||(da>0&&db<0)){const t=da/(da-db);q.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
 }
 return q;
}
/** Remove an exact junction overlap, avoiding coplanar flicker. Only the
 * portion underneath a real host arm is removed; no mesh bridges a gap.
 * @param a Candidate branch patch. @param host Convex CCW arm patch. */
function subtract(a:Poly,host:Poly):Poly[]{
 const out:Poly[]=[];let left=a;
 for(const [i,p] of host.entries()){
  const b=host[(i+1)%host.length]!,side=(q:XZ)=>(b[0]-p[0])*(q[1]-p[1])-(b[1]-p[1])*(q[0]-p[0]);
  const part=clip(left,q=>-side(q));
  if(worth(part))out.push(part);
  left=clip(left,side);if(!worth(left))break;
 }
 return out;
}
const tail=source.trunk.points.map(vec),existing=prior.tie.lines[0]!.map(vec);
const atJoin=tail.at(-1)!;
if(length(atJoin,existing[0]!)!==0||prior.widthM!==source.widthM)
 throw Error("Southern Mulyanka source continuation no longer shares the registered cap");
const trunk=ribbon(tail,normal(existing[0]!,existing[1]!));
const south=source.south.points.map(vec);
if(length(tail[1]!,south[0]!)!==0)throw Error("Missing shared 11437415 and 3080505 source vertex");
const link=ribbon(south);
const surveyed:Surface[]=[
 ...trunk.map(polygon=>({source:source.trunk.id,polygon})),
 ...trunk.reduce((ps,t)=>ps.flatMap(p=>subtract(p,t)),link).map(polygon=>({source:source.south.id,polygon})),
];
const cells=new Map<string,Surface[]>();
const bounds=(ps:Poly):Bounds=>{
 const a=ps.map(p=>p[0]),b=ps.map(p=>p[1]);return [Math.min(...a),Math.min(...b),Math.max(...a),Math.max(...b)];
};
for(const {source:id,polygon} of surveyed){
 const [x0,z0,x1,z1]=bounds(polygon);
 for(let x=Math.floor(x0/g);x<=Math.floor(x1/g);x++)for(let z=Math.floor(z0/g);z<=Math.floor(z1/g);z++){
  let p=clip(polygon,q=>q[0]-x*g);p=clip(p,q=>(x+1)*g-q[0]);
  p=clip(p,q=>q[1]-z*g);p=clip(p,q=>(z+1)*g-q[1]);
  if(!worth(p))continue;
  const key="x"+x+"-z"+z,list=cells.get(key)??[];
  list.push({source:id,polygon:p});cells.set(key,list);
 }
}
export const southMulyankaTrackCellBounds:Readonly<Record<string,Bounds>>=
 Object.freeze(Object.fromEntries([...cells].map(([key,parts])=>[key,bounds(parts.flatMap(p=>p.polygon))])));
export const southMulyankaTrackMetrics=Object.freeze({
 lengthM:[tail,south].reduce((distance,part)=>distance+part.slice(1).reduce((m,b,i)=>m+length(part[i]!,b),0),0),
 planAreaM2:surveyed.reduce((acc,p)=>acc+area(p.polygon),0),sidewalks:null,
});
/** Emit the same global surveyed route for a complete preview or a single
 * streamed 96 m cell. No assets, parcel builders, terrain or river inferred.
 * @param s Destination survey buffer. @param cell Optional game owner.
 * @returns Drawn surface area in square metres; zero for other cells. */
export function drawSouthMulyankaTrack(s:Survey,cell?:string):number{
 let total=0;
 const at=([x,z]:XZ):XYZ=>[x,.025,z];
 for(const [key,parts] of cells){
  if(cell!==undefined&&key!==cell)continue;
  for(const p of parts){
   total+=area(p.polygon);
   const id="kondratovo.expansion.southMulyanka."+p.source+"."+key;
   for(let i=2;i<p.polygon.length;i++)
    s.tri(id,"sourceTrackLayout","vergeDirtTread",at(p.polygon[0]!),at(p.polygon[i-1]!),at(p.polygon[i]!),up);
  }
 }
 return total;
}
