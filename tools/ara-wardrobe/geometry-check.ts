import { applyPose, composePoses, type AssetRig, type GalleryMesh, type LocalPose } from "@scenurgy/asset-sdk";

/** Actual indexed points in bind or sampled motion, never a surrogate AABB. */
export type Point = readonly [number, number, number];
type Face = { a: Point; b: Point; c: Point; n: Point; center: Point; lo: Point; hi: Point };
type Node = { low: Point; high: Point; faces?: readonly Face[]; left?: Node; right?: Node };
type Hit = { distance: number; alignment: number };
const axes=[0,1,2] as const;
const sub=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(p:Point,k:number):Point=>[p[0]*k,p[1]*k,p[2]*k];
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Point,b:Point):Point=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const read=(m:GalleryMesh,i:number):Point=>[m.positions[3*i]??NaN,m.positions[3*i+1]??NaN,m.positions[3*i+2]??NaN];
const triple=(f:(i:0|1|2)=>number):Point=>[f(0),f(1),f(2)];

export function posed(rig:AssetRig,frame:{positions:readonly Point[];rotations:readonly LocalPose["rotation"][]}) {
  const out:LocalPose[]=[];
  for(const [i,joint] of rig.joints.entries()){
    const position=frame.positions[i],q=frame.rotations[i],parent=out[joint.parent];
    if(!position||!q)throw Error("Incomplete wardrobe pose");
    out.push({position,rotation:parent?composePoses(parent,{position:[0,0,0],rotation:q}).rotation:q});
  }
  return out;
}

/** Reuse the exact same linear blend skinning as the viewer. Only actually
 * indexed positions are needed for physical clearance witnesses. */
export function deform(mesh:GalleryMesh, rig:AssetRig, frame:readonly LocalPose[]):GalleryMesh {
  const skin=mesh.skin,positions=mesh.positions.slice();
  if(!skin)throw Error("Unskinned diagnostic target "+mesh.part);
  for(const v of new Set(mesh.indices)){
    const base=read(mesh,v);
    const result:[number,number,number]=[0,0,0];
    for(let k=v*4;k<v*4+4;k++){
      const w=skin.weights[k]??0,i=skin.indices[k]??-1;
      if(!w)continue;
      const rest=rig.joints[i]?.at,pose=frame[i];
      if(!rest||!pose)throw Error("Unknown diagnostic skin influence");
      const p=applyPose(sub(base,rest),pose);
      for(const d of axes)result[d]+=w*p[d];
    }
    positions.set(result,3*v);
  }
  return {...mesh,positions};
}

export function faces(draws:readonly GalleryMesh[]):Face[]{
  const out:Face[]=[];
  for(const m of draws)for(let i=0;i<m.indices.length;i+=3){
    const a=read(m,m.indices[i]??-1),b=read(m,m.indices[i+1]??-1),c=read(m,m.indices[i+2]??-1);
    const crossProduct=cross(sub(b,a),sub(c,a)),length=Math.hypot(...crossProduct);
    if(!Number.isFinite(length))throw Error("Nonfinite garment triangle");
    // Animation can make isolated faces momentarily coplanar. Count
    // them as zero measure; the snapshot still retains its original IDs.
    if(length<1e-10)continue;
    out.push({a,b,c,n:mul(crossProduct,1/length),
      center:triple(i=>(a[i]+b[i]+c[i])/3),
      lo:triple(i=>Math.min(a[i],b[i],c[i])),hi:triple(i=>Math.max(a[i],b[i],c[i]))});
  }
  return out;
}

function tree(faces:Face[]):Node{
  const low:[number,number,number]=[Infinity,Infinity,Infinity];
  const high:[number,number,number]=[-Infinity,-Infinity,-Infinity];
  for(const f of faces)for(const i of axes){low[i]=Math.min(low[i],f.lo[i]);high[i]=Math.max(high[i],f.hi[i]);}
  if(faces.length<=12)return {low,high,faces};
  const [x,y,z]=sub(high,low),axis=x>=y&&x>=z?0:y>=z?1:2;
  faces.sort((a,b)=>a.center[axis]-b.center[axis]);
  const mid=faces.length>>>1;
  return {low,high,left:tree(faces.slice(0,mid)),right:tree(faces.slice(mid))};
}

