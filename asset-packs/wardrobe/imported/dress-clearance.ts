import type { GalleryMesh, WearableFitContext } from "@scenurgy/asset-sdk";

type P = readonly [number, number, number];
type Lane = { j: number; w: number };
type Vtx = { point: P; skin: readonly Lane[] };
type Tri = {
  readonly v: readonly [Vtx, Vtx, Vtx];
  readonly n: P;
  readonly side: -1 | 0 | 1;
};
const xyz = [0, 1, 2] as const;
const sub = (a: P, b: P): P => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const add = (a: P, b: P, t: number): P => [a[0]+b[0]*t, a[1]+b[1]*t, a[2]+b[2]*t];
const dot = (a: P, b: P) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: P, b: P): P => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
function unit(a: P): P | undefined {
  const length = Math.hypot(...a);
  return length > 1e-10 ? [a[0]/length,a[1]/length,a[2]/length] : undefined;
}
function smooth(a: number, b: number, t: number) {
  const x = Math.max(0,Math.min(1,(t-a)/(b-a)));
  return x*x*(3-2*x);
}
function at<T>(items: ArrayLike<T>, index: number): T {
  const value = items[index];
  if (value === undefined) throw Error("Incomplete Ara dress contact topology");
  return value;
}

/** Spatial index of exactly the admitted skin faces. The bin touches every
 * short ray within its bounded query radius; no nearest mesh by AABB alone. */
