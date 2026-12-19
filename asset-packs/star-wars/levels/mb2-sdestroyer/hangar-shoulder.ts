import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint, type PanelJoins, type Plane, type Profile } from "./modules";

type Rim = Readonly<{ east: number; south: number; north: number }>;

export type HangarShoulder = Readonly<{
  id: string;
  /** Open end at U=0; no face is emitted across it. */
  at: Vec3;
  yaw: number;
  run: number;
  span: number;
  lip: Rim;
  bevel: number;
  rise: number;
  mount: number;
  finishes: readonly [lower: Paint, bevel: Paint, mount: Paint];
}>;

export function hangarShoulderPoint(o: HangarShoulder, [u, y, v]: Vec3): Vec3 {
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  return [o.at[0] + c*u + s*v, o.at[1] + y, o.at[2] - s*u + c*v];
}

const sections = (o: HangarShoulder) => {
  const { east, south, north } = o.lip;
  return {
    outer: { east: o.run, south: 0, north: o.span },
    lip: { east: o.run-east, south, north: o.span-north },
    inner: { east: o.run-east-o.bevel, south: south+o.bevel, north: o.span-north-o.bevel },
  };
};

/** One open shoulder with different widths on each lower edge. The three
 * mitered stages transition between existing outer walls and native roof.
 * Keep their separate signed finishes; do not add a centre or end panel. */
export function hangarShoulderModule(w: Structure, o: HangarShoulder) {
  const { run, span, lip, bevel, rise, mount } = o;
  const { outer, lip: rim, inner } = sections(o);
  if (![...o.at,o.yaw,run,span,lip.east,lip.south,lip.north,bevel,rise,mount].every(Number.isFinite) ||
      !(lip.east>0&&lip.south>0&&lip.north>0&&bevel>0&&rise>0&&mount>0&&inner.east>0&&inner.south<inner.north))
    throw new RangeError("Invalid open hangar shoulder");
  const P = (u:number,y:number,v:number) => hangarShoulderPoint(o,[u,y,v]);
  const patch = (suffix:string, mat:Paint, a:Vec3,b:Vec3,c:Vec3,d:Vec3) => {
    const id=o.id+"."+suffix;
    w.stockFace(id,mat,a,b,c);
    w.stockFace(id,mat,a,c,d);
  };
  const join = (label:string, material:Paint, a:Rim, b:Rim, ya:number, yb:number) => {
    // Identical endpoints at both diagonal miters, including the upright
    // portion where the coplanar ends of adjoining rib stock are culled.
    const S=(r:Rim,y:number)=>[P(0,y,r.south),P(r.east,y,r.south)] as const;
    const N=(r:Rim,y:number)=>[P(0,y,r.north),P(r.east,y,r.north)] as const;
    const [s0,s1]=S(a,ya),[s2,s3]=S(b,yb),[n0,n1]=N(a,ya),[n2,n3]=N(b,yb);
    patch(label+".south",material,s0,s1,s3,s2);
    patch(label+".east",material,s1,n1,n3,s3);
    patch(label+".north",material,n1,n0,n2,n3);
  };
  join("plate",o.finishes[0],outer,rim,0,0);
  join("bevel",o.finishes[1],rim,inner,0,rise);
  join("mount",o.finishes[2],inner,inner,rise,rise+mount);
}

/** Only the hidden procedural end of a perpendicular rib can cede its
 * face. The visible face of the new eastern mount must wholly enclose the
 * candidate, with all four cap vertices on the same constructed plane.
 * Arbitrary-yaw, reversed, partial and over-deep candidates retain stock. */
export function hangarShoulderJoins(o: HangarShoulder, q: Plane, p: Profile, depth:number): PanelJoins|undefined {
  const eps=1e-7, c=Math.cos(o.yaw), s=Math.sin(o.yaw), {inner}=sections(o);
  if (!Number.isFinite(depth)||depth<=eps||Math.abs(c*s)>eps) return undefined;
  const local=(plane:number,along:number)=>{
    const x=(q.axis===0?plane:along)-o.at[0],z=(q.axis===0?along:plane)-o.at[2];
    return [c*x-s*z,s*x+c*z] as const;
  };
  const y0=o.at[1]+o.rise, y1=y0+o.mount;
  for (const [side,edge,other,lo,hi] of [["lowU",p[0],p[1],p[2],p[3]],["highU",p[1],p[0],p[4],p[5]]] as const) {
    if (!(lo>=y0-eps&&hi<=y1+eps&&hi-lo>eps)) continue;
    const [u,v]=local(q.at,edge), [u0,v0]=local(q.at-q.sign*depth,edge);
    if (Math.abs(u-inner.east)>eps||Math.abs(u0-inner.east)>eps||local(q.at,other)[0]>=inner.east-eps) continue;
    if (Math.abs(v-v0)<=eps||Math.min(v,v0)<inner.south-eps||Math.max(v,v0)>inner.north+eps) continue;
    return { [side]: [lo,hi] };
  }
  return undefined;
}

export function measuredHangarShoulder(scale:number,origin:Vec3):HangarShoulder {
  const m=(n:number)=>n*scale;
  return {
    id:"structure.hangar-shoulder.west",
    at:[m(1176-origin[0]),m(1216-origin[1]),m(-4088-origin[2])],yaw:0,
    run:m(3472),span:m(3424),lip:{east:m(64),south:m(40),north:m(64)},
    bevel:m(192),rise:m(192),mount:m(64),
    finishes:["soffit-plate","soffit-return","soffit-mount"],
  };
}