function visit(n:Node,p:Point,d:Point,limit:number){
  let lo=0,hi=limit;
  for(const i of axes){
    if(Math.abs(d[i])<1e-10){
      if(p[i]<n.low[i] || p[i]>n.high[i])return false;
      continue;
    }
    const a=(n.low[i]-p[i])/d[i],b=(n.high[i]-p[i])/d[i];
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
    if(lo>hi)return false;
  }
  return true;
}

/** Index+ray witness, with authored winding rather than nearest vertex.
 * Ray length is finite and queries never retain or modify an outfit mesh. */
export function rayIndex(input: readonly Face[]) {
  const root=tree([...input]);
  return (p:Point,d:Point,normal:Point,limit:number,angle=0.36):Hit|undefined=>{
    let found:Hit|undefined;
    function walk(n:Node){
      if(!visit(n,p,d,found?.distance??limit))return;
      if(n.left&&n.right){walk(n.left);walk(n.right);return;}
      for(const tri of n.faces??[]){
        const alignment=dot(normal,tri.n);
        if(alignment<angle)continue;
        const e=sub(tri.b,tri.a),f=sub(tri.c,tri.a),h=cross(d,f),det=dot(e,h);
        if(Math.abs(det)<1e-10)continue;
        const q=sub(p,tri.a),u=dot(q,h)/det;
        if(u< -1e-7 || u>1+1e-7)continue;
        const s=cross(q,e),v=dot(d,s)/det,t=dot(f,s)/det;
        if(v>=-1e-7 && u+v<=1+1e-7 && t>=0.00005 && t<=(found?.distance??limit))
          found={distance:t,alignment};
      }
    }
    walk(root);
    return found;
  };
}

export function take(input:readonly Face[], budget:number){
  const count=Math.min(input.length,budget);
  const result:Face[]=[];
  for(let i=0;i<count;i++){
    const row=input[Math.floor((i+0.5)*input.length/count)];
    if(row)result.push(row);
  }
  return result;
}

/** Measure local signed overlap from both windings. Positive is a
 * surface inside the receiver's outward shell; negative is clearance.
 * The reverse cast distinguishes nearby legitimate openings/skin
 * edges from a coherent wrong-side patch. Report unmatched samples
 * explicitly. Do not silently classify an open boundary as collision. */
export function overlap(
  sample:readonly Face[], cast:ReturnType<typeof rayIndex>, range:number, allow:number, direction: 1|-1,
){
  let behind=0, ahead=0, violations=0, deepest=0, totalDepth=0;
  const findings: { at: Point; normal: Point; depth: number }[] = [];
  for(const f of sample){
    const front=cast(f.center,f.n,f.n,range),back=cast(f.center,mul(f.n,-1),f.n,range);
    if(!front&&!back)continue;
    const choseFront=(front?.distance??Infinity)<(back?.distance??Infinity);
    if(choseFront)ahead++;else behind++;
    const witness=choseFront?front:back;
    if(!witness)continue;
    if((choseFront?1:-1)!==direction || witness.distance<=allow)continue;
    violations++;
    findings.push({ at:f.center, normal:f.n, depth:witness.distance });
    deepest=Math.max(deepest,witness.distance);
    totalDepth+=witness.distance;
  }
  return {checked:sample.length, ahead,behind,unmatched:sample.length-ahead-behind,
    violations,deepest,mean:totalDepth/Math.max(1,violations),findings};
}

export function parts(meshes:readonly GalleryMesh[], owners:ReadonlySet<string>) {
  return meshes.flatMap(m=>{
    if(!m.surfaces)return owners.has(m.part)?[m]:[];
    return m.surfaces.filter(s=>owners.has(s.part)).map(s=>({
      ...m,indices:m.indices.subarray(s.firstIndex,s.firstIndex+s.indexCount),
    }));
  });
}

function boundsTouch(a:Face, b:{low:Point;high:Point}){
  return axes.every(i=>a.lo[i]<b.high[i]+1e-6&&a.hi[i]>b.low[i]-1e-6);
}

/** A finite indexed edge crosses the interior of the receiver triangle.
 * Parallel/grazing or open-rim adjacency is not a physical penetration. */
