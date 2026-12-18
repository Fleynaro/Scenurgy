import type {XZ,XYZ} from "../../../construction/observed-model";
import type {ArchivePart,Shape} from "../area/types";
import type {VerifiedSource} from "./observed-frontage";

/** Affine surface y = coefficients · [east,north,1], in metres. A section
 * samples the lower envelope of its cap planes (the actual roof ridges). */
export type Plane=readonly [eastSlope:number,northSlope:number,originHeightM:number];
type Step={readonly axis:XZ;readonly offsetM:number;readonly upper:readonly Plane[];readonly lower:readonly Plane[]};
const PLAN_TOL=1e-7;
const field=(f:Plane,[x,z]:XZ)=>f[0]*x+f[1]*z+f[2];
const metres=([x,z]:XZ):XZ=>[x/100,z/100];
const dot=(p:XZ,a:XZ)=>p[0]*a[0]+p[1]*a[1];
const vsub=(a:Plane,b:Plane):Plane=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mix=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const height=(cap:readonly Plane[],p:XZ)=>Math.min(...cap.map(f=>field(f,p)));
const withY=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];

function clipping(poly:readonly XZ[],axis:Plane){
 const out:XZ[]=[];
 for(const [i,a] of poly.entries()){
  const b=poly[(i+1)%poly.length]!,d=field(axis,a),e=field(axis,b);
  if(d>=-PLAN_TOL)out.push(a);
  if(d*e< -PLAN_TOL*PLAN_TOL)out.push(mix(a,b,d/(d-e)));
 }
 return out;
}
function triangulation(shape:Shape,rings:readonly (readonly XZ[])[]){
 const vertices=[...rings.flat(),...(shape.extra??[]).map(metres)],tris:XZ[][]=[];
 for(let i=0;i<shape.roof.length;i+=3)tris.push(shape.roof.slice(i,i+3).map(j=>vertices[j]!));
 return tris;
}
/** Roof slope and discontinuous eaves are clipped to the same exact source XZ.
 * At a marked storey step, the two independent cap sections also close their
 * interior vertical join. Only roof Y and wall finish are photographic. */
