import type {WearableFitContext} from "@scenurgy/asset-sdk";
import {araBinding} from "@scenurgy/characters-pack/ara-binding";

type P=readonly [number,number,number];
type IDs=readonly [number,number,number];
type Tri={a:P;u:P;v:P;arm:number};
const sub=(a:P,b:P):P=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a:P,b:P,w:number):P=>[a[0]+b[0]*w,a[1]+b[1]*w,a[2]+b[2]*w];
const dot=(a:P,b:P)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:P,b:P):P=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normal=(a:P):P=>{
  const len=Math.hypot(...a);
  return len>1e-8?[a[0]/len,a[1]/len,a[2]/len]:[0,0,0];
};
function read<T>(a:ArrayLike<T>,i:number):T{
  const value=a[i];
  if(value===undefined)throw Error("Incomplete outer garment witness");
  return value;
}
function smooth(t:number){
  const v=Math.min(1,Math.max(0,t));
  return v*v*(3-2*v);
}

/** Local finite-ray support. A front or folded sleeve need not be a
 * closed cylinder, and can have two intersections on the same side.
 * Select the furthest outer fabric on the same short ray; never use
 * the opposite side of a fold as a direction to pull the shell inward.
 */
export function fabricSections(scale:number,outwardOnly=false){
  const pitch=.038*scale, reach=.066*scale;
  const bins=new Map<number,Tri[]>();
  const key=(x:number,y:number,z:number)=>(x*1024+y)*1024+z;
  function register(coords:ArrayLike<number>,idx:ArrayLike<number>,influence?:(i:number)=>number){
    const cache=new Map<number,P>();
    function at(i:number):P{
      const source=cache.get(i);
      if(source)return source;
      const p:P=[read(coords,3*i),read(coords,3*i+1),read(coords,3*i+2)];
      cache.set(i,p);return p;
    }
    for(let t=0;t<idx.length;t+=3){
      const a=at(read(idx,t)),b=at(read(idx,t+1)),c=at(read(idx,t+2));
      const arm=influence?(influence(read(idx,t))+influence(read(idx,t+1))+influence(read(idx,t+2)))/3:1;
      const tri={a,u:sub(b,a),v:sub(c,a),arm};
      const start=(i:0|1|2)=>Math.floor((Math.min(a[i],b[i],c[i])-reach)/pitch);
      const end=(i:0|1|2)=>Math.floor((Math.max(a[i],b[i],c[i])+reach)/pitch);
      const xe=end(0),ye=end(1),ze=end(2);
      for(let x=start(0);x<=xe;x++)for(let y=start(1);y<=ye;y++)for(let z=start(2);z<=ze;z++){
        const id=key(x,y,z),row=bins.get(id);
        if(row)row.push(tri);else bins.set(id,[tri]);
      }
    }
  }
  function need(p:P,d:P,ease:number,limb:number,reachHere:number){
    const above=bins.get(key(Math.floor(p[0]/pitch),Math.floor(p[1]/pitch),Math.floor(p[2]/pitch)));
    if(!above)return 0;
    let value=0;
    for(const {a,u,v,arm} of above){
      if(Math.abs(limb-arm)>.74)continue;
      const k=cross(d,v),det=dot(u,k);
      // Positive outward dot corresponds to a negative triple product.
      if(Math.abs(det)<1e-11||(outwardOnly&&det>0))continue;
      const q=sub(p,a),s=dot(q,k)/det;
      if(s< -1e-7||s>1+1e-7)continue;
      const r=cross(q,u),t=dot(d,r)/det;
      if(t< -1e-7||s+t>1+1e-7)continue;
      const len=dot(v,r)/det;
      if(len<=reachHere&&len+ease>value)value=len+ease;
    }
    return value;
  }
  return {register,need};
}

/** @param ctx - Actual wearer after its authentic inset was fitted. @param points - Fitted source vertices, before UV seams.
 * @param quads - Original connected shell; no hidden or replacement faces.
 * A source jacket needs space above a cuff, armhole and a folded collar.
 * The neck and wrists follow their real bone axes; only points with local
 * cross-section witnesses receive a length correction. Adjacent triangles
 * spread pressure smoothly without globally inflating the jacket.
 */
