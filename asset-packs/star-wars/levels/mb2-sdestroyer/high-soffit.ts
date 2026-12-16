import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint } from "./modules";

export type HighSoffit = Readonly<{
  id: string;
  /** Centre of the transverse seat, on the visible lower face. */
  at: Vec3;
  yaw: number;
  width: number;
  depth: number;
  band: number;
  bevelRun: number;
  bevelRise: number;
  mountRise: number;
  underside: Paint;
  returnFinish: Paint;
  mountFinish: Paint;
}>;

export function highSoffitPoint(o: HighSoffit, [u,y,v]: Vec3): Vec3 {
  const c=Math.cos(o.yaw), s=Math.sin(o.yaw);
  return [o.at[0]+c*u+s*v,o.at[1]+y,o.at[2]-s*u+c*v];
}

/** Open U with the lower underside and the actual sloped returns backed by
 * the upper mount. The surrounding walls and the existing high ceiling own
 * the outside surfaces. Nothing closes the front or spans the inner void. */
export function highSoffitModule(w: Structure,o: HighSoffit) {
  const {width,depth,band,bevelRun,bevelRise,mountRise}=o;
  const half=width/2, inside=half-band, neck=inside-bevelRun, high=bevelRise+mountRise;
  const front=band+bevelRun;
  if(![...o.at,o.yaw,width,depth,band,bevelRun,bevelRise,mountRise].every(Number.isFinite)
      || !(band>0&&bevelRun>0&&bevelRise>0&&mountRise>0&&neck>0&&depth>front))
    throw new RangeError("Invalid high soffit ring");
  const P=(u:number,y:number,v:number)=>highSoffitPoint(o,[u,y,v]);
  const Q=(label:string, paint:Paint,a:Vec3,b:Vec3,c:Vec3,d:Vec3)=>{
    const id=o.id+"."+label;
    w.stockFace(id,paint,a,b,c);
    w.stockFace(id,paint,a,c,d);
  };
  const bottom=o.underside;
  // Miter the undersides too, so all three panels and bevels share true
  // end stations rather than relying on a T-junction along a wide panel.
  // This is a U-shaped perimeter, not a broad ceiling slab.
  Q("plate.west",bottom,P(-half,0,0),P(-inside,0,band),P(-inside,0,depth),P(-half,0,depth));
  Q("plate.east",bottom,P(inside,0,band),P(half,0,0),P(half,0,depth),P(inside,0,depth));
  Q("plate.rear",bottom,P(-half,0,0),P(half,0,0),P(inside,0,band),P(-inside,0,band));

  const coat=o.returnFinish;
  // Miter the matching bevels analytically at each low/upper corner;
  // the separate native ribs in the adjacent bay do not belong here.
  Q("bevel.west",coat,P(-inside,0,band),P(-neck,bevelRise,front),P(-neck,bevelRise,depth),P(-inside,0,depth));
  Q("bevel.east",coat,P(inside,0,band),P(inside,0,depth),P(neck,bevelRise,depth),P(neck,bevelRise,front));
  Q("bevel.rear",coat,P(-inside,0,band),P(inside,0,band),P(neck,bevelRise,front),P(-neck,bevelRise,front));

  const mount=o.mountFinish;
  Q("mount.west",mount,P(-neck,bevelRise,front),P(-neck,high,front),P(-neck,high,depth),P(-neck,bevelRise,depth));
  Q("mount.east",mount,P(neck,bevelRise,front),P(neck,bevelRise,depth),P(neck,high,depth),P(neck,high,front));
  Q("mount.rear",mount,P(-neck,bevelRise,front),P(neck,bevelRise,front),P(neck,high,front),P(-neck,high,front));
}

export function measuredHighSoffit(scale: number, origin: Vec3): HighSoffit {
  const m=(n:number)=>n*scale;
  return {
    id:"structure.high-soffit.central-hangar",
    at:[m(3264-origin[0]),m(1216-origin[1]),m(-576-origin[2])],
    yaw:0,width:m(2688),depth:m(2176),band:m(64),
    bevelRun:m(192),bevelRise:m(192),mountRise:m(64),
    underside:"soffit-plate",returnFinish:"soffit-return",mountFinish:"soffit-mount",
  };
}
