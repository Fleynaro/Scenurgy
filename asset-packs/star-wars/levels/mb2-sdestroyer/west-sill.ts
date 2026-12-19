import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint } from "./modules";

type Approach = Readonly<{ at: number; span: number }>;

/** Local u travels from the main deck to the window, v along the sill.
 * Independent exact-width ramps dock to one continuous wall assembly. */
export type WestSillBand = Readonly<{
  id: string;
  at: Vec3;
  yaw: number;
  span: number;
  approaches: readonly Approach[];
  rampRun: number;
  rampRise: number;
  bevelRun: number;
  bevelRise: number;
  treadRun: number;
  riserRise: number;
  shelfRun: number;
  kneeRise: number;
  finish: Readonly<{ ramp: Paint; return: Paint; tread: Paint; shelf: Paint }>;
}>;

export function westSillPoint(o: WestSillBand, [u, h, v]: Vec3): Vec3 {
  const c=Math.cos(o.yaw), s=Math.sin(o.yaw);
  return [o.at[0]+c*u+s*v,o.at[1]+h,o.at[2]-s*u+c*v];
}

/** Source-height stations shared with layout checks. This is passive
 * contact stock, not a gameplay path to the shelf or an exterior bridge. */
export function westSillStations(o: WestSillBand) {
  const r=o.rampRun, b=r+o.bevelRun, t=b+o.treadRun, h=o.rampRise+o.bevelRise;
  return {
    ramp: [r,o.rampRise],
    bevel: [b,h],
    tread: [t,h],
    sill: [t,h+o.riserRise],
    opening: [t+o.shelfRun,h+o.riserRise],
  } as const;
}

export function westSillModule(w: Structure, o: WestSillBand) {
  const spans=[o.span,o.rampRun,o.rampRise,o.bevelRun,o.bevelRise,o.treadRun,o.riserRise,o.shelfRun,o.kneeRise];
  if(!o.at.every(Number.isFinite)||!Number.isFinite(o.yaw)||!spans.every(s=>Number.isFinite(s)&&s>0)
      ||o.kneeRise>o.riserRise)throw new RangeError("Invalid west sill section");
  const s=westSillStations(o), w2=o.span/2, id=o.id;
  const intervals=o.approaches.map(({at,span})=>[at-span/2,at+span/2] as const).sort(([a],[b])=>a-b);
  if(intervals.some(([a,b],i)=>!Number.isFinite(a)||!Number.isFinite(b)
      ||!(b>a&&a>=-w2&&b<=w2)||(i>0&&a<intervals[i-1]![1])))
    throw new RangeError("Overlapping or out-of-band west approach");
  const P=(u:number,h:number,v:number)=>westSillPoint(o,[u,h,v]);
  const q=(key:string,paint:Paint,a:Vec3,b:Vec3,c:Vec3,d:Vec3)=>{
    w.stockFace(id+"."+key,paint,a,b,c);
    w.stockFace(id+"."+key,paint,a,c,d);
  };
  const S=(key:string,paint:Paint,[lo,h0]:readonly [number,number],[hi,h1]:readonly [number,number],a=-w2,b=w2)=>
    q(key,paint,P(lo,h0,a),P(lo,h0,b),P(hi,h1,b),P(hi,h1,a));
  for(const [i,[a,b]] of intervals.entries()){
    S("ramp.r"+i,o.finish.ramp,[0,0],s.ramp,a,b);
    w.stockFace(id+".cheek.r"+i+".a","bulkhead",P(0,0,a),P(s.ramp[0],s.ramp[1],a),P(s.ramp[0],0,a));
    w.stockFace(id+".cheek.r"+i+".b","bulkhead",P(0,0,b),P(s.ramp[0],0,b),P(s.ramp[0],s.ramp[1],b));
  }
  // Source X1216 is a continuous toe wall; only the exposed gaps get
  // faces. The low ramps already close its hidden intervals. This joins
  // the bevel all the way to finished ground without an arbitrary volume.
  const edges=[-w2,...intervals.flat(),w2];
  const [u0,h0]=s.ramp;
  for(let i=0;i<edges.length;i+=2) {
    const a=edges[i]!, b=edges[i+1]!;
    if(b-a>1e-8)
      q("toe-panel.s"+(i/2),"bulkhead",P(u0,0,a),P(u0,0,b),P(u0,h0,b),P(u0,h0,a));
  }
  // The upper surfaces are each authored once for the whole stable band.
  // At X1176 the older continuous wall owns the taller sill face. No caps
  // at the band ends or outside the real window interrupt the opening.
  S("bevel",o.finish.return,s.ramp,s.bevel);
  S("tread",o.finish.tread,s.bevel,s.tread);
  S("shelf",o.finish.shelf,s.sill,s.opening);
  const [u,h]=s.bevel;
  q("edging","conduit",P(u,h,-w2),P(u,h,w2),P(u,h+o.kneeRise,w2),P(u,h+o.kneeRise,-w2));
}

/** Central flat Y136 band, z=[−2936,−1784]. The north and south tapered
 * window sections are different survey pieces and are not inferred. */
export function measuredWestSillBand(scale:number,o:Vec3): WestSillBand {
  const u=(n:number)=>n*scale;
  return {
    id:"structure.west-sill.opening-mid",at:[u(1344-o[0]),u(8-o[1]),u(-2360-o[2])],yaw:Math.PI,
    span:u(1152),approaches:[{at:u(-384),span:u(192)},{at:0,span:u(192)},{at:u(384),span:u(192)}],
    rampRun:u(128),rampRise:u(64-8),bevelRun:u(32),bevelRise:u(112-64),
    treadRun:u(8),riserRise:u(136-112),shelfRun:u(136),kneeRise:u(8),
    finish:{ramp:"plate",return:"grate",tread:"conduit",shelf:"apron"},
  };
}
