import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, radians, sub, type Metal, type Piece, type Put as Emit, type Detail } from "../../shared/sheet-metal";
import type { Finish, Role } from "./identity";
import type { NimbusControls as P } from "./parameters";
export type Cut = Piece<P,Role,Finish>;
export type Put = Emit<P,Role,Finish>;
export type Yard = Metal<P,Finish>;
export const sides = [-1,1] as const;
export const name = (side:number)=> side<0?"port":"starboard";
/** Metres. +Z forward; the aft outlet and the tip span [-3.95, 3.95].
 * Scale all points, including each pivot, exactly once at publication. */
export const scale = (p:P)=>p.length/7.9;
/** Independent curve budget: observer quality must not author a different part tree. */
export const sample = (q?:GalleryGeometryQuality)=> q==="ultra"? 32 : q==="high"? 24 : q==="eco"? 12 : 16;
/** @param a - Rotation in radians; +Y turns toward +Z. */
export const pitch = ([x,y,z]:Vec3,a:number):Vec3=>[x,y*Math.cos(a)-z*Math.sin(a),y*Math.sin(a)+z*Math.cos(a)];
/** Named fractions shared by the immutable recipe, the live stroke and tests.
 * Keep the hull high until the lower vanes have cleared the landing envelope. */
export const fold=[0,.68] as const, deploy=[.38,.76] as const, settle=[.76,1] as const;
const step=(u:number,[a,b]:readonly[number,number])=>Math.max(0,Math.min(1,(u-a)/(b-a)));
/** @param p - Admitted controls. @returns Drawing axes in unscaled metres.
 * The side photograph puts the drum about 3/4 of the length aft of the tip.
 * All four hinges are on short fixed hub rockers, not on the hull centreline.
 * In flight the model floats at a 3.9 m bearing height so the widest blade's
 * swept radius (under 3.7 m) always clears the reference deck. */
export function frame(p:P){
  const t=p.park/100, lift=3.9-p.stance, h=3.9-lift*step(t,settle);
  const at=(x:number,y:number,z:number):Vec3=>[x,h+y,z];
  const hub=(d:number)=>at(d*p.beam/2,0,-1.92);
  const blade=(d:number,e:number)=>{
    const id=name(d)+(e<0?".lower":".upper");
    const pivot=add(hub(d),[0,e*.73,-.30]), swing=-e*radians(108), a=swing*step(t,fold), b=radians(p.cant);
    // Positive radial distance draws *either* blade away from the drum;
    // a slight inboard cant remains rigid even when the leaf folds aft.
    const axis=pitch([-d*Math.sin(b),e*Math.cos(b),0],a);
    const normal=pitch([d*Math.cos(b),e*Math.sin(b),0],a);
    const chord=pitch([0,0,1],a);
    const point=(r:number,z:number,x=0)=>add(pivot,add(mul(axis,r*p.span/100),add(mul(chord,z*p.chord/100),mul(normal,x))));
    return {id,pivot,swing,point,axis,normal,chord,a};
  };
  // Three feet are an interpretation. Roll each level shoe *with* its leg
  // around the top trunnion. The stowed strut nests longitudinally under
  // the solid prow / outboard cheeks, never in the empty pilot well.
  const leg=(d:number)=>{
    const bow=d===0, id=bow?"fore":name(d)+".aft", side=bow?1:-1;
    const top=at(.815*d,bow?.08:-.10,bow?1.94:-2.40);
    const base:Vec3=[top[0],h-p.stance+.045,bow?2.51:-2.91];
    const offset=sub(base,top), travel=side*(Math.PI/2+Math.atan2(Math.abs(offset[2]),-offset[1]));
    const a=travel*(1-step(t,deploy));
    const toe=add(top,pitch(offset,a));
    return {id,top,toe,a,travel};
  };
  const hinge=at(.48,.595,-1.05), angle=-radians(p.canopy);
  const roll=([x,y,z]:Vec3):Vec3=>[x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),z];
  const open=(point:Vec3)=>add(hinge,roll(sub(point,hinge)));
  const seat=at(0,.091,-1.27+p.slide/1000), eye=add(seat,[0,.702,-.025]);
  return {at,h,hub,blade,legs:[leg(0),leg(-1),leg(1)],lift,open,roll,hinge,angle,seat,eye};
}
export type Frame=ReturnType<typeof frame>;
/** @param c - Box centre. @param size - Complete lengths. @param a - Pitch about +X.
 * Thin stampings retain separate identities even in one metal draw. */
export function box(put:Put,id:string,role:Role,parent:string,coat:Finish,c:Vec3,size:Vec3,through:Detail=2,a=0){
  put(id,role,parent,c,coat,m=>{m.box(c,size,a);},through);
}
/** @param a - First centre. @param b - Last centre. @param r - Start radius.
 * @param end - Optional second radius for a tapered member. */
export function rod(put:Put,id:string,role:Role,parent:string,coat:Finish,a:Vec3,b:Vec3,r:number,through:Detail=2,end=r){
  put(id,role,parent,mid(a,b),coat,m=>{m.tube(a,b,r,end,m.n(10,7,5));},through);
}
/** Close two homologous, convex station loops. Their mean gives an interior
 * point for each cap fan and exterior hints for the belt. Both mirrored
 * halves use the same winding-independent writer. No zero-area return. */
export function loft(m:Yard,a:readonly Vec3[],b:readonly Vec3[]){
  if (a.length < 3 || a.length !== b.length)
    throw RangeError("Nimbus loft needs matching station loops");
  const centre=(ring:readonly Vec3[])=>mul(ring.reduce(add),1/ring.length);
  const u=centre(a),v=centre(b),inside=mid(u,v);
  for(let i=0;i<a.length;i++){
    const j = (i + 1) % a.length, x = a[i], y = a[j], q = b[i], r = b[j];
    if (!x || !y || !q || !r) throw RangeError("Missing Nimbus loft station point");
    m.sheet(sub(u,v),u,x,y);
    m.sheet(sub(v,u),v,r,q);
    m.sheet(sub(mid(mid(x,y),mid(q,r)),inside),x,y,r,q);
  }
}
