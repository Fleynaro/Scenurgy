import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Track } from "./battle";
import type { FlourishPhase } from "./stage-pass";

const tau = 2 * Math.PI;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// These are exaggerated stage curves for a fictional arena. They do not
// receive opposing ships, projectiles, resolved outcomes, or a camera.
const forms = [
  { bend: .055, sweep: .010, pitch: 1.05 },
  { bend: .019, sweep: .052, pitch: .93 },
  { bend: .046, sweep: -.038, pitch: 1.18 },
] as const;
const cycle=(a:number,period:number)=>(a%period+period)%period;
const sample=(a:readonly number[],i:number)=>{
  const v=a[i];
  if(v===undefined)throw RangeError("Missing wing stage timing entry.");
  return v;
};

// A C² blend of neighboring interval limits, integrated on [0,1].
// Inversion of that integral supplies an analytic time derivative.
const blend=(s:number)=>s**3*(10+s*(-15+6*s));
const area=(s:number)=>s**4*(2.5+s*(-3+s));

/** @param lower - Proven local lower bounds on seconds per radian.
 * @param phase - Seeded angular phase at zero session time.
 * @returns A periodic continuously timed artistic route. Each bin's two
 * edge values meet at the maximum of the adjacent floors, so the blend
 * never breaks the proven local limits and never snaps when one is hit. */
function clock(lower:readonly number[],phase:number){
  const bins=lower.length,da=tau/bins;
  const edges=lower.map((v,i)=>Math.max(v,sample(lower,(i+bins-1)%bins)));
  const enter=[0];
  function at(i:number,s:number){
    const a=sample(edges,i),d=sample(edges,(i+1)%bins)-a;
    return da*(a*s+d*area(s));
  }
  for(let i=0;i<bins;i++)enter.push(sample(enter,i)+at(i,1));
  const period=sample(enter,bins);
  const x=cycle(phase,tau)/da,j=Math.min(bins-1,Math.floor(x));
  const entry=sample(enter,j)+at(j,x-j);
  return (seconds:number)=>{
    const raw=entry+seconds,time=cycle(raw,period);
    let lo=0,hi=bins;
    while(hi-lo>1){
      const mid=(lo+hi)>>>1;
      if(sample(enter,mid)<=time)lo=mid;else hi=mid;
    }
    const wanted=time-sample(enter,lo);
    // Fixed, bounded monotonic inversion. No external clocks or mutable
    // playback cursor: a direct seek and fixed-step replay have equal poses.
    let a=0,b=1;
    for(let i=0;i<37;i++){
      const mid=(a+b)/2;
      if(at(lo,mid)<wanted)a=mid;else b=mid;
    }
    const s=(a+b)/2,start=sample(edges,lo),end=sample(edges,(lo+1)%bins);
    return {a:da*(lo+s),rate:1/(start+(end-start)*blend(s)),circuit:Math.floor(raw/period)};
  };
}

export interface WingScene {
  readonly family: 0 | 1 | 2;
  readonly side: -1 | 1;
  readonly width: number;
  readonly depth: number;
  readonly bias: number;
  readonly rise: number;
  readonly pace: number;
  readonly turn: number;
  readonly laneAspect: number;
  readonly phase: number;
  readonly shapePhase: number;
  readonly movePhase: number;
  readonly drift: number;
  readonly step: number;
  readonly bank: number;
}

/** A brief authored flourish in stage time. Position, slope and curvature
 * all meet the unmodified curve at the boundaries of the interval. */
function step(a: number, span: number) {
  const x = a / span;
  if (Math.abs(x) >= 1) return [0, 0, 0] as const;
  const c = 1 - x * x;
  return [c * c * c, -6 * x * c * c / span, -6 * c * (1 - 5*x*x)/(span*span)] as const;
}

/** @param o - One wing token's seeded art parameters in metres/radians.
 * @returns Its periodic stage drawing and analytic tangent. All seeds use
 * the same code in Fleet and Observe. This is motion, not a score outcome. */
