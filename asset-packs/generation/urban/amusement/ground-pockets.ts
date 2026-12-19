import type { Bounds, XZ } from "../../contracts";
import { boundsOf, pointInPolygon } from "../../core/geometry";
import { compareId, expand, touches } from "../../core/spatial";
import { offset } from "../metric";

export type ParkGroundPocket = Readonly<{
  id: string;
  points: readonly XZ[];
  coverage: number;
  feather: number;
  use: "arrival" | "family" | "quiet" | "cafe";
}>;
export type ParkGroundLobe = Readonly<{
  id: string;
  points: readonly XZ[];
  coverage: number;
  feather: number;
  use: "meadow" | "greenway" | "grove";
}>;
export type ParkGroundLandscape = Readonly<{
  lobes: readonly ParkGroundLobe[];
  cuts: readonly (readonly XZ[])[];
}>;
type Wall = Readonly<{ at: XZ; nx: number; nz: number }>;
type Shape = Readonly<{ bounds: Bounds; walls: readonly Wall[] }>;
type GroundUse = ParkGroundPocket["use"] | ParkGroundLobe["use"];
type Tone = Readonly<{ use: GroundUse; weight: number }>;
export type SignedParkGround = Shape & Readonly<{
  id: string;
  coverage: number;
  feather: number;
  use: GroundUse;
  /** A broad contiguous land cover carries actual hard-stock exclusions. */
  cuts?: readonly Shape[];
}>;
export type ParkGroundSample = Tone & Readonly<{ tones?: readonly Tone[] }>;
export type ParkCover = Readonly<{
  at: (p: XZ) => ParkGroundSample | undefined;
  meets: (bounds: Bounds) => boolean;
}>;

const uses = new Set<GroundUse>(["arrival","family","quiet","cafe"]);
const fieldUses = new Set<GroundUse>(["meadow","greenway","grove"]);
const cutFeather = 1.6;
const cross=(a:XZ,b:XZ,c:XZ)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const falloff=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};

/** Reject crossings, degeneracies and unbounded coordinates before building
 * the true oriented support lines. Clockwise and counterclockwise work. */
function shape(points: readonly XZ[], at: XZ, yaw: number, perimeter?: readonly XZ[]) {
  if(points.length<3 || points.length>10 ||
    !points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<=160&&Math.abs(p.z)<=160)) return;
  const direction=Math.sign(cross(points[0]!,points[1]!,points[2]!));
  if(!direction || !points.every((p,i)=>
    direction*cross(p,points[(i+1)%points.length]!,points[(i+2)%points.length]!)>1e-5)) return;
  const world=points.map(({x,z})=>offset(at,yaw,x,z));
  if(perimeter&&!world.every(p=>pointInPolygon(p,perimeter))) return;
  const walls=world.map((a,i)=>{
    const b=world[(i+1)%world.length]!, x=b.x-a.x, z=b.z-a.z;
    const inv=direction/Math.hypot(x,z);
    return {at:a,nx:-z*inv,nz:x*inv};
  });
  // Consistent local turns can still wind through a star. Every vertex
  // must fit every half-plane of the claimed convex exterior.
  if(world.some(p=>walls.some(w=>(p.x-w.at.x)*w.nx+(p.z-w.at.z)*w.nz< -1e-7))) return;
  return {bounds:boundsOf(world),walls};
}

/** A landscape invitation, not a new city context, asset or terrain plane.
 * Rotate genuine occupied-site coordinates exactly once, after the
 * carriageway, footprint and walking lips all survive native preflight. */
export function signedParkGround(
  id:string,pockets:readonly ParkGroundPocket[],at:XZ,yaw:number,perimeter:readonly XZ[],
  landscape?:ParkGroundLandscape,
): readonly SignedParkGround[] {
  if(!Number.isFinite(yaw)||!Number.isFinite(at.x)||!Number.isFinite(at.z)||perimeter.length!==4)return [];
  const result:SignedParkGround[]=[];
  function nominate(pocket:ParkGroundPocket|ParkGroundLobe, role:ReadonlySet<GroundUse>, cuts?:readonly Shape[]){
    const {id:key,points,coverage,feather,use}=pocket;
    if(!key||result.some(p=>p.id===id+":"+key)||!role.has(use)||
      !Number.isFinite(coverage)||coverage<=0||coverage>1||
      !Number.isFinite(feather)||feather<2||feather>14)return;
    const declared=shape(points,at,yaw,perimeter);
    if(!declared)return;
    result.push({...declared,id:id+":"+key,coverage,feather,use,
      ...(cuts && {cuts:cuts.filter(c=>touches(c.bounds,declared.bounds))})});
  }
  for(const pocket of pockets.slice(0,8))nominate(pocket,uses);
  if(landscape && landscape.lobes.length<=3 && landscape.cuts.length>0 && landscape.cuts.length<=64) {
    const exclusions:Shape[]=[];
    for(const cut of landscape.cuts) {
      const old=shape(cut,at,yaw);
      // Do not claim a broad lawn if any declared solid fails validation.
      // Individual V2 pockets, which already avoided every hard part, stay.
      if(!old)return result;
      exclusions.push({...old,bounds:expand(old.bounds,cutFeather)});
    }
    for(const lobe of landscape.lobes)nominate(lobe,fieldUses,exclusions);
  }
  return result;
}
const inward=(p:XZ, walls:readonly Wall[])=>{
  let depth=Infinity;
  for(const w of walls)depth=Math.min(depth,(p.x-w.at.x)*w.nx+(p.z-w.at.z)*w.nz);
  return depth;
};
const contains=(p:XZ,{min,max}:Bounds)=>p.x>min.x&&p.x<max.x&&p.z>min.z&&p.z<max.z;

/** Scope once per exact page/survey. Sample only signed world positions.
 * Grounds overlap gently; the compact pockets can add their own stronger
 * field where the paths and local plant beds made an independent claim.
 * The cut edge is shared by all broad lobes and cannot become grass where
 * adjacent shoulders, lanes or slabs are absent from the current page. */
export function parkCover(signed: readonly SignedParkGround[], bounds: Bounds): ParkCover | undefined {
  const local=signed.filter(p=>touches(p.bounds,bounds)).sort(compareId);
  if(!local.length)return;
  return {
    meets:b=>local.some(s=>touches(s.bounds,b)),
    at:p=>{
      let detail: Tone|undefined, broad: Tone[]|undefined;
      for(const s of local){
        if(!contains(p,s.bounds))continue;
        const depth=inward(p,s.walls);
        if(depth<=0)continue;
        let weight=s.coverage*falloff(depth/s.feather);
        if(s.cuts){
          let open=1;
          for(const cut of s.cuts)if(contains(p,cut.bounds)){
            open=Math.min(open,falloff(-inward(p,cut.walls)/cutFeather));
            if(!open)break;
          }
          weight*=open;
          if(weight)(broad??=[]).push({use:s.use,weight});
        }else if(!detail||weight>detail.weight){
          detail={use:s.use,weight};
        }
      }
      if(!broad?.length)return detail;
      const fieldWeight=1-broad.reduce((t,s)=>t*(1-s.weight),1);
      const remaining=1-(detail?.weight??0);
      const weight=(detail?.weight??0)+remaining*fieldWeight;
      const mass=broad.reduce((t,tone)=>t+tone.weight,0);
      const tones=broad.map(t=>({...t,weight:remaining*fieldWeight*t.weight/mass}));
      if(detail)tones.push(detail);
      return {use:detail?.use??broad[0]!.use,weight,tones};
    },
  };
}
