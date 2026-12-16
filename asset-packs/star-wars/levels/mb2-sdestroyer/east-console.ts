import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail, type Paint, type Profile } from "./modules";

/** A rectangular instrument carrier tilted away from +X by its measured
 * elevation and cant. It is an independently editable plane, not a
 * piece of the source mesh or a sampled texture. */
export interface InstrumentFace {
  readonly id:string;
  readonly centre:Vec3;
  readonly vertical:number;
  readonly horizontal:number;
  readonly slopeY:number;
  readonly slopeZ:number;
}

/** Freestanding general-purpose console. Centre datum is the finished
 * floor. Face dimensions, positioning, cabinet size and finish are
 * independent, allowing the same family in another map. */
export interface Console {
  readonly id:string;
  readonly at:Vec3;
  readonly yaw:number;
  readonly width:number;
  readonly height:number;
  readonly length:number;
  readonly faces:readonly InstrumentFace[];
  readonly compact:boolean;
}
const rect=(a:number,b:number,c:number,d:number):Profile=>[a,b,c,d,c,d];
export function consoleFrame(o:Console,at:Vec3):Vec3{
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw),[u,v,w]=at;
  return [o.at[0]+c*u+s*w,o.at[1]+v,o.at[2]-s*u+c*w];
}
/** Two originals in the east services area. Centres/yaws match authored
 * static nodes (conventional right-handed glTF +Y quaternion). Tilt is
 * derived from the area-weighted optical shoulder, not the original
 * polygons; screen and panel fills are new. */
export function measuredEastConsoles(m:number,[ox,oy,oz]:Vec3):readonly Console[]{
  const pose=(x:number,y:number,z:number):Vec3=>[(x-ox)*m,(y-oy)*m,(z-oz)*m];
  const f=(id:string,x:number,y:number,z:number,dy:number,dz:number,sy:number,sz:number):InstrumentFace=>({
    id,centre:[x*m,y*m,z*m],vertical:dy*m,horizontal:dz*m,slopeY:sy,slopeZ:sz,
  });
  return [
    { id:"structure.console.s0143",at:pose(4900,8,-3604),yaw:-Math.PI/4,width:50.9375*m,height:64.703125*m,length:133.09375*m,compact:false,
      faces:[
        f("west",4,35,-44,15,33,-.749/.632,-.199/.632),
        f("centre",9,45,0,16,29,-.756/.655,0),
        f("balance",7,38,29,14,17,-.741/.64,.202/.64),
        f("east",12,36,54,15,19,-.757/.624,.197/.624),
      ] },
    { id:"structure.console.s0144",at:pose(4968,8,-3328),yaw:Math.PI/4,width:18.21875*m,height:68*m,length:38.53125*m,compact:true,
      faces:[f("panel",4.65,55,0,18,31,-.339/.941,0)] },
  ];
}

/** A single mounted instrument plane with metal frame, recessed porous-dark
 * face, independent status bars and ceramic switches at Near. Coordinates
 * on the face are v along z and h vertically; slopeY/slopeZ give local-x
 * change to preserve the original installation's viewing direction. */
export function consoleModule(w:Structure,o:Console,lod:Detail){
  if(![...o.at,o.yaw,o.width,o.height,o.length].every(Number.isFinite)||!(o.width>.18&&o.height>.55&&o.length>.30))
    throw new RangeError("Invalid console envelope");
  const {id,height,length,width}=o;
  const W=width/2,Z=length/2;
  /** Polygonal chassis with realistic angular stern and two seated toes.
   * Flat stock measures the same at all LODs; variants choose the number
   * of control planes instead of selecting whole prebuilt desks. */
  const box=(part:string,paint:Paint,x0:number,x1:number,z0:number,z1:number,y0:number,y1:number,solid=true)=>
    w.prism(part,paint,rect(x0,x1,z0,z1),(u,v,d)=>consoleFrame(o,[u,y1-d,v]),y1-y0,true,solid);
  const both=[-1,1] as const;
  box(id+".shoe","frame",-W,W,-Z,Z,0,height*.07);
  for(const side of both){
    const z=side*Z*.73;
    box(id+".stand."+String(side<0?"north":"south"),"frame",-W*.89,W*.28,z-Z*.17,z+Z*.17,height*.07,height*.48);
  }
  box(id+".spine","bulkhead",-W,-W*.19,-Z*.94,Z*.94,height*.42,height);
  box(id+".base","conduit",-W*.95,W*.25,-Z*.96,Z*.96,height*.39,height*.50);
  for(const f of o.faces){
    const [x,y,z]=f.centre, a=f.horizontal/2,b=f.vertical/2;
    if(!(a>.03&&b>.03))throw new RangeError("Unreadable instrument panel");
    const plane=(u:number,v:number,d:number,offset:number)=>consoleFrame(o,[x+f.slopeY*v+f.slopeZ*u+offset-d,y+v,z+u]);
    const P=(suffix:string,paint:Paint,q:Profile,offset:number,depth:number)=>
      w.prism(id+".instrument."+f.id+"."+suffix,paint,q,(u,v,d)=>plane(u,v,d,offset),depth,true,false);
    // A metal surround and an attached panel. The raised faces are kept
    // at tiny differential offsets, never coplanar with their backing.
    const edge=Math.min(.018,a*.12,b*.2);
    P("case","frame",rect(-a,a,-b,b),0,Math.max(.038,width*.20));
    P("plate","gate-leaf",rect(-a+edge,a-edge,-b+edge,b-edge),.004,.004);
    P("glass","panel-glass",rect(-a+2*edge,a-2*edge,-b*.19,b*.76),.008,.004);
    if(lod!==2){
      P("separator","conduit",rect(-a*.89,a*.89,-b*.34,-b*.29),.009,.003);
      // Variable length electronic bars, not copied writing. Nearest LOD
      // includes small backlit keys; at distance retain the screen contrast.
      for(let i=0;i<(o.compact?4:3);i++){
        const u=((-0.63)+i*(o.compact ? .37 : .50))*a, w0=a*.058;
        P("column.c"+i,"panel-pixel",rect(u-w0,u+w0,-b*.02,b*(.46-i*.052)),.010,.002);
        if(lod===0)P("switch.s"+i,i===1?"sill":"frame",rect(u-w0,u+w0,-b*.77,-b*.54),.012,.006);
      }
    }
  }
}
