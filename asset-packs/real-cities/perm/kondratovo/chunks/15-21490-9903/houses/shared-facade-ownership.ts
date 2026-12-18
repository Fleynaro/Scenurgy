import type {XZ} from "../../../../../construction/observed-model";

export type WallRect=readonly [left:number,right:number,bottom:number,top:number];
export type FacadeCover=Readonly<{lo:number;hi:number;top:number}>;
type Part=Readonly<{id:string;rings:readonly (readonly XZ[])[];height:number}>;
type Edge={owner:number;key:string;a:XZ;b:XZ;n:XZ;t:XZ;length:number};
const edgeLengthEpsilon=.002;
const planarArea=(r:readonly XZ[])=>r.reduce((s,a,i)=>{
 const b=r[(i+1)%r.length]!;
 return s+a[0]*b[1]-a[1]*b[0];
},0)*.5;
const planArea=(rings:Part["rings"])=>rings.reduce((s,r,i)=>s+(i?-1:1)*Math.abs(planarArea(r)),0);
export const facadeKey=(partId:string,ring:number,edge:number)=>partId+"."+ring+"."+edge;

/** Independently mapped parts of an address can place the exact same exterior
 * on top of one another. Retain the larger host's wall on the shared plane,
 * then let every other part fill its genuinely exposed upper/side region.
 * Compare positions, not elevations, when choosing the host so its windows
 * and lower wall remain stable when switching between height editions. */
export function sharedFacadeCovers(parts:readonly Part[]):ReadonlyMap<string,readonly FacadeCover[]>{
 const sizes=parts.map(p=>planArea(p.rings));
 const edges:Edge[]=parts.flatMap((p,owner)=>p.rings.flatMap((r,ri)=>{
  const winding=Math.sign(planarArea(r))*(ri?-1:1);
  return r.flatMap((a,i)=>{
   const b=r[(i+1)%r.length]!,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
   if(length<=edgeLengthEpsilon)return [];
   const t:XZ=[dx/length,dz/length],n:XZ=[winding*t[1],-winding*t[0]];
   return [{owner,key:facadeKey(p.id,ri,i),a,b,t,n,length}];
  });
 }));
 const result=new Map<string,FacadeCover[]>();
 for(const owned of edges)for(const candidate of edges){
  if(owned.owner===candidate.owner)continue;
  const areaDifference=sizes[candidate.owner]!-sizes[owned.owner]!;
  if(areaDifference<-.00001||Math.abs(areaDifference)<=.00001&&parts[candidate.owner]!.id>=parts[owned.owner]!.id)continue;
  if(owned.n[0]*candidate.n[0]+owned.n[1]*candidate.n[1]<.999999)continue;
  const project=(p:XZ,direction:XZ)=>(p[0]-owned.a[0])*direction[0]+(p[1]-owned.a[1])*direction[1];
  // Do not swallow recessed adjacent bays or close but different wall planes.
  if(Math.max(Math.abs(project(candidate.a,owned.n)),Math.abs(project(candidate.b,owned.n)))>edgeLengthEpsilon)continue;
  const u=project(candidate.a,owned.t),v=project(candidate.b,owned.t);
  const lo=Math.max(0,Math.min(u,v)),hi=Math.min(owned.length,Math.max(u,v));
  const top=parts[candidate.owner]!.height;
  if(hi-lo<=edgeLengthEpsilon||top<=0)continue;
  const cover={lo,hi,top};
  const list=result.get(owned.key);
  if(list)list.push(cover);else result.set(owned.key,[cover]);
 }
 return result;
}

export const facadePointCovered=(covers:readonly FacadeCover[],u:number,y:number):boolean=>
 y>=0&&covers.some(c=>u>=c.lo&&u<=c.hi&&y<c.top);

/** Intersect a facade layer with the complement of the ownership covers.
 * A wall covered up to the neighbour's eave can still be a visible upper
 * wall; arch/lintel trays and true appendages are not flattened into it. */
export function visibleWallRects([left,right,bottom,top]:WallRect,covers:readonly FacadeCover[]):readonly WallRect[]{
 const active=covers.filter(c=>c.lo<right&&c.hi>left&&c.top>bottom&&top>0);
 if(!active.length)return [[left,right,bottom,top]];
 const cuts=[...new Set([left,right,...active.flatMap(c=>[Math.max(left,c.lo),Math.min(right,c.hi)])])].sort((a,b)=>a-b);
 const visible:WallRect[]=[];
 for(let i=1;i<cuts.length;i++){
  const a=cuts[i-1]!,b=cuts[i]!,u=(a+b)/2;
  if(b-a<1e-6)continue;
  const depth=Math.max(0,...active.filter(c=>c.lo<=u&&u<=c.hi).map(c=>c.top));
  if(depth===0){visible.push([a,b,bottom,top]);continue;}
  if(bottom<0)visible.push([a,b,bottom,0]);
  const shellBase=Math.max(bottom,depth);
  if(top-shellBase>1e-6)visible.push([a,b,shellBase,top]);
 }
 return visible;
}
