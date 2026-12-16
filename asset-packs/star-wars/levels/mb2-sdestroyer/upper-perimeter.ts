import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint, type PanelJoins, type Plane, type Profile } from "./modules";

type XZRect = readonly [minU: number, maxU: number, minV: number, maxV: number];

export type UpperPerimeter = Readonly<{
  id: string;
  /** Original lower bearing datum, centered at the open end. */
  at: Vec3;
  yaw: number;
  width: number;
  depth: number;
  side: number;
  rear: number;
  rise: number;
  tongue: Readonly<{ offset: number; width: number; projection: number }>;
  finish: Paint;
}>;

export function upperPerimeterPoint(o: UpperPerimeter,[u,h,v]:Vec3):Vec3 {
  const c=Math.cos(o.yaw), s=Math.sin(o.yaw);
  return [o.at[0]+c*u+s*v,o.at[1]+h,o.at[2]-s*u+c*v];
}

function panels(o:UpperPerimeter) {
  const {width,depth,side,rear,rise,tongue}=o;
  const w=width/2, a=depth-rear, inner=w-side, e=tongue.width/2;
  if(![...o.at,o.yaw,width,depth,side,rear,rise,tongue.offset,tongue.width,tongue.projection].every(Number.isFinite)
      ||!(side>0&&rear>0&&rise>0&&w>side&&a>0&&tongue.width>0&&tongue.projection>0&&tongue.projection<a
        &&Math.abs(tongue.offset)+e<inner))throw new RangeError("Invalid passive perimeter cap");
  // The four plates share boundary edges only. In particular neither
  // the vast central opening nor the end of either leg is spanned.
  return [
    ["west",[-w,-inner,0,a]], ["east",[inner,w,0,a]],
    ["rear",[-w,w,a,depth]], ["tongue",[tongue.offset-e,tongue.offset+e,a-tongue.projection,a]],
  ] as const satisfies readonly (readonly [string,XZRect])[];
}

/** Both genuine source surfaces. The masonry/fascia below and behind them
 * is already present as axial stock, so a second extruded rib here would
 * overlap its vertical faces. An upper ledge is not a passage or route. */
export function upperPerimeterModule(w:Structure,o:UpperPerimeter) {
  const P=(u:number,h:number,v:number)=>upperPerimeterPoint(o,[u,h,v]);
  for(const [name,[a,b,c,d]] of panels(o)) {
    const up=[P(a,o.rise,c),P(a,o.rise,d),P(b,o.rise,d),P(b,o.rise,c)] as const;
    const down=[P(a,0,c),P(b,0,c),P(b,0,d),P(a,0,d)] as const;
    for(const [suffix,q] of [["top",up],["under",down]] as const){
      const part=o.id+"."+name+"."+suffix;
      w.stockFace(part,o.finish,q[0],q[1],q[2]);
      w.stockFace(part,o.finish,q[0],q[2],q[3]);
    }
  }
}

/** An axial prism may omit a planar cap only when the whole exposed face
 * rectangle and backing are claimed by this assembly. Leave triangular
 * tips, excess thickness and ordinary surrounding walls untouched. */
export function upperPerimeterJoins(o:UpperPerimeter,plane:Plane,p:Profile,depth:number):PanelJoins|undefined {
  const c=Math.cos(o.yaw), s=Math.sin(o.yaw);
  if(Math.abs(c*s)>1e-9||!(depth>0))return undefined;
  const equal=(a:number,b:number)=>Math.abs(a-b)<1e-8;
  const above=equal(p[3],o.at[1]+o.rise)&&equal(p[5],o.at[1]+o.rise);
  // Uprights above the plate receive its exact finished face as their
  // bearing too: their synthesized bottom trim would face down through it.
  const seated=(y:number)=>equal(p[2],y)&&equal(p[4],y);
  const under=seated(o.at[1])||seated(o.at[1]+o.rise);
  if(!above&&!under)return undefined;
  const a=plane.at, b=a-plane.sign*depth;
  const stations=[p[0],p[1]];
  const local=[a,b].flatMap(q=>stations.map(t=>{
    const x=(plane.axis===0?q:t)-o.at[0], z=(plane.axis===0?t:q)-o.at[2];
    return [c*x-s*z,s*x+c*z] as const;
  }));
  const uMin=Math.min(...local.map(v=>v[0])),uMax=Math.max(...local.map(v=>v[0]));
  const vMin=Math.min(...local.map(v=>v[1])),vMax=Math.max(...local.map(v=>v[1]));
  const area=(uMax-uMin)*(vMax-vMin);
  const claim=panels(o).reduce((n,[,[a,b,c,d]])=>n
    +Math.max(0,Math.min(b,uMax)-Math.max(a,uMin))*Math.max(0,Math.min(d,vMax)-Math.max(c,vMin)),0);
  if(!(area>1e-9&&Math.abs(area-claim)<1e-8))return undefined;
  return {...(above?{coveredTop:true}:{}),...(under?{coveredBottom:true}:{})};
}

/** Original aft/positive-Z high opening, Y512 underside and Y576 crown.
 * A 112-unit U band and a 224 by 192-unit tongue do not close the middle. */
export function measuredUpperPerimeter(scale:number,o:Vec3):UpperPerimeter {
  const u=(n:number)=>n*scale;
  return {
    id:"structure.upper-perimeter.high-bay",at:[u(3264-o[0]),u(512-o[1]),u(1728-o[2])],yaw:0,
    width:u(2816),depth:u(1280),side:u(112),rear:u(112),rise:u(64),
    tongue:{offset:0,width:u(224),projection:u(192)},finish:"bulkhead",
  };
}
