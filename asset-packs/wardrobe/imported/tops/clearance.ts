import type { GalleryMesh,WearableFitContext } from "@scenurgy/asset-sdk";
import { shaftSections } from "../shaft";
import { araBinding } from "@scenurgy/characters-pack/ara-binding";

type Point = readonly [number,number,number];
type IDs = readonly [number,number,number];
type Panel = {
  a:Point; flat:boolean; n:Point; u:Point; v:Point; uu:number; uv:number; vv:number; area:number;
};

function read<T>(values:ArrayLike<T>, i:number):T {
  const v=values[i];
  if(v===undefined) throw Error("Incomplete Ara top geometry");
  return v;
}
const minus=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a:Point,b:Point,s:number):Point=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
function unit(a:Point):Point {
  const l=Math.hypot(...a);
  return l>1e-10?[a[0]/l,a[1]/l,a[2]/l]:[0,0,0];
}
const cross=(a:Point,b:Point):Point=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

/** @param ctx - Actual morphed wearer; no preset-size or gender branching.
 * @param points - Current fitted proxy vertices, before UV seam duplication.
 * @param quads - Original garment's CC0 quads and diagonals.
 * @param mask - Original garment's body coverage, never modified.
 * Pull only locally penetrating cloth away from indexed skin and lower layers.
 * All LODs share the same worst-contact support, never three differently
 * fitted garments. This runs at equip, not on every sampled animation frame. */
