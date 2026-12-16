import type { WearableFitContext } from "@scenurgy/asset-sdk";
import { fabricSections } from "../outer/tailor";

type Point=readonly [number,number,number];
const sub=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a:Point,b:Point,w:number):Point=>[a[0]+w*b[0],a[1]+w*b[1],a[2]+w*b[2]];
const unit=(a:Point)=>{const r=Math.hypot(...a);if(r<1e-9)throw Error("Invalid cuff axis");return a.map(x=>x/r) as [number,number,number];};
function at<T>(a:ArrayLike<T>,i:number){
  const value=a[i];
  if(value===undefined)throw Error("Missing workwear corner");
  return value;
}

/** @param ctx - One admitted outfit. Query only the original hard uppers.
 * @param points - Original fitted positions before splitting UV seams.
 * @param quads - Original bib/trouser topology, including a rolled hem.
 * @param weights - Existing bound rows in the original unrolled topology.
 * A boot is not a cylinder. Each folded rim samples oblique sections from
 * its own ankle out over the toe, laces and heel, retaining the asymmetry
 * of both boots. Spread a measured lift into adjacent rows of cloth only.
 * No enrolled hard surface means no change whatsoever. */
export function settleCuffs(ctx:WearableFitContext,points:Point[],quads:Uint16Array,weights:{j:number;w:number}[][]){
  const shoes=ctx.rigidSupport?.("body:feet");
  if(!shoes?.length)return;
  const scale=ctx.body.target.stature/1.74;
  const sections=fabricSections(scale,true);
  for(const shoe of shoes)sections.register(shoe.positions,shoe.indices);
  const feet=["right","left"].map(side=>{
    const foot=ctx.body.anchors[side+"Foot"]?.at,knee=ctx.body.anchors[side+"Shin"]?.at;
    if(!foot||!knee)throw Error("Missing boot support landmarks");
    return {foot,up:unit(sub(knee,foot))};
  });
  const select=(p:Point)=>at(feet,p[0]>0?1:0);
  function direction(p:Point){
    const {foot,up}=select(p),v=sub(p,foot),height=dot(v,up);
    if(height>.125*scale)return;
    const offset=add(v,up,-height);
    if(Math.hypot(...offset)<.006*scale)return;
    return unit(add(up,unit(offset),.82));
  }
  const axis=points.map(direction), output=new Float64Array(points.length);
  const near=new Map<number,Set<number>>(), faces:[number,number,number][]=[];
  for(let index=0;index<quads.length;index+=4){
    const a=at(quads,index),b=at(quads,index+1),c=at(quads,index+2),d=at(quads,index+3);
    if(!axis[a]&&!axis[b]&&!axis[c]&&!axis[d])continue;
    faces.push([a,b,c],[a,c,d]);
    for(const [u,v] of [[a,b],[b,c],[c,d],[d,a]] as const){
      if(!axis[u]||!axis[v])continue;
      if(!near.has(u))near.set(u,new Set<number>());
      if(!near.has(v))near.set(v,new Set<number>());
      near.get(u)?.add(v);
      near.get(v)?.add(u);
    }
  }
  for(let pass=0;pass<3;pass++){
    const demand=new Float64Array(points.length);
    const sample=(p:Point,vertices:readonly number[])=>{
      const dir=direction(p);
      if(!dir)return;
      const lift=sections.need(p,dir,.009*scale,1,.035*scale);
      if(lift<=0)return;
      for(const i of vertices)demand[i]=Math.max(lift,at(demand,i));
    };
    for(const i of near.keys())sample(at(points,i),[i]);
    for(const group of faces){
      const [i,j,k]=group;
      const a=at(points,i),b=at(points,j),c=at(points,k);
      sample(add(add(a,sub(b,a),1/3),sub(c,a),1/3),group);
      for(const [x,y] of [[i,j],[j,k],[k,i]] as const)
        sample(add(at(points,x),sub(at(points,y),at(points,x)),.5),[x,y]);
    }
    // Each pass retains the largest demand, not a sum that would cause
    // high-valence corners to move farther than neighboring flat seams.
    for(const [i,row] of near){
      const d=axis[i];
      if(!d)continue;
      let allowance=at(demand,i);
      for(const j of row)allowance=Math.max(allowance,.62*at(demand,j));
      const shift=Math.min(allowance,.030*scale-at(output,i));
      if(shift<=0)continue;
      points[i]=add(at(points,i),d,shift);
      output[i]=at(output,i)+shift;
    }
  }
  // Only when the back of a rolled hem actually rests near a stiff shoe:
  // both signed uppers average 46–50% ankle branch at the heel, while
  // the bare hem reaches 99%. Preserve every influence outside that band.
  // Transfer from Foot to its supporting Shin and ShinRoll in the original
  // ratio; do not add a toe, fifth influence or a dependency on frame time.
  const taper=(t:number)=>{const s=Math.max(0,Math.min(1,t));return s*s*(3-2*s);};
  for(const side of ["left","right"]){
    const {foot,up}=at(feet,side==="left"?1:0);
    const toe=ctx.body.model.rig.joints.find(j=>j.id===side+"Toes")?.at;
    if(!toe)throw Error("Missing ankle forward reference");
    const fore=sub(toe,foot),forward=unit(add(fore,up,-dot(fore,up)));
    const ankle=ctx.joint(side+"Foot"),shin=ctx.joint(side+"Shin"),roll=ctx.joint(side+"ShinRoll");
    const patch:Point[]=[];
    for(const shoe of shoes)for(const index of new Set(shoe.indices)){
      const p:Point=[at(shoe.positions,index*3),at(shoe.positions,index*3+1),at(shoe.positions,index*3+2)];
      const delta=sub(p,foot);
      if(dot(delta,forward)<0&&Math.hypot(...delta)<.125*scale)patch.push(p);
    }
    for(const i of near.keys()){
      const p=at(points,i),delta=sub(p,foot);
      if((p[0]>0)!==(side==="left"))continue;
      const rear=taper(-dot(delta,forward)/(.018*scale));
      if(!rear)continue;
      const row=at(weights,i),a=row.find(k=>k.j===ankle)?.w??0;
      const s=row.reduce((sum,k)=>sum+((k.j===shin||k.j===roll)?k.w:0),0);
      if(s<1e-6||a<=.47)continue;
      let distance=Infinity;
      for(const support of patch)distance=Math.min(distance,Math.hypot(...sub(p,support)));
      const amount=Math.min(.50,a-.47)*rear*taper((.047-distance/scale)/.024);
      if(amount<=0)continue;
      weights[i]=row.map(({j,w})=>({j,w:j===ankle?w-amount:
        (j===shin||j===roll)?w*(1+amount/s):w})).sort((a,b)=>b.w-a.w||a.j-b.j);
    }
  }
}