function index(groups: readonly {side: Tri["side"]; meshes: readonly GalleryMesh[]}[], cell: number) {
  const bins = new Map<string,Tri[]>();
  const coord = (v: number) => Math.floor(v/cell);
  const name = (i: number,j: number,k: number) => i+"/"+j+"/"+k;
  for (const {side, meshes} of groups) for (const m of meshes) {
    const cache = new Map<number, Vtx>();
    function vertex(i: number) {
      const found = cache.get(i);
      if (found) return found;
      const point: P = [at(m.positions,i*3),at(m.positions,i*3+1),at(m.positions,i*3+2)];
      const skin: Lane[] = [];
      if (m.skin) for (let k=0;k<4;k++) {
        const w=at(m.skin.weights,i*4+k);
        if(w>0)skin.push({j:at(m.skin.indices,i*4+k),w});
      }
      const value={point,skin};cache.set(i,value); return value;
    }
    for (let i=0;i<m.indices.length;i+=3) {
      const v=[vertex(at(m.indices,i)),vertex(at(m.indices,i+1)),vertex(at(m.indices,i+2))] as const;
      const n=unit(cross(sub(v[1].point,v[0].point),sub(v[2].point,v[0].point)));
      if(!n)continue;
      const lo=xyz.map(d=>coord(Math.min(...v.map(a=>a.point[d]))));
      const hi=xyz.map(d=>coord(Math.max(...v.map(a=>a.point[d]))));
      const t={v,n,side};
      for(let a=at(lo,0);a<=at(hi,0);a++) for(let b=at(lo,1);b<=at(hi,1);b++)
        for(let c=at(lo,2);c<=at(hi,2);c++){
          const key=name(a,b,c), slot=bins.get(key);
          if(slot)slot.push(t);else bins.set(key,[t]);
        }
    }
  }
  function ray(o:P,d:P,reach:number,sign:Tri["side"]) {
    const a=add(o,d,-reach),b=add(o,d,reach);
    const lo=xyz.map(k=>coord(Math.min(a[k],b[k]))),hi=xyz.map(k=>coord(Math.max(a[k],b[k])));
    let output: {t:number; skin:Lane[]} | undefined;
    const checked = new Set<Tri>();
    for(let ix=at(lo,0);ix<=at(hi,0);ix++)for(let iy=at(lo,1);iy<=at(hi,1);iy++)
      for(let iz=at(lo,2);iz<=at(hi,2);iz++) for(const tri of bins.get(name(ix,iy,iz))??[]){
        if(checked.has(tri)||(sign!==0&&tri.side!==sign))continue;
        checked.add(tri);
        const den=dot(tri.n,d);
        if(den<0.32)continue;
        const first=tri.v[0].point;
        const t=dot(tri.n,sub(first,o))/den;
        if(Math.abs(t)>reach||(output&&Math.abs(output.t)<=Math.abs(t)))continue;
        const q=add(o,d,t),x=sub(tri.v[1].point,first),y=sub(tri.v[2].point,first),w=sub(q,first);
        const xx=dot(x,x),xy=dot(x,y),yy=dot(y,y),denom=xx*yy-xy*xy;
        if(denom<1e-16)continue;
        const u=(yy*dot(w,x)-xy*dot(w,y))/denom, v=(xx*dot(w,y)-xy*dot(w,x))/denom;
        // An adjacent float triangle is allowed on its common edge, but
        // never extrapolate a surface across a collar or inter-leg gap.
        if(u < -1e-5 || v < -1e-5 || u+v > 1+1e-5)continue;
        const weights=[Math.max(0,1-u-v),Math.max(0,u),Math.max(0,v)];
        const skin=tri.v.flatMap(({skin},k)=>skin.map(({j,w})=>({j,w:w*at(weights,k)})));
        output={t,skin};
      }
    return output;
  }
  function closest(o:P,d:P,r:number) {
    const lo=xyz.map(k=>coord(o[k]-r)),hi=xyz.map(k=>coord(o[k]+r));
    const checked=new Set<Tri>();
    let best=r*r, found:{signed:number; n:P}|undefined;
    for(let ix=at(lo,0);ix<=at(hi,0);ix++)for(let iy=at(lo,1);iy<=at(hi,1);iy++)
      for(let iz=at(lo,2);iz<=at(hi,2);iz++)for(const tri of bins.get(name(ix,iy,iz))??[]){
        if(checked.has(tri))continue;
        checked.add(tri);
        if(dot(tri.n,d)<.36)continue;
        const [a,b,c]=tri.v.map(x=>x.point);
        if(!a||!b||!c)throw Error("Incomplete shoulder contact triangle");
        const x=sub(b,a),y=sub(c,a),w=sub(o,a);
        const xx=dot(x,x),xy=dot(x,y),yy=dot(y,y),wx=dot(w,x),wy=dot(w,y);
        const denom=xx*yy-xy*xy;
        if(denom<1e-16)continue;
        const u=(yy*wx-xy*wy)/denom,v=(xx*wy-xy*wx)/denom;
        const candidates:P[]=[];
        if(u>=0&&v>=0&&u+v<=1)candidates.push(add(add(a,x,u),y,v));
        else for(const [p,q] of [[a,b],[b,c],[c,a]] as const){
          const e=sub(q,p),length=dot(e,e);
          if(length>0)candidates.push(add(p,e,Math.max(0,Math.min(1,dot(sub(o,p),e)/length))));
        }
        for(const q of candidates){
          const delta=sub(o,q),dist=dot(delta,delta);
          if(dist<best){best=dist;found={signed:dot(delta,tri.n),n:tri.n};}
        }
      }
    return found;
  }
  return Object.assign(ray,{closest});
}

function blend(original: readonly Lane[], other: readonly Lane[], share: number) {
  if(!other.length||share<=0) return;
  const result=new Map<number,number>();
  function addScaled(lanes: readonly Lane[], scale:number) {
    for (const {j,w} of lanes) result.set(j,(result.get(j)??0)+w*scale);
  }
  addScaled(original,1-share);addScaled(other,share);
  const rows=[...result].filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,4);
  const total=rows.reduce((n,[,w])=>n+w,0);
  return rows.map(([j,w])=>({j,w:w/total}));
}

