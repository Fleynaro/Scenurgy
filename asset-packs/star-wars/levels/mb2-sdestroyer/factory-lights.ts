import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail, type Paint } from "./modules";

/** A horizontal station: level y, full u band, and half depth in v. */
type Station = readonly [y: number, fromU: number, toU: number, halfV: number];
type Prism = readonly [lo: Vec3, hi: Vec3];
type Practical = NonNullable<GalleryStage["lights"]>[number];

export type FactoryLight = Readonly<{
  id: string;
  at: Vec3;
  /** Conventional source Y quaternion yaw; the lamp head is on local −U. */
  yaw: number;
  foot: Prism;
  mast: readonly Station[];
  arm: readonly Station[];
  cap: Prism;
  lowerLens: Prism;
  upperLens: Prism;
  tint: number;
  intensity: number;
  range: number;
}>;

export function factoryLightPoint(p: FactoryLight, [u, h, v]: Vec3): Vec3 {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return [p.at[0] + c*u + s*v, p.at[1] + h, p.at[2] - s*u + c*v];
}

function profileFaces(ring: readonly Vec3[], other: readonly Vec3[], q: (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => void) {
  for (let i=0; i<ring.length; i++) {
    const j=(i+1)%ring.length;
    q(ring[i]!,ring[j]!,other[j]!,other[i]!);
  }
}

/** Industrial bent standard with two light covers on one asymmetric head.
 * The permanent footprint and collision do not change with geometry LOD.
 * At Far an eight-triangle metal/lens draw replaces the hidden details,
 * while contact still follows the same source-sized physical support. */
export function factoryLightModule(w: Structure, p: FactoryLight, lod: Detail) {
  const { id, foot, mast, arm, cap, lowerLens, upperLens }=p;
  if (!Number.isFinite(p.yaw) || !p.at.every(Number.isFinite) || mast.length<2 || arm.length<2)
    throw new RangeError("Invalid factory light mount");
  const far=lod===2, P=(x:number,y:number,z:number)=>factoryLightPoint(p,[x,y,z]);
  const quad=(name:string,paint:Paint,a:Vec3,b:Vec3,c:Vec3,d:Vec3,solid:boolean,draw=!far)=>{
    if (draw) {
      if (solid) {
        w.stockFace(id+"."+name,paint,a,b,c);
        w.stockFace(id+"."+name,paint,a,c,d);
      } else {
        w.panel(id+"."+name,paint,a,b,c,d);
      }
    } else if (solid) {
      w.contactOnlyFace(a,b,c);
      w.contactOnlyFace(a,c,d);
    }
  };
  const ring=(a:number,b:number,y:number,u:number,v:number)=>[
    P(a,y,u),P(b,y,u),P(b,y,v),P(a,y,v),
  ] as const;
  const top=(r:readonly Vec3[])=>[r[0]!,r[3]!,r[2]!,r[1]!] as const;
  const box=(name:string,materials:Paint,[[a,y,u],[b,h,v]]:Prism,solid:boolean,bottom=true)=>{
    if (!(b>a&&h>y&&v>u)) throw new RangeError("Crossed factory shell");
    const l=ring(a,b,y,u,v),r=ring(a,b,h,u,v);
    profileFaces(l,r,(a,b,c,d)=>quad(name,materials,a,d,c,b,solid));
    quad(name,materials,...top(r),solid);
    if(bottom)quad(name,materials,...l,solid);
  };
  const loft=(name:string,bands:readonly Station[],paint:Paint)=>{
    const shape=(q:Station)=>{
      const [h,a,b,d]=q;
      if(!(b>a&&d>0&&q.every(Number.isFinite)))throw new RangeError("Crossed lamp station");
      return ring(a,b,h,-d,d);
    };
    for(let k=1;k<bands.length;k++){
      if(!(bands[k]![0]>bands[k-1]![0]))throw new RangeError("Disordered lamp stations");
      profileFaces(shape(bands[k-1]!),shape(bands[k]!),(a,b,c,d)=>quad(name,paint,a,d,c,b,true));
    }
    quad(name,paint,...top(shape(bands.at(-1)!)),true);
  };
  // Foot terminates on the hangar plate; no two coincident floor faces.
  box("foot","frame",foot,true,false);
  loft("mast",mast,"conduit");
  loft("brace",arm,"bulkhead");
  box("housing","frame",cap,true);
  if(!far) {
    box("lens.lower","diffuser",lowerLens,false,false);
    box("lens.upper","light",upperLens,false,false);
    return;
  }
  const [lo,hi]=foot;
  const [h,,x1]=mast.at(-1)!;
  const [[a,y,v],[,,z]]=lowerLens;
  const seamY=cap[1][1], nearLip=P(a,seamY,v), farLip=P(a,seamY,z);
  const base=[P(lo[0],0,lo[2]),P(hi[0],0,lo[2]),P(0,0,hi[2])];
  const tip=[nearLip,P(x1,h,0),farLip];
  profileFaces(base,tip,(a,b,c,d)=>quad("silhouette","conduit",a,d,c,b,false,true));
  // The Far head shares this actual metal edge. Its one diffuse strip
  // therefore cannot appear detached from the thinner stock at distance.
  quad("lens.lower","diffuser",nearLip,P(a,y,v),P(a,y,z),farLip,false,true);
}

export function factoryPractical(p: FactoryLight): Practical {
  const [[x,y,z],[u,,v]]=p.lowerLens, c=Math.cos(p.yaw), s=Math.sin(p.yaw);
  // The bulb is on the lower mask. Bias inward/downward to aim at the
  // marked bay, not up into the pole or sideways into the housing.
  const toward=-0.34, drop=-Math.sqrt(1-toward*toward);
  return {
    id:p.id+".practical", at:factoryLightPoint(p,[(x+u)/2,y-0.025,(z+v)/2]),
    color:p.tint, intensity:p.intensity, range:p.range,
    beam:{ direction:[toward*c,drop,-toward*s], angle:Math.PI*0.47 },
  };
}

/** Native gallery preview pool, not a new dynamic feature for World.
 * The caller's eye selects at most two true bulbs across all rooms.
 * Four emissive fixtures never imply four per-scene dynamic light nodes. */
export function budgetLevelPracticals(eye: Vec3, candidates: readonly Practical[]): Practical[] {
  if (!eye.every(Number.isFinite)) throw new RangeError("Invalid level lighting viewpoint");
  return candidates.flatMap((p)=>{
    const d=p.at.reduce((q,x,i)=>q+(x-eye[i]!)**2,0);
    if(![d,p.range,p.intensity].every(Number.isFinite)||d>=p.range*p.range||p.range<=0||p.intensity<=0)return [];
    const score=Math.round(1e6*p.intensity/(1+d));
    return [{p,score}];
  }).sort((a,b)=>b.score-a.score||(a.p.id??"").localeCompare(b.p.id??"")).slice(0,2).map(({p})=>p);
}

/** Four named source standards. Only their shared profile measurements
 * and four authored transforms survive import; materials/lenses are new. */
export function measuredFactoryLights(scale:number,o:Vec3): readonly FactoryLight[]{
  const u=(n:number)=>n*scale;
  const V=([x,y,z]:Vec3):Vec3=>[u(x),u(y),u(z)];
  const box=(lo:Vec3,hi:Vec3):Prism=>[V(lo),V(hi)];
  const station=([y,a,b,d]:Station):Station=>[u(y),u(a),u(b),u(d)];
  const foot=box([-35,0,-24.703125],[35,3.5,24.703125]);
  const mast: readonly Station[]=[
    [3.5,0.73,35,10.83],[38,25.38,53.984375,10.83],[189.53125,-25.92,-14.22,7.80],
  ];
  const arm: readonly Station[]=[
    [3.5,-30.44,0.72,9.17],[32.5,8.06,22,8.67],[102,-2.9,4.3,7.28],
    [121,-12.81,-4.8,6.69],[184.25,-53.625,-29.0,5.55],
  ];
  const cap=box([-53.625,182.20,-5.55],[-26.89,189.14,5.55]);
  const lowerLens=box([-50.96875,174.15625,-4.28125],[-32.046875,182.234375,4.15625]);
  const upperLens=box([-50.859375,189.09375,-4.265625],[-32.125,192.328125,4.140625]);
  const placements=[
    [2944,-2624,Math.PI/4],[2944,-2176,-Math.PI/4],
    [2496,-2176,-3*Math.PI/4],[2496,-2624,3*Math.PI/4],
  ] as const;
  return placements.map(([x,z,yaw],i):FactoryLight=>({
    id:"structure.factory-light.n000"+(2+i), at:V([x-o[0],8-o[1],z-o[2]]), yaw,
    foot,mast:mast.map(station),arm:arm.map(station),cap,lowerLens,upperLens,
    tint:0xe5edff, intensity:74, range:7.5,
  }));
}