export function wingScene(o: WingScene): Track {
  const f = forms[o.family], aspect = (.16 + .86*o.laneAspect) * f.pitch;
  const rise = .80*o.rise / o.width;
  const span = 1.08 + .16 * o.drift;
  // The lateral flourish is relative to the authored track itself: no
  // state can trigger it, and no nearby token can change its direction.
  const du = Math.cos(o.movePhase), dv = -aspect * Math.sin(o.movePhase);
  const len = Math.hypot(du, dv);
  const bx = -dv / len * o.step, bz = du / len * o.step, by = o.step * .26;
  const roll = .18 + .23 * o.bank;
  const angular = (a: number) => {
    const s = Math.sin(a), c = Math.cos(a), b = 2*a+o.shapePhase;
    const sb = Math.sin(b), cb = Math.cos(b);
    const q = step(wrap(a-o.movePhase),span);
    return {
      point: [s+f.bend*sb+bx*q[0],rise*sb+by*q[0],aspect*c+f.sweep*cb+bz*q[0]] as const,
      tangent: [c+2*f.bend*cb+bx*q[1],2*rise*cb+by*q[1],-aspect*s-2*f.sweep*sb+bz*q[1]] as const,
      bend: [-s-4*f.bend*sb+bx*q[2],-4*rise*sb+by*q[2],-aspect*c-4*f.sweep*cb+bz*q[2]] as const,
      bank: o.side * (.18*Math.sin(a+o.shapePhase)+roll*span*q[1]/1.72),
      rollRate: .18*Math.cos(a+o.shapePhase)+roll*span*q[2]/1.72,
    };
  };

  // A sample alone can miss an unusually narrow bend. Fill the half-bin
  // gaps with analytic derivative envelopes, once per occurrence at setup.
  const bins=128, half=Math.PI/bins;
  const bump = Math.hypot(bx,by,bz);
  const d2 = Math.hypot(1+4*Math.abs(f.bend),4*rise,aspect+4*Math.abs(f.sweep)) + 6*bump/span**2;
  const d3 = Math.hypot(1+8*Math.abs(f.bend),8*rise,aspect+8*Math.abs(f.sweep)) + 48*bump/span**3;
  const tangentBlur=d2*half,bendBlur=d3*half;
  const delays:number[]=[];
  const rollBlur=(.18+roll*48/(1.72*span*span))*half;
  for(let i=0;i<bins;i++){
    const angle=(i+.5)*tau/bins,r=angular(angle);
    const [x,y,z]=r.tangent,[u,v,w]=r.bend;
    const length=Math.hypot(x,y,z), planar=Math.hypot(x,z), horizontalBend=Math.hypot(u,w);
    if(planar<=tangentBlur)throw RangeError("Invalid fictional wing-stage tangent.");
    // Yaw is about Up, pitch about the yawed X. Bound them separately;
    // counting a horizontal change twice would make the sweep sluggish.
    const yaw=(Math.abs(x*w-z*u)+planar*bendBlur+horizontalBend*tangentBlur
      + tangentBlur*bendBlur)/(planar-tangentBlur)**2;
    const planarRate=(x*u+z*w)/planar;
    const radialBlur=bendBlur+2*horizontalBend*tangentBlur/(planar-tangentBlur);
    const pitch=(Math.abs(planar*v-y*planarRate)+planar*bendBlur+Math.abs(v)*tangentBlur
      + tangentBlur*bendBlur+Math.abs(y)*radialBlur+Math.abs(planarRate)*tangentBlur
      + tangentBlur*radialBlur)/(length-tangentBlur)**2;
    // Only the nearby bend gets its extra time. The calmer sweep keeps
    // moving rather than spending the complete circuit at its worst corner.
    const tempo=o.pace*(.87+.09*Math.sin(angle+o.shapePhase));
    delays.push(Math.max(o.width*(length+tangentBlur)/tempo,
      (Math.hypot(yaw,pitch)+Math.abs(r.rollRate)+rollBlur)/(o.turn*.83)));
  }
  const timing=clock(delays,o.phase);
  const pose:Track=t=>{
    const {a,rate}=timing(t);
    const q=angular(a);
    const speed=rate*o.width;
    const dx=o.side*q.tangent[0]*speed,dy=q.tangent[1]*speed,dz=q.tangent[2]*speed;
    return {
      position:new Vector3(o.side*q.point[0]*o.width,o.bias+q.point[1]*o.width,o.depth+q.point[2]*o.width),
      velocity:new Vector3(dx,dy,dz),
      rotation:Quaternion.RotationYawPitchRoll(Math.atan2(dx,dz),Math.atan2(-dy,Math.hypot(dx,dz)),q.bank),
    };
  };
  // The clock occasionally rewards an *existing* arcade animation. This
  // marker cannot alter its motion and doesn't receive actors or game events.
  const flourish=(t:number):FlourishPhase | undefined=>{
    const {a,circuit}=timing(t), diff=a-o.movePhase, local=wrap(diff);
    if(Math.abs(local)>=span)return undefined;
    return {serial:circuit+Math.round(diff/tau), strength:step(local,span)[0]};
  };
  return Object.assign(pose,{flourish});
}