export function clearUpper(ctx:WearableFitContext,points:Point[],quads:Uint16Array,mask:Uint16Array, short=false,
  additional:readonly GalleryMesh[]=[] ) {
  const body=araBinding(ctx.body), height=ctx.body.target.stature/1.74;
  const cell=.023*height, air=.006*height, limit=.030*height, edge=.013*height;
  // Exact distance to each finite segment via squared edge coordinates.
  // The nearest contact may be on the last exposed body edge; treating
  // skin there as an infinite tangent plane would flare the whole collar.
  function squared(length:number,projection:number,norm:number) {
    const t=length>0?Math.max(0,Math.min(projection/length,1)):0;
    return norm+t*(t*length-2*projection);
  }
  const bins=new Map<number,Panel[]>();
  const bucket=(x:number,y:number,z:number)=>(x*1024+y)*1024+z;
  const low=Math.min(...points.map(p=>p[1]))-limit;
  const high=Math.max(...points.map(p=>p[1]))+limit;
  function surface(coords:ArrayLike<number>,idx:ArrayLike<number>,hidden?:Set<number>){
    const cache=new Map<number,Point>();
    function at(i:number){
      const hit=cache.get(i);
      if(hit)return hit;
      const p:Point=[read(coords,3*i),read(coords,3*i+1),read(coords,3*i+2)];
      cache.set(i,p);return p;
    }
    for(let i=0;i<idx.length;i+=3){
      const ia=read(idx,i),ib=read(idx,i+1),ic=read(idx,i+2);
      if(hidden&&(hidden.has(ia)||hidden.has(ib)||hidden.has(ic)))continue;
      const a=at(ia),b=at(ib),c=at(ic);
      if(Math.max(a[1],b[1],c[1])<low||Math.min(a[1],b[1],c[1])>high)continue;
      const u=minus(b,a),v=minus(c,a),n=unit(cross(u,v)),uu=dot(u,u),uv=dot(u,v),vv=dot(v,v);
      const area=uu*vv-uv*uv;
      if(area<=1e-16) continue;
      const flat=!hidden;
      const face={a,n,u,v,uu,uv,vv,area,flat};
      const pad=flat?edge:0;
      const start=(k:0|1|2)=>Math.floor((Math.min(a[k],b[k],c[k])-Math.abs(n[k])*limit-pad)/cell);
      const end=(k:0|1|2)=>Math.floor((Math.max(a[k],b[k],c[k])+Math.abs(n[k])*limit+pad)/cell);
      const x1=end(0),y1=end(1),z1=end(2);
      for(let x=start(0);x<=x1;x++)for(let y=start(1);y<=y1;y++)for(let z=start(2);z<=z1;z++){
        const key=bucket(x,y,z),block=bins.get(key);
        if (block) block.push(face); else bins.set(key,[face]);
      }
    }
  }
  const chart=ctx.body.sourceChart;
  if(!chart)throw Error("Missing Ara body chart");
  const hidden=new Set(mask);
  for(const level of [0,1,2] as const) for(const name of ["neck","chest","abdomen","pelvis",
      "leftUpperArm","rightUpperArm","leftForearm","rightForearm"])
    surface(chart.points,body.triangles(name,level),hidden);
  for(const draw of ctx.worn?.("body:legs")??[])surface(draw.positions,draw.indices);
  // Original sewn upper insert, separate from any prior worn layers.
  for(const draw of additional)surface(draw.positions,draw.indices);
  const faces:IDs[]=[],neighbors=points.map(()=>new Set<number>());
  for(let k=0;k<quads.length;k+=4){
    const a=read(quads,k),b=read(quads,k+1),c=read(quads,k+2),d=read(quads,k+3);
    faces.push([a,b,c],[a,c,d]);
    for(const [i,j] of [[a,b],[b,c],[c,d],[d,a]] as const){
      read(neighbors,i).add(j);read(neighbors,j).add(i);
    }
  }
  const total=new Float64Array(points.length);
  // A single worst displacement per vertex avoids inflating high-valence
  // seams. Project to finite triangles only, and require facing normals:
  // a collar must not be repelled by the opposite side of the neck.
  for(let pass=0;pass<3;pass++){
    const demand=new Float64Array(points.length),dirs:Point[]=points.map(()=>[0,0,0]);
    function inspect(p:Point,t:Point,indices:readonly number[]){
      const row=bins.get(bucket(Math.floor(p[0]/cell),Math.floor(p[1]/cell),Math.floor(p[2]/cell)));
      if(!row)return;
      let best=0,d:Point|undefined;
      for(const f of row){
        const alignment=dot(t,f.n);
        if(alignment<(f.flat?.30:.38))continue;
        const q=minus(p,f.a),distance=dot(q,f.n);
        if(distance>=air-best||distance< -limit)continue;
        const x=dot(q,f.u),y=dot(q,f.v),a=f.vv*x-f.uv*y,b=f.uu*y-f.uv*x;
        let correction=air-distance;
        if(a<0||b<0||a+b>f.area){
          if(!f.flat)continue;
          const norm=dot(q,q);
          const d2=Math.min(squared(f.uu,x,norm),squared(f.vv,y,norm),
            squared(f.uu+f.vv-2*f.uv,y-x+f.uu-f.uv,norm+f.uu-2*x));
          const tangent2=Math.max(0,d2-distance*distance);
          if(tangent2>=edge*edge)continue;
          correction*=1-tangent2/(edge*edge);
        }
        if(correction>best){best=correction;d=f.n;}
      }
      if(!d)return;
      for(const i of indices)if(best>read(demand,i)){demand[i]=best;dirs[i]=d;}
    }
    for(const ids of faces){
      const [i,j,k]=ids,a=read(points,i),b=read(points,j),c=read(points,k);
      const n=unit(cross(minus(b,a),minus(c,a)));
      inspect(a,n,[i]);inspect(b,n,[j]);inspect(c,n,[k]);
      inspect(add(a,minus(b,a),.5),n,[i,j]);
      inspect(add(b,minus(c,b),.5),n,[j,k]);
      inspect(add(c,minus(a,c),.5),n,[k,i]);
      inspect(add(add(a,minus(b,a),1/3),minus(c,a),1/3),n,ids);
    }
    for(const [i,p] of points.entries()){
      let amount=read(demand,i),dir=read(dirs,i);
      for(const j of read(neighbors,i)){
        const spread=.42*read(demand,j);
        if(spread>amount){amount=spread;dir=read(dirs,j);}
      }
      amount=Math.min(amount,limit-read(total,i));
      if(amount>0){points[i]=add(p,dir,amount);total[i]=read(total,i)+amount;}
    }
  }
  // Follow the changing neck and upper-arm axes at open bands. A surface
  // normal alone cannot disambiguate the inside fold of a hem. Require two
  // opposed skin intersections and use the common C2 section solver.
  function anchor(id:string):Point {
    const at=ctx.body.model.rig.joints.find(j=>j.id===id)?.at;
    if(!at)throw Error("Missing upper garment landmark: "+id);
    return at;
  }
  function band(origin:Point,tip:Point,regions:string[],lower:number,upper:number,span:number,arm=false){
    const axis=minus(tip,origin),length=dot(axis,axis);
    if(!(length>.001))throw Error("Invalid garment axis");
    const selected=new Map<number,Point>(),probes:{p:Point;ids:readonly number[]}[]=[];
    for(const [i,p] of points.entries()){
      const q=minus(p,origin),t=dot(q,axis)/length;
      if(t<lower||t>upper)continue;
      const v=add(q,axis,-t),r=Math.hypot(...v);
      if(r<.012*height||r>span*height)continue;
      selected.set(i,unit(v));
      probes.push({p,ids:[i]});
    }
    for(const ids of faces){
      if(!ids.every(i=>selected.has(i)))continue;
      const [i,j,k]=ids,a=read(points,i),b=read(points,j),c=read(points,k);
      probes.push({p:add(add(a,minus(b,a),1/3),minus(c,a),1/3),ids});
      for (const [v,w] of [[i,j],[j,k],[k,i]] as const){
        if(v>w)continue;
        const q=read(points,v);
        probes.push({p:add(q,minus(read(points,w),q),.5),ids:[v,w]});
      }
    }
    const demand=new Map<number,number>();
    const samples=probes.map(p=>p.p);
    for(const level of [0,1,2] as const){
      const shell=regions.map(part=>({positions:chartPoints,indices:body.triangles(part,level)}));
      const values=shaftSections(shell,origin,tip,samples);
      for(const [j,h] of values.entries()){
        if(!h||h.depth>.030*height)continue;
        // At an open short sleeve the medial lip sweeps towards the exposed
        // upper arm when the wearer swings the elbow. Reserve a little more
        // ease only there, in the current local arm frame (never by body ID).
        const outward=unit(minus(h.original,h.center));
        const towardBody=arm&&short?Math.max(0,-Math.sign(origin[0])*outward[0]):0;
        const ease=(.006+.0055*towardBody)*height;
        if(h.depth< -ease)continue;
        for(const i of read(probes,j).ids)
          demand.set(i,Math.max(demand.get(i)??0,h.depth+ease));
      }
    }
    for(const [i,d] of demand){
      const n=selected.get(i);
      if(n)points[i]=add(read(points,i),n,d);
    }
  }
  const chartPoints=chart.points;
  const neck=anchor("neck"),head=anchor("head");
  band(neck,add(neck,unit(minus(head,neck)),.36*height),["neck","chest"],-.12,.36,.125);
  for(const side of ["left","right"]){
    band(anchor(side+"UpperArm"),anchor(side+"Forearm"),
      [side+"UpperArm",side+"Forearm"],.16,1.05,.105,true);
  }
}
