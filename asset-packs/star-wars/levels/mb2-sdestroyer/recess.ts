import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint, type Plane, type Profile } from "./modules";

type Plan = readonly [u: number, v: number];

export type Recess = Readonly<{
  id: string;
  /** Bottom datum of the lining. This passive shell has no powered platform. */
  at: Vec3;
  yaw: number;
  width: number;
  length: number;
  corner: number;
  rise: number;
  liningDepth: number;
  floorFlange: number;
  lining: Paint;
  floor: Paint;
  /** Optional structural tie joining the independent lining to its upper deck. */
  collar?: Readonly<{ rise: number; face: Paint; liner: Paint }>;
}>;

export function recessPoint(o: Recess, [u, y, v]: Vec3): Vec3 {
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  return [o.at[0] + c*u + s*v, o.at[1] + y, o.at[2] - s*u + c*v];
}

function octagon(w: number, d: number, r: number): readonly Plan[] {
  return [
    [-w+r,-d], [w-r,-d], [w,-d+r], [w,d-r],
    [w-r,d], [-w+r,d], [-w,d-r], [-w,-d+r],
  ];
}

function rings(o: Recess) {
  const w=o.width/2, d=o.length/2, s=o.liningDepth, r=o.corner;
  if (![...o.at,o.yaw,w,d,s,r,o.rise,o.floorFlange].every(Number.isFinite)
      || (o.collar && !(Number.isFinite(o.collar.rise) && o.collar.rise>0))
      || !(r>0&&r<Math.min(w,d)&&s>0&&o.rise>0&&o.floorFlange>=s)) {
    throw new RangeError("Invalid chamfered recess");
  }
  // Expanding the rectangle on each side by s moves a 45-degree cut line by
  // sqrt(2)*s, not by 2*s. The miter therefore maintains true normal thickness.
  return { inner:octagon(w,d,r), outer:octagon(w+s,d+s,r+(2-Math.SQRT2)*s) };
}

/** Exact replacement for the four inward axial survey faces, only at full
 * height, matching thickness and matching end stations. An adjacent or
 * reversed wall never ceded to the liner through approximate intersection. */
export function ownsRecessWall(o: Recess, q: Plane, p: Profile, depth: number): boolean {
  const near=(a:number,b:number)=>Math.abs(a-b)<1e-8;
  if(!near(depth,o.liningDepth))return false;
  const lo=o.at[1], hi=lo+o.rise;
  if(!near(p[2],lo)||!near(p[4],lo)||!near(p[3],hi)||!near(p[5],hi))return false;
  const {inner}=rings(o);
  const along=q.axis===0?2:0;
  return inner.some(([u,v],i)=>{
    const [s,t]=inner[(i+1)%inner.length]!;
    const a=recessPoint(o,[u,0,v]), b=recessPoint(o,[s,0,t]);
    if(!near(a[q.axis],q.at)||!near(b[q.axis],q.at))return false;
    const delta=b[along]-a[along];
    const inward=Math.sign(q.axis===0?-delta:delta);
    return inward===q.sign&&near(p[0],Math.min(a[along],b[along]))
      &&near(p[1],Math.max(a[along],b[along]));
  });
}

export function recessModule(w: Structure, o: Recess) {
  const {inner,outer}=rings(o);
  const P=([u,v]: Plan,y:number)=>recessPoint(o,[u,y,v]);
  const {rise, lining, liningDepth, collar}=o;
  const emit=(id:string, paint:Paint, a:Vec3,b:Vec3,c:Vec3,d:Vec3)=>{
    w.stockFace(id,paint,a,b,c);
    w.stockFace(id,paint,a,c,d);
  };
  for(const [i,a] of inner.entries()) {
    const j=(i+1)%inner.length, b=inner[j]!, oa=outer[i]!, ob=outer[j]!;
    const key=o.id+".side."+i;
    // The visible direction points into the octagon. The outside stock
    // uses the opposite normal; its miter never invades the upper opening.
    emit(key+".lining",lining,P(a,0),P(b,0),P(b,rise),P(a,rise));
    emit(key+".back",lining,P(ob,0),P(oa,0),P(oa,rise),P(ob,rise));
    if(collar){
      emit(key+".upper-liner",collar.liner,P(a,rise),P(b,rise),P(b,rise+collar.rise),P(a,rise+collar.rise));
    } else {
      emit(key+".rim",lining,P(a,rise),P(b,rise),P(ob,rise),P(oa,rise));
    }
    // The continuous base plate owns the lower joint. A second cap behind
    // this edge would occupy the same plane and add invisible geometry.
  }
  const h=o.width/2,d=o.length/2,x=h+o.floorFlange,z=d+o.floorFlange;
  if(collar){
    const y=rise+collar.rise, roof=(u:number,v:number)=>P([u,v],y);
    // Four disjoint strips define the rectangular deck seam; four corner
    // sheets then complete only the outside of the eight-sided opening.
    // Do not generate a second vertical return at the existing deck edge.
    const strip=(key:string,a:number,b:number,c:number,d:number)=>
      emit(o.id+".collar."+key,collar.face,roof(a,c),roof(a,d),roof(b,d),roof(b,c));
    strip("west",-x,-h,-z,z);
    strip("east",h,x,-z,z);
    strip("near",-h,h,-z,-d);
    strip("far",-h,h,d,z);
    for(const [i,[u,v]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
      const a=roof(u!*h,v!*d), b=roof(u!*(h-o.corner),v!*d), c=roof(u!*h,v!*(d-o.corner));
      const key=o.id+".collar.corner."+i;
      if(u===v)w.stockFace(key,collar.face,a,c,b);
      else w.stockFace(key,collar.face,a,b,c);
    }
  }
  w.prism(o.id+".floor",o.floor,[-x,x,-z,z,-z,z],
    (u,v,depth)=>recessPoint(o,[u,-depth,v]),liningDepth,true);
}

/** The central hangar recess under the original opening. The separate
 * upper caution bands and recessed hardware do not belong to this shell. */
export function measuredRecess(scale: number, origin: Vec3): Recess {
  const m=(n:number)=>n*scale;
  return {
    id:"structure.recess.central-hangar",
    at:[m(3680-origin[0]),m(-512-origin[1]),m(320-origin[2])],
    yaw:0,width:m(448),length:m(640),corner:m(128),rise:m(488),
    liningDepth:0.12,floorFlange:m(16),lining:"bulkhead",floor:"plate",
    // Basic_Light is the solid Y8 outer collar. The separate Y-8 Basic_2
    // and caution faces inside the opening are deliberately not included.
    collar:{rise:m(32),face:"sill",liner:"frame"},
  };
}