/** Local adjustment of the same original mesh, only around actual strap
 * and lower-hem contacts. Original vertex IDs, face topology, neck opening,
 * length, UVs and independently restored skin mask stay intact. The dress
 * has no baked pose and does not trigger a per-frame clearance rebuild. */
export function clearDress(ctx:WearableFitContext, points:P[], quad:Uint16Array, pose:Lane[][]) {
  const hip=ctx.body.anchors.hips?.at;
  const sl=ctx.body.anchors.leftUpperArm?.at,sr=ctx.body.anchors.rightUpperArm?.at;
  const kl=ctx.body.anchors.leftShin?.at,kr=ctx.body.anchors.rightShin?.at;
  if(!hip||!sl||!sr||!kl||!kr)throw Error("Missing wearer contact landmarks for Ara dress");
  const h=ctx.body.target.stature/1.74, hem=Math.min(...points.map(p=>p[1]));
  const collarY=(sl[1]+sr[1])/2, width=Math.abs(sl[0]-sr[0])/2, knee=(kl[1]+kr[1])/2;
  const upper=index([{side:0,meshes:["neck","chest","leftUpperArm","rightUpperArm"].flatMap(id=>ctx.meshes(id))}],.028*h);
  const lower=index([
    {side:1,meshes:["leftShin","leftThigh"].flatMap(id=>ctx.meshes(id))},
    {side:-1,meshes:["rightShin","rightThigh"].flatMap(id=>ctx.meshes(id))},
  ],.028*h);
  const normals: P[]=points.map(()=>[0,0,0]);
  const faces: (readonly [number,number,number])[]=[];
  const links=points.map(()=>new Set<number>());
  function face(a:number,b:number,c:number) {
    faces.push([a,b,c]);
    const p=at(points,a),n=cross(sub(at(points,b),p),sub(at(points,c),p));
    for(const [i,j,k] of [[a,b,c],[b,c,a],[c,a,b]] as const){
      normals[i]=add(at(normals,i),n,1); at(links,i).add(j); at(links,i).add(k);
    }
  }
  for(let i=0;i<quad.length;i+=4){
    const a=at(quad,i),b=at(quad,i+1),c=at(quad,i+2),d=at(quad,i+3);
    face(a,b,c);face(a,c,d);
  }
  type Move = {
    dir: P; high: boolean; factor: number; signed: number | undefined;
    initial: number; skin: readonly Lane[];
  };
  const moves=points.map<Move|undefined>((p,i)=>{
    const dx=p[0]-hip[0],x=Math.abs(dx), z=p[2]-hip[2];
    const n=unit(at(normals,i));
    if(!n)return;
    let high:boolean, dir:P, factor:number, q:ReturnType<ReturnType<typeof index>>, centerClearance:number, cap:number;
    if(p[1]>collarY-.16*h && p[1]<collarY+.115*h && x<=width*1.3){
      high=true;dir=n;cap=.025*h;centerClearance=.006*h;
      factor=smooth(collarY-.16*h,collarY-.08*h,p[1])*
        (1-smooth(width*1.02,width*1.3,x));
      q=upper(p,dir,.034*h,0);
    } else if(p[1]<Math.min(knee+.058*h,hem+.16*h) && x>.045*h){
      const r=unit([dx,0,z]), flat=unit([n[0],0,n[2]]);
      if(!flat||!r)return;
      high=false;dir=dot(flat,r)>.50?flat:r;cap=.031*h;centerClearance=.011*h;
      factor=(1-smooth(hem+.085*h,hem+.16*h,p[1]))*smooth(.045*h,.092*h,x);
      q=lower(p,dir,.041*h,dx>0?1:-1);
    } else return;
    const initial=Math.min(cap,Math.max(0,(q?.t??-Infinity)+centerClearance))*factor;
    return {dir,high,factor,signed:q?.t,initial,skin:q?.skin??[]};
  });
  for(const [i,m] of moves.entries()){
    if(!m)continue;
    const p=at(points,i);
    let distance=m.initial;
    // Soften the newly introduced local ridge for one edge loop, without
    // changing the core clearance or bleeding out to remote geometry.
    for(const j of at(links,i)){
      const o=moves[j];
      if(!o||o.high!==m.high||dot(m.dir,o.dir)<.65)continue;
      const edge=Math.hypot(...sub(p,at(points,j)));
      distance=Math.max(distance,o.initial*.45*m.factor*(1-smooth(.008*h,.028*h,edge)));
    }
    if(distance>0)points[i]=add(p,m.dir,distance);
    // Near a calf or clavicle, a small part of the seam follows actual bone
    // influences under that cloth corner. Away from contact the source mesh
    // retains the main skirt's pelvic drape and all original torso weights.
    if(m.signed!==undefined){
      const carry=m.factor*(m.high ? .34 : .48)*smooth(-.018*h,.009*h,m.signed);
      const adjusted=blend(at(pose,i),m.skin,carry);
      if(adjusted)pose[i]=adjusted;
    }
  }

  // A perpendicular line misses the steep inner neckline just past the
  // cut edge. Query the exact oriented closest triangle (barycentric face
  // or finite edge) as a second, bounded contact constraint. Sample each
  // true proxy face as well as its corners: a 3 mm thin strap may touch
  // mid-face even when all three vertices are technically clear.
  const lift=(p:P) => {
    const x=Math.abs(p[0]-hip[0]),y=p[1];
    const collar=y>collarY-.09*h&&y<collarY+.12*h&&x<width*1.18;
    const armhole=y>collarY-.255*h&&y<=collarY-.09*h&&x>.062*h&&x<width;
    if(collar)return smooth(collarY-.09*h,collarY-.048*h,y)*(1-smooth(width,width*1.18,x));
    if(armhole)return smooth(collarY-.255*h,collarY-.205*h,y)*smooth(.062*h,.077*h,x);
    return 0;
  };
  const total=points.map(()=>0);
  for(let pass=0;pass<3;pass++){
    const corrections=points.map<P>(()=>[0,0,0]);
    function request(p:P,n:P,ids:readonly number[],weight:number) {
      const factor=lift(p);
      if(factor===0)return;
      const hit=upper.closest(p,n,.022*h);
      if(!hit||hit.signed>=.0023*h)return;
      const d=unit(add(hit.n,n,.4));
      if(!d)return;
      const depth=Math.min(.008*h,(.0023*h-hit.signed)/Math.max(.55,dot(hit.n,d)))*factor*weight;
      for(const i of ids){
        if(!lift(at(points,i)))continue;
        const known=at(corrections,i);
        // Keep the dominant local constraint. A narrow strip should not
        // inflate just because its authored vertex belongs to many faces.
        if(depth>Math.hypot(...known))corrections[i]=add([0,0,0],d,depth);
      }
    }
    for(const [i,p] of points.entries()){
      const n=unit(at(normals,i));
      if(n)request(p,n,[i],1);
    }
    for(const f of faces){
      const [a,b,c]=f.map(i=>at(points,i));
      if(!a||!b||!c)continue;
      const n=unit(cross(sub(b,a),sub(c,a)));
      if(!n)continue;
      for(const weights of [[1/3,1/3,1/3],[1/2,1/2,0],[1/2,0,1/2],[0,1/2,1/2]] as const){
        const p=xyz.map(k=>a[k]*weights[0]+b[k]*weights[1]+c[k]*weights[2]);
        request([at(p,0),at(p,1),at(p,2)],n,f.filter((_,i)=>at(weights,i)>0),1);
      }
    }
    for(const [i,delta] of corrections.entries()){
      const dist=Math.hypot(...delta), old=at(total,i), cap=.019*h;
      if(dist>0&&old<cap){
        const apply=Math.min(cap-old,dist);
        points[i]=add(at(points,i),delta,apply/dist);
        total[i]=old+apply;
      }
    }
  }
}
