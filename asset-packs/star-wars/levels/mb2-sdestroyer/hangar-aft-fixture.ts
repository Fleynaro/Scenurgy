import type { Vec3 } from "@scenurgy/contracts";
import { hangarStripModule, hangarStripPoint, type HangarStrip } from "./hangar-strip";
import { Structure, type Paint, type PanelJoins, type Plane, type Profile } from "./modules";

/** One-sided ceiling light with the two real wall-mounted seats. The
 * other longitudinal edge of the light, and the back of each seat, are
 * open in the original; don't manufacture a second bevel or return. */
export type AftHangarFixture = Readonly<{
  strip: HangarStrip;
  seat: Readonly<{
    /** Lateral interval about the strip's own upper datum. */
    lowerV: number;
    upperV: number;
    below: number;
    above: number;
    backset: number;
    body: Paint;
    return: Paint;
  }>;
}>;

export function aftHangarFixtureModule(w: Structure, o: AftHangarFixture) {
  const { strip: q, seat } = o;
  const { lowerV, upperV, below, above, backset } = seat;
  if (![lowerV, upperV, below, above, backset].every(Number.isFinite)
      || !(lowerV < -q.opening / 2 && upperV > q.lens / 2 && below > q.drop && above > 0 && backset > 0))
    throw new RangeError("Invalid one-sided hangar bearing");
  hangarStripModule(w, q, "left-only");
  const L=q.length, b=-below, h=above, p=(x:number,y:number,v:number)=>hangarStripPoint(q,[x,y,v]);
  const Q=(suffix:string, paint:Paint, a:Vec3,b:Vec3,c:Vec3,d:Vec3)=>{
    const part=q.id+suffix;
    w.stockFace(part,paint,a,b,c);
    w.stockFace(part,paint,a,c,d);
  };
  // Only the two front faces and the low-V returns are surveyed. The
  // roof stock and envelope remain separate owners; emit no duplicate cap.
  Q(".west.bearing",seat.body,p(0,b,lowerV),p(0,h,lowerV),p(0,h,upperV),p(0,b,upperV));
  Q(".east.bearing",seat.body,p(L,b,upperV),p(L,h,upperV),p(L,h,lowerV),p(L,b,lowerV));
  Q(".west.return",seat.return,p(-backset,b,lowerV),p(-backset,h,lowerV),p(0,h,lowerV),p(0,b,lowerV));
  Q(".east.return",seat.return,p(L,b,lowerV),p(L,h,lowerV),p(L+backset,h,lowerV),p(L+backset,b,lowerV));
}

/** The two visible bearing faces become the sole owners of covered rib
 * ends. Reject any shorter, wider, wrong-sided or misaligned rib instead
 * of ceding a potentially visible cap. */
export function aftHangarFixtureJoins(
  o:AftHangarFixture, plane:Plane, p:Profile, depth:number,
):PanelJoins|undefined {
  const q=o.strip, s=Math.sin(q.yaw), c=Math.cos(q.yaw), epsilon=1e-8;
  const eq=(x:number,y:number)=>Math.abs(x-y)<epsilon;
  const local=(u:number, v:number)=>{
    const x=(plane.axis===0?v:u)-q.at[0], z=(plane.axis===0?u:v)-q.at[2];
    return [c*x-s*z,s*x+c*z] as const;
  };
  // This face must look out of the side opposite the actual throat, not
  // use the minus sign indiscriminately for a quarter-turned annex.
  if (!Number.isFinite(depth) || depth<=epsilon || !eq(plane.sign*(plane.axis===0?s:c),-1))
    return undefined;
  const [u0,v0]=local(p[0],plane.at), [u1,v1]=local(p[1],plane.at);
  const a=-q.opening/2, lo=q.at[1]-o.seat.below, hi=q.at[1]+o.seat.above;
  if (!eq(v0,a)||!eq(v1,a) || a<o.seat.lowerV-epsilon || a+depth>o.seat.upperV+epsilon
    || !eq(p[2],q.at[1]) || !eq(p[4],q.at[1]) || p[2]<lo-epsilon || p[4]<lo-epsilon
    || p[3]<=p[2]+epsilon || p[5]<=p[4]+epsilon || Math.max(p[3],p[5])>hi+epsilon) return undefined;
  if (!((eq(u0,0)&&eq(u1,q.length))||(eq(u1,0)&&eq(u0,q.length)))) return undefined;
  return {lowU:[p[2],p[3]],highU:[p[4],p[5]]};
}

export function measuredAftHangarFixtures(scale:number, origin:Vec3):readonly AftHangarFixture[] {
  const m=(n:number)=>n*scale;
  return ([[2136,2068],[2600,2452]] as const).map(([z,low])=>({
    strip:{
      id:"structure.hangar-aft-fixture.z"+z,
      at:[m(1920-origin[0]),m(1432-origin[1]),m(z-origin[2])],
      yaw:0,length:m(2688),opening:m(72),lens:m(24),drop:m(24),
      surround:"bulkhead",face:"hangar-strip",
    },
    seat:{
      lowerV:m(low-z),upperV:m(low+192-z),below:m(728),above:m(40),backset:m(64),
      body:"bulkhead",return:"light",
    },
  }));
}
