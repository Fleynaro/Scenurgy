import type { Bounds, Reservation, XZ } from "../contracts";
import { spatialIndex } from "../core/spatial";
import { PITCH } from "./fields";

const overlap=4; // All ground triangles referencing a knot fit this radius.
const setback=8; // Dry road/lot margin beyond the whole affected triangle.
const maxSide=256; // The signed field only spans a bounded 2 by 2 owner sector.
const maxGradePerAxis=.09; // Hypotenuse in a native triangle is < .128.
const dryMargin=14;
const maxRelief=3.8;

export interface InlandShoulderSource {
  /** Positive only in the dry, explicitly authored urban/massif overlap. */
  potential: (p:XZ)=>number;
  /** True physical land datum, still the unmodified planning surface. */
  wetDistance: (p:XZ)=>number;
  /** Complete authoritative leases, including mandatory objects and clears
   * from all signed owners crossing the candidate tile. An incomplete list
   * can never positively certify a shoulder. */
  protected: readonly Reservation[];
  signed: boolean;
}

export interface InlandShoulder {
  /** Additive terrain on the exact same triangle diagonal as LandSurface. */
  at(p:XZ):number;
  readonly admitted: number;
  readonly peak: number;
}

const keyBox=(x:number,z:number,r:number):Bounds=>({min:{x:x-r,z:z-r},max:{x:x+r,z:z+r}});

/** Fit a small natural profile into an already certified dry unallocated
 * component. This does not open a new development right, regrade a road or
 * decide when a map is eligible. A caller must reuse the same authoritative
 * field at every LOD; a local approximate skyline plan is not a certificate.
 *
 * Reject any eligible component reaching an unsurveyed boundary rather than
 * outlining the owner square with a new ridge. Two separable distance
 * transforms bound the largest safe additive relief on the signed lattice.
 * Smooth the zero plane without increasing the gradient; preserve every old
 * height wherever any affected triangle could touch an occupied envelope.
 */
function solveShoulder(
  bounds:Bounds, source:InlandShoulderSource, signal?:AbortSignal, unknown?:readonly Bounds[],
):InlandShoulder|undefined {
  const {min,max}=bounds;
  const dx=max.x-min.x,dz=max.z-min.z;
  if(!source.signed||(!unknown&&!source.protected.length)||
    [min.x,min.z,max.x,max.z].some(n=>!Number.isFinite(n)||n%PITCH!==0)||
    dx<PITCH*4||dz<PITCH*4||dx>maxSide||dz>maxSide)return;
  const nx=dx/PITCH+1,nz=dz/PITCH+1;
  const n=nx*nz;
  const delta=new Float64Array(n), checked=new Uint8Array(n);
  const own=spatialIndex([...source.protected.map(r=>({bounds:r.bounds,value:r.id})),...(unknown??[]).map(bounds=>({bounds,value:"unverified-owner"}))]);
  for(let z=0;z<nz;z++){
    signal?.throwIfAborted();
    for(let x=0;x<nx;x++){
      const p={x:min.x+x*PITCH,z:min.z+z*PITCH};
      // A knot's surrounding triangles (not merely the pivot) must not
      // overlap an old road/courtyard/footing/cave lease.
      const v=source.potential(p);
      if(!Number.isFinite(v)||v<=.01||!(source.wetDistance(p)>=dryMargin)||own(keyBox(p.x,p.z,overlap+setback)).length)continue;
      delta[z*nx+x]=Math.min(v,maxRelief);
    }
  }
  if(!unknown)for(let i=0;i<n;i++){
    if(!delta[i]||checked[i])continue;
    checked[i]=1;
    const run=[i];
    let reachesEdge=false;
    for(let j=0;j<run.length;j++){
      const k=run[j]!, x=k%nx, z=Math.floor(k/nx);
      reachesEdge ||= x===0||x===nx-1||z===0||z===nz-1;
      for(const q of [x>0?k-1:-1,x+1<nx?k+1:-1,z>0?k-nx:-1,z+1<nz?k+nx:-1])
        if(q>=0&&delta[q]&&!checked[q]){checked[q]=1;run.push(q);}
    }
    if(reachesEdge)for(const k of run)delta[k]=0;
  }
  const pace=maxGradePerAxis*PITCH;
  const constrain=(a:number,b:number)=>{delta[a]=Math.min(delta[a]!,delta[b]!+pace);};
  for(let z=0;z<nz;z++){
    const start=z*nx;
    for(let x=1;x<nx;x++)constrain(start+x,start+x-1);
    for(let x=nx-2;x>=0;x--)constrain(start+x,start+x+1);
  }
  for(let x=0;x<nx;x++){
    for(let z=1;z<nz;z++)constrain(z*nx+x,(z-1)*nx+x);
    for(let z=nz-2;z>=0;z--)constrain(z*nx+x,(z+1)*nx+x);
  }
  let peak=0,admitted=0;
  for(let i=0;i<n;i++){
    const v=delta[i]!;
    if(v<=0)continue;
    // v²/(v+.45) has derivative < 1 on non-negative data; no
    // overshoot, and the base transitions gently out of the flat datum.
    const shaped=v*v/(v+.45);
    delta[i]=shaped;
    peak=Math.max(peak,shaped);admitted++;
  }
  if(!unknown&&(admitted<4||peak<.25))return;
  return {admitted,peak,at(p){
    if(p.x<=min.x||p.x>=max.x||p.z<=min.z||p.z>=max.z)return 0;
    const u=(p.x-min.x)/PITCH,v=(p.z-min.z)/PITCH;
    const i=Math.floor(u),j=Math.floor(v),t=u-i,s=v-j,k=j*nx+i;
    const a=delta[k]!,b=delta[k+nx]!,c=delta[k+1]!,d=delta[k+nx+1]!;
    return t+s>1?d+(b-d)*(1-t)+(c-d)*(1-s):a+(c-a)*t+(b-a)*s;
  }};
}