export function tailorOuter(ctx:WearableFitContext,points:P[],quads:Uint16Array,weights:readonly (readonly {j:number;w:number}[])[]){
  const scale=ctx.body.target.stature/1.74,stock=araBinding(ctx.body);
  const chart=ctx.body.sourceChart;
  if(!chart)throw Error("Missing body for outer garment");
  function anchor(name:string){
    const p=ctx.body.model.rig.joints.find(j=>j.id===name)?.at;
    if(!p)throw Error("Missing outer garment landmark "+name);
    return p;
  }
  const hip=anchor("hips"),neck=anchor("neck");
  const inner=fabricSections(scale),wrist=fabricSections(scale);
  const beneath=ctx.worn?.("body:torso")??[];
  // A close sleeve may lie beside rather than under the collar.
  // Resolve ambiguous ray hits against the actual rig weights of both
  // garments; for half-weight armholes allow either family to support.
  const arms=new Set(ctx.body.model.rig.joints.map(({id},i)=>/Arm|Forearm|Hand/.test(id)?i:-1).filter(i=>i>=0));
  const influence=weights.map(row=>row.reduce((s,w)=>s+(arms.has(w.j)?w.w:0),0));
  for(const item of beneath){
    const skin=item.skin;
    if(!skin)throw Error("Unbound jacket support");
    inner.register(item.positions,item.indices,i=>{
      let result=0;
      for(let j=i*4;j<i*4+4;j++)if(arms.has(read(skin.indices,j)))result+=read(skin.weights,j);
      return result;
    });
  }
  const sides=["right","left"].map(side=>{
    for(const level of [0,1,2] as const)for(const part of ["Forearm","Hand"])
      wrist.register(chart.points,stock.triangles(side+part,level));
    return {a:anchor(side+"UpperArm"),b:anchor(side+"Forearm"),c:anchor(side+"Hand")};
  });
  const tris:IDs[]=[],adjacent=points.map(()=>new Set<number>());
  for(let k=0;k<quads.length;k+=4){
    const a=read(quads,k),b=read(quads,k+1),c=read(quads,k+2),d=read(quads,k+3);
    tris.push([a,b,c],[a,c,d]);
    for(const [i,j] of [[a,b],[b,c],[c,d],[d,a]] as const){
      read(adjacent,i).add(j);read(adjacent,j).add(i);
    }
  }
  // Derive the local opening from the actual arm attachment, not a
  // normalized Y coordinate or a hard-coded body-shape preset.
  function profile(p:P,limb:number){
    const {a,b,c}=read(sides,p[0]>0?1:0);
    const along=(a:P,b:P)=>{
      const axis=sub(b,a),h=dot(sub(p,a),axis)/dot(axis,axis),v=sub(p,add(a,axis,h));
      return {d:normal(v),r:Math.hypot(...v),h};
    };
    const fore=along(b,c),upper=along(a,b);
    if(limb>.3&&fore.h>-.085&&fore.h<1.24&&fore.r<.106*scale)
      return {d:fore.d,cuff:fore.h>.34,air:.009,side:false};
    if(limb>.3&&upper.h>.065&&upper.h<1.2&&upper.r<.113*scale)
      return {d:upper.d,cuff:false,air:.010,side:false};
    const spine=along(hip,neck),delta=sub(p,neck);
    const crest=smooth((delta[1]/scale+.115)/.112);
    const climb=normal([delta[0],Math.max(0,delta[1]+.073*scale),delta[2]]);
    const side=spine.h>.30&&spine.h<.89&&Math.abs(spine.d[0])>.53;
    return {d:normal(add(spine.d,sub(climb,spine.d),crest)),cuff:false,air:side?.012:crest>.3?.009:.007,side};
  }
  const limits=new Float64Array(points.length);
  for(let step=0;step<2;step++){
    const rows=points.map((p,i)=>profile(p,read(influence,i))),total=new Float64Array(points.length);
    function test(q:P,ids:readonly number[]){
      const limb=ids.reduce((s,i)=>s+read(influence,i),0)/ids.length;
      const {d,cuff,air,side}=profile(q,limb);
      const want=Math.max(inner.need(q,d,air*scale,limb,(side?.066:.044)*scale),
        cuff?wrist.need(q,d,.009*scale,1,.038*scale):0);
      if(want<=0)return;
      for(const i of ids)if(dot(read(rows,i).d,d)>.4)total[i]=Math.max(read(total,i),want);
    }
    for(const [i,p] of points.entries())test(p,[i]);
    for(const ids of tris){
      const [i,j,k]=ids,a=read(points,i),b=read(points,j),c=read(points,k);
      test(add(add(a,sub(b,a),1/3),sub(c,a),1/3),ids);
      for(const [u,v] of [[i,j],[j,k],[k,i]] as const)if(u<v)
        test(add(read(points,u),sub(read(points,v),read(points,u)),.5),[u,v]);
    }
    for(const [i,p] of points.entries()){
      const own=read(total,i),row=read(rows,i);
      let amount=own;
      for(const j of read(adjacent,i))if(dot(row.d,read(rows,j).d)>.60)
        amount=Math.max(amount,.55*read(total,j));
      const safe=Math.min(amount,(row.cuff?.040:row.side?.064:.046)*scale-read(limits,i));
      if(safe>0){
        points[i]=add(p,row.d,safe);
        limits[i]=read(limits,i)+safe;
      }
    }
  }
}