function edgeHit(a:Point,b:Point,f:Face):Point|undefined{
  const d=sub(b,a);
  const start=dot(sub(a,f.a),f.n),end=dot(sub(b,f.a),f.n);
  if(start*end>=0||Math.abs(start-end)<0.00018)return;
  const t=start/(start-end);
  if(!(t>0.0001&&t<0.9999))return;
  const p=triple(i=>a[i]+d[i]*t);
  const u=sub(f.b,f.a),v=sub(f.c,f.a),s=sub(p,f.a);
  const uu=dot(u,u),uv=dot(u,v),vv=dot(v,v),us=dot(u,s),vs=dot(v,s);
  const det=uu*vv-uv*uv;
  if(!(det>1e-14))return;
  const x=(us*vv-vs*uv)/det,y=(vs*uu-us*uv)/det;
  return x>1e-5&&y>1e-5&&x+y<1-1e-5?p:undefined;
}

/** Finds actual surface crossing on either triangle's finite edges.
 * This is the corroborating evidence absent from a normal-ray distance:
 * through an open collar a ray may reach the FAR sleeve 40+ mm away
 * while neither finite surface crosses the exposed skin at that point.
 * Return real crossing coordinates for local attribution in the test. */
export function crossings(input:readonly Face[], receiver:readonly Face[]){
  if(!input.length||!receiver.length)return [] as Point[];
  const root=tree([...receiver]), found:Point[]=[];
  for(const a of input){
    function descend(node:Node){
      if(!boundsTouch(a,node))return;
      if(node.left&&node.right){descend(node.left);descend(node.right);return;}
      for(const b of node.faces??[]){
        if(!boundsTouch(a,{low:b.lo,high:b.hi}))continue;
        for(const [p,q] of [[a.a,a.b],[a.b,a.c],[a.c,a.a]] as const){
          const hit=edgeHit(p,q,b);
          if(hit)found.push(hit);
        }
        for(const [p,q] of [[b.a,b.b],[b.b,b.c],[b.c,b.a]] as const){
          const hit=edgeHit(p,q,a);
          if(hit)found.push(hit);
        }
      }
    }
    descend(root);
  }
  return found;
}

/** A signed clearance outlier is actionable only when its own anatomical
 * neighborhood actually intersects, never due to another joint's defect. */
export function nearCrossing(points:readonly Point[], p:Point, width:number){
  const w=width*width;
  return points.some(q=>{const d=sub(p,q);return dot(d,d)<w;});
}

function closestTriangle(p:Point,f:Face):Point{
  const u=sub(f.b,f.a),v=sub(f.c,f.a),s=sub(p,f.a);
  const uu=dot(u,u),uv=dot(u,v),vv=dot(v,v),us=dot(u,s),vs=dot(v,s),det=uu*vv-uv*uv;
  if(det>1e-14){
    const x=(us*vv-vs*uv)/det,y=(vs*uu-us*uv)/det;
    if(x>=0&&y>=0&&x+y<=1)return triple(i=>f.a[i]+x*u[i]+y*v[i]);
  }
  let q=f.a, best=Infinity;
  for(const [a,b] of [[f.a,f.b],[f.b,f.c],[f.c,f.a]] as const){
    const d=sub(b,a),ll=dot(d,d);
    const t=ll>0?Math.max(0,Math.min(1,dot(sub(p,a),d)/ll)):0;
    const at=triple(i=>a[i]+t*d[i]),dst=sub(at,p);
    const dist=dot(dst,dst);
    if(dist<best){best=dist;q=at;}
  }
  return q;
}

/** Returns the closest oriented point, not the distance along an oblique
 * ray. Keep the measured triangle, signed side and nearest contact. */
export function nearestIndex(input:readonly Face[]){
  const root=tree([...input]);
  const box=(p:Point,n:Node)=>axes.reduce<number>((sum,i)=>sum+Math.max(0,n.low[i]-p[i],p[i]-n.high[i])**2,0);
  return (p:Point,n:Point,limit:number)=>{
    let best=limit*limit, found: { point:Point; signed:number; distance:number }|undefined;
    const descend=(node:Node)=>{
      if(box(p,node)>best)return;
      if(node.left&&node.right){
        const [a,b]=box(p,node.left)<=box(p,node.right)?[node.left,node.right]:[node.right,node.left];
        descend(a);descend(b);return;
      }
      for(const f of node.faces??[]){
        if(dot(n,f.n)<0.36||box(p,{low:f.lo,high:f.hi})>best)continue;
        const q=closestTriangle(p,f),delta=sub(p,q),d=dot(delta,delta);
        if(d>=best)continue;
        best=d;
        found={point:q,signed:dot(delta,f.n),distance:Math.sqrt(d)};
      }
    };
    descend(root);
    return found;
  };
}
