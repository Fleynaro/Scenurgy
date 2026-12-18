import type {XZ,XYZ} from "../../../../../construction/observed-model";
import type {ArchivePart} from "../../../area/types";
import type {VerifiedSource} from "../../../construction/observed-frontage";

type Plane=readonly [riseAcross:number,riseInward:number,interceptM:number];
type Panel={polygon:readonly XZ[];plane:Plane};
const tolerance=1e-8;
export const northEave=5.34;
export const northGableCentres=[3.84,11.87] as const;
const level:Plane=[0,0,northEave];
const endCaps:readonly (readonly Plane[])[]=[
 // Two measured street gables, not a row of clones. One ridge is 11 cm
 // higher, and the eastern ridge has a slightly longer pitch on its right.
 [[.69,0,8.05-.69*northGableCentres[0]],[-.67,0,8.05+.67*northGableCentres[0]],[0,-.55,11.92]],
 [[.68,0,7.94-.68*northGableCentres[1]],[-.62,0,7.94+.62*northGableCentres[1]],[0,-.55,11.55]],
 // Higher transverse gable. The north limiter joins the low zinc faces
 // behind the side-by-side fronts. The distal return is provisional;
 // it does not duplicate the observed west gable on the unseen side.
 [[0,.82,7.24-.82*5.67],[0,-.80,7.24+.80*15.20],[0,1.14,5.34-1.14*3.18],[-.83,0,18.48]],
];

const at=([u,v,y]:Plane,p:XZ)=>u*p[0]+v*p[1]+y;
const difference=(a:Plane,b:Plane):Plane=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** Intersect a convex archived roof fragment with an affine half-plane.
 * @param polygon Vertices in the north facade's metre-space frame.
 * @param plane Positive half-space is retained; the shared cut is closed.
 * @returns A convex polygon in original winding or an empty list. */
function clip(polygon:readonly XZ[],plane:Plane){
 const out:XZ[]=[];
 for(const [i,p] of polygon.entries()){
  const q=polygon[(i+1)%polygon.length]!,a=at(plane,p),b=at(plane,q);
  if(a>=-tolerance)out.push(p);
  if((a< -tolerance&&b>tolerance)||(b< -tolerance&&a>tolerance))
   out.push(blend(p,q,a/(a-b)));
 }
 return out;
}

/** Replace the flat comparative cap with the upper envelope of three gables.
 * @param part The one whole main part with the exact archived triangulation
 * and its exterior edge 2 directed across the observed north facade.
 * @returns Non-overlapping roof planes and physically meeting wall profiles.
 * No roof plane or fascia moves any source ground X/Z point. */
export function photographedSouthOneRoof(part:ArchivePart):NonNullable<VerifiedSource["pitched"]>{
 const shape=part.polys[0],ring=shape?.rings[0];
 if(part.polys.length!==1||shape?.rings.length!==1||ring?.length!==8)
  throw new Error("The layered South One roof requires its original eight-edge source outline");
 const [px,pz]=ring[2]!,[qx,qz]=ring[3]!,len=Math.hypot(qx-px,qz-pz);
 if(len<1400||len>1800)throw new Error("Unexpected north frontage scale");
 const tangent:XZ=[(qx-px)/len,(qz-pz)/len],inward:XZ=[tangent[1],-tangent[0]];
 const local=([x,z]:XZ):XZ=>[
  ((x-px)*tangent[0]+(z-pz)*tangent[1])/100,
  ((x-px)*inward[0]+(z-pz)*inward[1])/100,
 ];
 const world=([u,v]:XZ,y:number):XYZ=>[
  px/100+u*tangent[0]+v*inward[0],y,pz/100+u*tangent[1]+v*inward[1],
 ];
 const ring2=ring.map(local),verts=[...ring2,...(shape.extra??[]).map(local)];
 const triangles:XYZ[][]=[],all=[level,...endCaps.flat()];
 for(let i=0;i<shape.roof.length;i+=3){
  let faces:Panel[]=[{polygon:shape.roof.slice(i,i+3).map(k=>verts[k]!),plane:level}];
  for(const cap of endCaps){
   const next:Panel[]=[];
   for(const f of faces){
    let rest=f.polygon;
    // Keep the first below-cap fragment and remove it from later tests:
    // this disjoint partition avoids a triple layer at the valley ties.
    for(const c of cap){
     const under=clip(rest,difference(f.plane,c));
     if(under.length>=3)next.push({polygon:under,plane:f.plane});
     rest=clip(rest,difference(c,f.plane));
    }
    for(const p of cap){
     let winner=rest;
     for(const q of cap)if(p!==q)winner=clip(winner,difference(q,p));
     if(winner.length>=3)next.push({polygon:winner,plane:p});
    }
   }
   faces=next;
  }
  for(const {plane,polygon} of faces){
   const points=polygon.map(p=>world(p,at(plane,p)));
   for(let j=2;j<points.length;j++)triangles.push([points[0]!,points[j-1]!,points[j]!]);
  }
 }
 const y=(p:XZ)=>Math.max(northEave,...endCaps.map(run=>Math.min(...run.map(g=>at(g,p)))));
 const borders=ring2.map((a,i)=>{
  const b=ring2[(i+1)%ring2.length]!,splits=[0,1];
  // Every envelope corner is an equality between two planes on the edge.
  for(const [j,g] of all.entries())for(const h of all.slice(j+1)){
   const f=difference(g,h),x=at(f,a),z=at(f,b);
   if(x*z< -tolerance*tolerance)splits.push(x/(x-z));
  }
  const p=splits.sort((u,v)=>u-v).filter((u,j,list)=>!j||u-list[j-1]!>tolerance).map(u=>blend(a,b,u));
  return p.filter((q,j)=>{
   const prev=p[j-1],next=p[j+1];
   if(!prev||!next)return true;
   const t=Math.hypot(q[0]-prev[0],q[1]-prev[1])/Math.hypot(next[0]-prev[0],next[1]-prev[1]);
   return Math.abs(y(q)-(y(prev)+(y(next)-y(prev))*t))>.00001;
  }).map(q=>world(q,y(q)));
 });
 return {part:part.id,eaveM:northEave,triangles,borders};
}
