import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import type { WearableFitContext } from "@scenurgy/asset-sdk";
import { fabricSections } from "../outer/tailor";

type P=readonly [number,number,number];
type Bone={j:number;w:number};
const xyz=[0,1,2] as const;
const add=(a:P,b:P,k:number):P=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
const sub=(a:P,b:P):P=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:P,b:P)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function at<T>(a:ArrayLike<T>,i:number):T{
  const v=a[i];if(v===undefined)throw Error("Incomplete native knee section");return v;
}
const ease=(q:number)=>{const x=Math.max(0,Math.min(1,q));return x*x*(3-2*x);};

/** Fit exact Ara knees through two ordinary flex angles before rendering.
 * Only finite outward witnesses near the lateral/anterior crease can add
 * room. The original geometry away from each knee and its mask stay exact. */
export function supportFormalKnee(ctx:WearableFitContext,points:P[],quads:Uint16Array,weights:readonly (readonly Bone[])[]){
  const rig=ctx.body.model.rig.joints,binding=araBinding(ctx.body),chart=ctx.body.sourceChart;
  if(!chart)throw Error("No native lower geometry");
  const r=ctx.body.target.stature/1.74;
  const joints=new Map(rig.map(({id},i)=>[id,i] as const));
  for(const side of ["left","right"] as const){
    const k=joints.get(side+"Shin"),u=joints.get(side+"Thigh");
    if(k===undefined||u===undefined)throw Error("Missing formal knee landmarks");
    const knee=at(rig,k).at,thigh=at(rig,u).at,axis=sub(thigh,knee),length=Math.hypot(...axis);
    if(length<.21*r)throw Error("Incomplete thigh frame");
    const up=xyz.map(i=>axis[i]/length) as unknown as P;
    const descendant=rig.map((_j,i)=>{
      for(let id=i;id>=0;id=at(rig,id).parent)if(id===k)return true;
      return false;
    });
    const margins=new Map<number,{dir:P;gate:number}>();
    for(const [i,p] of points.entries()){
      if((p[0]>=0)!==(side==="left"))continue;
      const v=sub(p,knee),h=dot(v,up),rad=add(v,up,-h),radius=Math.hypot(...rad);
      const gate=ease((.115-Math.abs(h)/r)/.041);
      if(!gate||radius<.026*r||radius>.140*r)continue;
      const dir=xyz.map(d=>rad[d]/radius) as unknown as P;
      if(dir[2]<-.33&&Math.abs(dir[0])<.65)continue;
      margins.set(i,{gate,dir});
    }
    if(!margins.size)continue;
    const triangles:[number,number,number][]=[];
    for(let q=0;q<quads.length;q+=4){
      const a=at(quads,q),b=at(quads,q+1),c=at(quads,q+2),d=at(quads,q+3);
      if([a,b,c,d].every(i=>margins.has(i)))triangles.push([a,b,c],[a,c,d]);
    }
    const lift=new Float64Array(points.length);
    const actual=([0,1,2] as const).flatMap(level=>["Thigh","Shin"].map(part=>binding.triangles(side+part,level)));
    const distal=(pose:readonly Bone[])=>pose.reduce((s,j)=>s+((descendant[j.j]??false)?j.w:0),0);
    const sourceWeight=new Map<number,number>();
    for(const shape of actual)for(const id of shape){
      if(sourceWeight.has(id))continue;
      const row=[...binding.skin(id)].map(([name,w])=>{
        const j=joints.get(name);if(j===undefined)throw Error("Unbound actual knee");
        return {j,w};
      });
      sourceWeight.set(id,distal(row));
    }
    for(const angle of [0,.66,1.34]){
      const ss=Math.sin(angle),cc=Math.cos(angle);
      const posed=(p:P,mass:number):P=>{
        const y=p[1]-knee[1],z=p[2]-knee[2];
        return [p[0],p[1]+mass*((cc-1)*y-ss*z),p[2]+mass*(ss*y+(cc-1)*z)];
      };
      const coords=chart.points.slice(),sections=fabricSections(r,true);
      for(const [i,mass] of sourceWeight)
        coords.set(posed([at(chart.points,3*i),at(chart.points,3*i+1),at(chart.points,3*i+2)],mass),3*i);
      for(const ids of actual)sections.register(coords,ids);
      const probe=new Map<number,{p:P;d:P;length:number}>();
      for(const [i,{dir}] of margins){
        const p=at(points,i),mass=distal(at(weights,i)),start=posed(p,mass);
        const v=sub(posed(add(p,dir,1),mass),start),len=Math.hypot(...v);
        if(len>1e-6)probe.set(i,{p:start,d:xyz.map(k=>v[k]/len) as unknown as P,length:len});
      }
      const test=(ids:readonly number[])=>{
        const arr=ids.map(i=>probe.get(i));
        if(arr.some(v=>!v))return;
        const rows=arr as NonNullable<typeof arr[number]>[];
        const blend=(name:"p"|"d")=>xyz.map(d=>rows.reduce((n,p)=>n+p[name][d],0)/rows.length) as unknown as P;
        const req=sections.need(blend("p"),blend("d"),.006*r,1,.031*r);
        if(!(req>0))return;
        for(const [j,i] of ids.entries())lift[i]=Math.max(at(lift,i),req/at(rows,j).length);
      };
      for(const i of margins.keys())test([i]);
      for(const [a,b,c] of triangles){test([a,b,c]);test([a,b]);test([b,c]);test([a,c]);}
    }
    for(const [i,{dir,gate}] of margins){
      const d=Math.min(at(lift,i),.027*r)*gate;
      if(d>0)points[i]=add(at(points,i),dir,d);
    }
  }
}
