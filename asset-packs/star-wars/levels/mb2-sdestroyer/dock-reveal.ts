import type { Vec3 } from "@scenurgy/contracts";
import { Structure,type Paint,type PanelJoins,type Plane,type Profile } from "./modules";

export type DockReveal=Readonly<{
  id:string;
  /** Inner face and original floor at the start of the longitudinal run. */
  at:Vec3;
  yaw:number;
  length:number;
  opening:readonly [from:number,to:number];
  fasciaRise:number;
  shoulderRun:number;
  shoulderRise:number;
  fascia:Paint;
  shoulder:Paint;
}>;

export function dockRevealPoint(o:DockReveal,[u,y,v]:Vec3):Vec3 {
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw);
  return [o.at[0]+c*u+s*v,o.at[1]+y,o.at[2]-s*u+c*v];
}

/** Two source-owned faces on either side of an architectural opening.
 * Existing walls, perpendicular cheeks and floor own their own geometry;
 * here there is no extra cap, floor, gate or inferred opaque backing. */
export function dockRevealModule(w:Structure,o:DockReveal) {
  const {length,opening,fasciaRise,shoulderRun,shoulderRise}=o,[from,to]=opening;
  if(![...o.at,o.yaw,length,from,to,fasciaRise,shoulderRun,shoulderRise].every(Number.isFinite)
     ||!(from>0&&to>from&&length>to&&fasciaRise>0&&shoulderRun>0&&shoulderRise>0))
    throw new RangeError("Invalid dock reveal");
  const P=(u:number,y:number,v:number)=>dockRevealPoint(o,[u,y,v]);
  const Q=(part:string,mat:Paint,a:Vec3,b:Vec3,c:Vec3,d:Vec3)=>{
    const id=o.id+"."+part;
    w.stockFace(id,mat,a,b,c);
    w.stockFace(id,mat,a,c,d);
  };
  const top=fasciaRise+shoulderRise;
  for(const [id,a,b] of [["first",0,from],["second",to,length]] as const){
    Q("fascia."+id,o.fascia,P(0,0,a),P(0,0,b),P(0,fasciaRise,b),P(0,fasciaRise,a));
    Q("splay."+id,o.shoulder,P(0,fasciaRise,a),P(0,fasciaRise,b),P(shoulderRun,top,b),P(shoulderRun,top,a));
  }
}


/** Preserve every visible cheek. Its procedural thickness caps may be ceded
 * only at the exact inward-facing edge of this opening, with whole coverage
 * by the fascia at U=0 or the shoulder's linear plane, respectively. */
export function dockRevealJoins(o:DockReveal,plane:Plane,p:Profile,depth:number):PanelJoins|undefined {
  const eps=1e-7,c=Math.cos(o.yaw),s=Math.sin(o.yaw);
  const equal=(a:number,b:number)=>Math.abs(a-b)<eps;
  if(!(depth>eps&&Number.isFinite(depth))||Math.abs(c*s)>eps)return undefined;
  const local=(at:number,along:number)=>{
    const x=(plane.axis===0?at:along)-o.at[0],z=(plane.axis===0?along:at)-o.at[2];
    return [x*c-z*s,x*s+z*c] as const;
  };
  const heel=plane.at-plane.sign*depth,[a,b]=o.opening;
  const [u0,v0]=local(plane.at,p[0]),[u1,v1]=local(plane.at,p[1]);
  const [bu0,bv0]=local(heel,p[0]),[bu1,bv1]=local(heel,p[1]);
  if(!equal(v0,v1)||!equal(bv0,bv1)||!equal(u0,bu0)||!equal(u1,bu1))
    return undefined;
  const inFirst=equal(v0,a)&&bv0<a-eps&&bv0>=-eps;
  const inSecond=equal(v0,b)&&bv0>b+eps&&bv0<=o.length+eps;
  if(!inFirst&&!inSecond)return undefined;

  const lo=o.at[1],hi=lo+o.fasciaRise,cut=[lo,hi] as const;
  const lowU=equal(u0,0)&&u1>eps&&equal(p[2],lo)&&equal(p[3],hi);
  const highU=equal(u1,0)&&u0>eps&&equal(p[4],lo)&&equal(p[5],hi);

  // The top cap is a ruled quadrilateral. Both edge stations must be
  // inside the shoulder run and each top endpoint must lie on the pitch.
  // Together with the aligned inward thickness above this proves full
  // coverage, not merely bounding-box overlap or one matching corner.
  const withinRun=(u:number)=>u>=-eps&&u<=o.shoulderRun+eps;
  const onPitch=(u:number,y:number)=>equal(y,hi+u*o.shoulderRise/o.shoulderRun);
  const coveredTop=o.shoulderRun>eps&&o.shoulderRise>eps&&
    withinRun(u0)&&withinRun(u1)&&onPitch(u0,p[3])&&onPitch(u1,p[5]);
  if(!lowU&&!highU&&!coveredTop)return undefined;
  return {...(lowU?{lowU:cut}:highU?{highU:cut}:{}),...(coveredTop?{coveredTop:true}:{})};
}

export function measuredEastDockReveal(scale:number,origin:Vec3):DockReveal {
  const m=(n:number)=>n*scale;
  return {
    id:"structure.dock-reveal.east",
    at:[m(4520-origin[0]),m(8-origin[1]),m(-4088-origin[2])],yaw:0,
    length:m(3424),opening:[m(1188),m(1572)],
    fasciaRise:m(88),shoulderRun:m(128),shoulderRise:m(160),
    fascia:"frame",shoulder:"bulkhead",
  };
}