export function piecewiseObservedRoof(part:ArchivePart,eaveM:number,planes:readonly Plane[]|Step):NonNullable<VerifiedSource["pitched"]>{
 if(part.polys.length!==1)throw new Error("Reviewed roof requires a separately identified single polygon: "+part.id);
 const p=part.polys[0]!,rings=p.rings.map(r=>r.map(metres)),outer=rings[0]!;
 const source=triangulation(p,rings),step="offsetM" in planes?planes:undefined;
 const cuts=step?[step.axis[0],step.axis[1],-step.offsetM] as const:undefined;
 const runs:{cap:readonly Plane[];clip?:Plane}[]=step&&cuts?[
  {cap:step.upper,clip:cuts},{cap:step.lower,clip:[-cuts[0],-cuts[1],-cuts[2]]},
 ]:[{cap:planes as readonly Plane[]}];
 const triangles:XYZ[][]=[],risers:{points:readonly [XYZ,XYZ,XYZ,XYZ];outward:XYZ}[]=[];
 for(const {clip,cap} of runs){
  for(const face of source){
   const polygon=clip?clipping(face,clip):face;
   for(const [i,plane] of cap.entries()){
    // A plane owns only the polygon where no other cap plane is lower.
    // This reconstructs analytical hips and ridge breaks without rebuilding
    // or approximating the archive triangulation's horizontal outline.
    let fragment=polygon;
    for(const [j,other] of cap.entries())if(j!==i)fragment=clipping(fragment,vsub(other,plane));
    const v=fragment.map(q=>withY(q,field(plane,q)));
    for(let i=2;i<v.length;i++)triangles.push([v[0]!,v[i-1]!,v[i]!]);
   }
  }
 }
 const borders=outer.map((a,i)=>{
  const b=outer[(i+1)%outer.length]!;
  const stops:number[]=[0,1];
  function splitAt(f:Plane){
   const x=field(f,a),y=field(f,b);
   if(x*y< -PLAN_TOL*PLAN_TOL)stops.push(x/(x-y));
  }
  if(cuts)splitAt(cuts);
  for(const {cap} of runs)for(let i=0;i<cap.length;i++)for(let j=i+1;j<cap.length;j++)splitAt(vsub(cap[j]!,cap[i]!));
  const xs=stops.sort((a,b)=>a-b).filter((t,i,l)=>!i||t-l[i-1]!>PLAN_TOL);
  return xs.flatMap((u,i)=>{
   const v=xs[i+1];if(v===undefined)return [];
   const chosen=(cuts&&field(cuts,mix(a,b,(u+v)/2))<0?runs[1]:runs[0])!.cap;
   const x=mix(a,b,u),y=mix(a,b,v);
   return [withY(x,height(chosen,x)),withY(y,height(chosen,y))];
  });
 });
 if(step&&cuts){
  for(const tri of source){
   // A registered step may coincide with an old triangulation edge. In
   // that case the positive half owns its closure, not both incident
   // faces; emitting from the boundary-only lower face doubles the riser.
   if(!tri.some(q=>field(cuts,q)>PLAN_TOL))continue;
   const left=clipping(tri,cuts).filter(q=>Math.abs(field(cuts,q))<PLAN_TOL);
   if(left.length<2)continue;
   const [a,b]=left;
   if(!a||!b||Math.hypot(a[0]-b[0],a[1]-b[1])<PLAN_TOL)continue;
   const breaks=[0,1];
   for(const cap of [step.lower,step.upper])for(let i=0;i<cap.length;i++)for(let j=i+1;j<cap.length;j++){
    const f=vsub(cap[j]!,cap[i]!),x=field(f,a),y=field(f,b);
    if(x*y< -PLAN_TOL*PLAN_TOL)breaks.push(x/(x-y));
   }
   const xs=breaks.sort((a,b)=>a-b).filter((t,i,l)=>!i||t-l[i-1]!>PLAN_TOL);
   // The up-step may be broken into triangles by the historical footprint
   // recipe; close each matching segment once. This keeps the high roof
   // distinct from the low porch even at Far without a floating peak.
   for(let i=1;i<xs.length;i++){
    const u=mix(a,b,xs[i-1]!),v=mix(a,b,xs[i]!);
    risers.push({points:[withY(u,height(step.lower,u)),withY(v,height(step.lower,v)),
     withY(v,height(step.upper,v)),withY(u,height(step.upper,u))],outward:[-step.axis[0],0,-step.axis[1]]});
   }
  }
 }
 return {part:part.id,eaveM,triangles,borders,risers};
}
/** Oriented clipped hip. A positive end shoulder makes the observed clipped
 * gable instead of a full hip: width of the end wall visibly reaches higher. */
export function hipPlanes(points:readonly XZ[],widthAxis:XZ,eaveM:number,ridgeM:number,runM:number,endShoulder=0,
 sector?:{axis:XZ;offsetM:number}):readonly Plane[]{
 const long:XZ=[-widthAxis[1],widthAxis[0]];
 const data=sector?clipping(points,[sector.axis[0],sector.axis[1],-sector.offsetM]):points;
 if(!data.length)throw Error("Measured hip cannot be entirely outside its owner");
 const width=data.map(x=>dot(x,widthAxis)),span=data.map(x=>dot(x,long));
 const wl=Math.min(...width),wh=Math.max(...width),sl=Math.min(...span),sh=Math.max(...span);
 const h=ridgeM-eaveM,w=h/((wh-wl)*.5),s=h*(1-endShoulder)/Math.min(runM,(sh-sl)*.48);
 return [[widthAxis[0]*w,widthAxis[1]*w,eaveM-w*wl],[-widthAxis[0]*w,-widthAxis[1]*w,eaveM+w*wh],
  [long[0]*s,long[1]*s,eaveM+h*endShoulder-s*sl],[-long[0]*s,-long[1]*s,eaveM+h*endShoulder+s*sh]];
}
