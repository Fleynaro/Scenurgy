import type { Vec3 } from "@scenurgy/contracts";
import { Structure,type Paint } from "./modules";

export type ServiceCorner = Readonly<{
  id: string;
  /** Junction of the two existing walls at the original floor datum. */
  at: Vec3;
  yaw: number;
  /** Short visible flanges joining both original walls. */
  returnLength: number;
  /** Horizontal length along each orthogonal axis of the 45-degree face. */
  bevelRun: number;
  height: number;
  panel: Paint;
  trim: Paint;
}>;

export function serviceCornerPoint(o:ServiceCorner,[u,y,v]:Vec3):Vec3 {
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw);
  return [o.at[0]+c*u+s*v,o.at[1]+y,o.at[2]-s*u+c*v];
}

/** Three true vertical surfaces; floor, ceiling and axial walls remain
 * the parent assembly's only owners. Rotating the symmetric profile
 * places the opposite handed occurrences without flipping the normals. */
export function serviceCornerModule(w:Structure,o:ServiceCorner) {
  const {returnLength,bevelRun,height}=o;
  if(![...o.at,o.yaw,returnLength,bevelRun,height].every(Number.isFinite)
      ||!(returnLength>0&&bevelRun>0&&height>0))
    throw new RangeError("Invalid service-corner section");
  const a=returnLength,b=returnLength+bevelRun;
  const edge=[[0,b],[a,b],[b,a],[b,0]] as const;
  const ids=["return-u","bevel","return-v"] as const;
  for(const [i,id] of ids.entries()){
    const [u,v]=edge[i]!, [s,t]=edge[i+1]!, paint=id==="bevel"?o.panel:o.trim;
    const p=serviceCornerPoint(o,[u,0,v]),q=serviceCornerPoint(o,[s,0,t]);
    const r=serviceCornerPoint(o,[s,height,t]),k=serviceCornerPoint(o,[u,height,v]);
    w.stockFace(o.id+"."+id,paint,p,q,r);
    w.stockFace(o.id+"."+id,paint,p,r,k);
  }
}

/** Original west service hall at negative Z. The four equal profiles
 * meet the measured axial room without shortening any doorway. */
export function measuredServiceCorners(scale:number,origin:Vec3):readonly ServiceCorner[] {
  const label=[
    ["lowx-lowz",1024,-6032,0],["highx-lowz",2216,-6032,-Math.PI/2],
    ["highx-highz",2216,-4168,Math.PI],["lowx-highz",1024,-4168,Math.PI/2],
  ] as const;
  const m=(n:number)=>n*scale;
  return label.map(([id,x,z,yaw])=>({
    id:"structure.service-corner.west-"+id,
    at:[m(x-origin[0]),m(8-origin[1]),m(z-origin[2])],yaw,
    returnLength:m(32),bevelRun:m(224),height:m(696),
    panel:"bulkhead",trim:"plate",
  }));
}
