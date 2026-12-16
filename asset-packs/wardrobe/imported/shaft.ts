import type { GalleryMesh } from "@scenurgy/asset-sdk";

type P = readonly [number,number,number];
type Triangle = readonly [P,P,P];
/** Section evidence needs only borrowed positions and indexed faces.
 * A native source chart need not allocate a duplicate posed render draw. */
type SectionSurface = { readonly positions: ArrayLike<number>; readonly indices: ArrayLike<number> };
const sub = (a:P,b:P):P => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot = (a:P,b:P)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const mix = (a:P,b:P,t:number):P => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const cross = (a:P,b:P):P=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function unit(p:P):P {
  const r=Math.hypot(...p);
  if (!(r>1e-6)) throw Error("Invalid lower-leg frame");
  return [p[0]/r,p[1]/r,p[2]/r];
}

/** @param covers - Already fitted opaque lower-body fabric, not boot/skin.
 * @param ankle - Absolute ankle. @param knee - Same skinned frame's knee.
 * @param points - Actual sock cloth corners to measure.
 * @returns Exact per-point radial section witnesses. Straight bind and
 * arbitrarily turned/seated calves use the same leg-local axis. A lone
 * hit never counts as covered (a bare point may see the opposite leg).
 * No assumptions about the pants cuff height or built-in garment IDs. */
export function shaftSections(covers: readonly SectionSurface[],ankle:P,knee:P,points: readonly P[]) {
  if(!points.length || !covers.length)return points.map(()=>undefined);
  const y=unit(sub(knee,ankle));
  const seed:P=Math.abs(y[0])<0.89?[1,0,0]:[0,0,1];
  const z=unit(cross(seed,y)), x=unit(cross(y,z));
  const proj=(p:P):P=>{const d=sub(p,ankle);return [dot(x,d),dot(y,d),dot(z,d)];};
  const keys=points.map(proj);
  const low=Math.min(...keys.map(k=>k[1])),high=Math.max(...keys.map(k=>k[1]));
  const bins:Array<Triangle[]> = Array.from({length:Math.max(1,Math.ceil((high-low)/0.019)+1)},()=>[]);
  function bin(h:number){return Math.min(bins.length-1,Math.max(0,Math.floor((h-low)/0.019)));}
  for(const {positions,indices} of covers){
    const cached=new Map<number,P>();
    const get=(i:number)=>{
      const v=cached.get(i);
      if(v)return v;
      const row=proj([positions[3*i]??NaN,positions[3*i+1]??NaN,positions[3*i+2]??NaN]);
      cached.set(i,row);
      return row;
    };
    for(let k=0;k<indices.length;k+=3){
      const tri=[get(indices[k]??-1),get(indices[k+1]??-1),get(indices[k+2]??-1)] as const;
      const lo=Math.min(...tri.map(p=>p[1])),hi=Math.max(...tri.map(p=>p[1]));
      if(lo>high || hi<low)continue;
      for(let i=bin(lo);i<=bin(hi);i++)bins[i]?.push(tri);
    }
  }
  const max=Math.hypot(...sub(knee,ankle))*0.42;
  return keys.map(([u,h,v],i)=>{
    const radial=Math.hypot(u,v), d:P=[u/radial,0,v/radial];
    if(!(radial>0.002))return;
    let front=Infinity,back=-Infinity;
    for(const tri of bins[bin(h)]??[]){
      const edge:P[]=[];
      for(const j of [0,1,2] as const){
        const a=tri[j],b=tri[(j+1)%3];
        if(!b||a[1]===b[1]||(a[1]-h)*(b[1]-h)>0)continue;
        edge.push(mix(a,b,(h-a[1])/(b[1]-a[1])));
      }
      const a=edge[0],b=edge[1];
      if(!a||!b)continue;
      const seg=sub(b,a), det=d[0]*seg[2]-d[2]*seg[0];
      if(Math.abs(det)<1e-9)continue;
      const fraction=(a[0]*d[2]-a[2]*d[0])/det;
      if(fraction < -1e-7 || fraction > 1+1e-7)continue;
      const distance=(a[0]*seg[2]-a[2]*seg[0])/det;
      if(distance>0.0002)front=Math.min(front,distance);
      else if(distance< -0.0002)back=Math.max(back,distance);
    }
    if(!(front<max && -back<max))return;
    const depth=front-radial;
    const center=mix(ankle,knee,h/Math.hypot(...sub(knee,ankle)));
    const original=points[i];
    if(!original)return;
    return {depth,front,radial,center,original};
  });
}

/** @returns Same indexed corners, with only truly overlaid shaft points
 * inset behind the actual fabric intersection. No hidden/deleted faces;
 * without pants, or below an open cuff, native positions are unchanged. */
export function shaftFit(covers: readonly GalleryMesh[],ankle:P,knee:P,points: readonly P[],margin:number) {
  const witnesses=shaftSections(covers,ankle,knee,points);
  return points.map((original,i)=>{
    const w=witnesses[i];
    if(!w||w.depth>=margin)return original;
    const radius=Math.min(w.radial,Math.max(w.front*0.69,w.front-margin));
    return mix(w.center,w.original,radius/w.radial);
  });
}