/** @returns A closed local fit. The shared revision sampler uses a
 * certified halo instead of treating every individual owner as an island. */
export function fitInlandShoulder(
  bounds:Bounds, source:InlandShoulderSource, signal?:AbortSignal,
):InlandShoulder|undefined {
  return solveShoulder(bounds,source,signal);
}

export interface ShoulderWindow {
  /** Full canonical leases including bodies owned outside this rectangle. */
  protected: readonly Reservation[];
  /** Incomplete owner areas. The same sample is never described as unknown
   * by one window and known by its neighbour at the same map revision. */
  unknown: readonly Bounds[];
}
export interface ShoulderAuthority {
  /** Fast author broad phase. False means no positive hint in this core. */
  active(core:Bounds):boolean;
  /** Exact, non-recursive source census, never a projected page or stock
   * build. Unknown areas must be returned explicitly and stay immutable. */
  census(window:Bounds):ShoulderWindow;
  potential(p:XZ):number;
  wetDistance(p:XZ):number;
}

const coreSide=64;
const halo=48;
// 3.8/.09 gives a 42.23m limit on Manhattan influence. The extra four-metre
// lattice interval keeps every emitted core knot strictly inside its halo.
const cacheLimit=48;

/** Canonical shared height field. Native, Horizon and Apron can request the
 * same knot without feeding its height into the street/lot placement pass.
 * Cache only immutable results; a stopped worker never installs a cell. */
export function inlandShoulders(source:ShoulderAuthority) {
  const fitted=new Map<string,InlandShoulder>();
  function knot(x:number,z:number,signal?:AbortSignal) {
    if(!Number.isFinite(x)||!Number.isFinite(z))return 0;
    const left=Math.floor(x/coreSide)*coreSide, front=Math.floor(z/coreSide)*coreSide;
    const key=left+":"+front;
    const old=fitted.get(key);
    if(old){
      fitted.delete(key);fitted.set(key,old);
      return old.at({x,z});
    }
    const core={min:{x:left,z:front},max:{x:left+coreSide,z:front+coreSide}};
    if(!source.active(core))return 0;
    const bounds={
      min:{x:core.min.x-halo,z:core.min.z-halo},
      max:{x:core.max.x+halo,z:core.max.z+halo},
    };
    signal?.throwIfAborted();
    const padding=overlap+setback;
    const authority=source.census({
      min:{x:bounds.min.x-padding,z:bounds.min.z-padding},
      max:{x:bounds.max.x+padding,z:bounds.max.z+padding},
    });
    const fit=solveShoulder(bounds,{
      potential:p=>source.potential(p),
      wetDistance:p=>source.wetDistance(p),
      protected:authority.protected,
      signed:true,
    },signal,authority.unknown);
    signal?.throwIfAborted();
    if(!fit)return 0;
    fitted.set(key,fit);
    if(fitted.size>cacheLimit){
      const oldest=fitted.keys().next().value;
      if(oldest!==undefined)fitted.delete(oldest);
    }
    return fit.at({x,z});
  }
  return {
    knot,
    at(p:XZ,signal?:AbortSignal) {
      if(!Number.isFinite(p.x)||!Number.isFinite(p.z))return 0;
      const x=PITCH*Math.floor(p.x/PITCH),z=PITCH*Math.floor(p.z/PITCH);
      const u=(p.x-x)/PITCH,v=(p.z-z)/PITCH;
      const a=knot(x,z,signal);
      if(u===0&&v===0)return a;
      const b=knot(x+PITCH,z,signal),c=knot(x,z+PITCH,signal);
      if(u+v<=1)return a+(b-a)*u+(c-a)*v;
      const d=knot(x+PITCH,z+PITCH,signal);
      return d+(b-d)*(1-v)+(c-d)*(1-u);
    },
  };
}
