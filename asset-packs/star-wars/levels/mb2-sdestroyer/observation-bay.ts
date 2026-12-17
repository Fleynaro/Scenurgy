import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint } from "./modules";

/** Local coordinates in metres: x across the pane, y above the floor,
 * z into the bay. Heights in the roof profile describe the external skin,
 * not the independently supported room ceiling. */
export type ObservationBay = Readonly<{
  id: string;
  at: Vec3;
  yaw: number;
  width: number;
  depth: number;
  ceiling: number;
  glazing: Readonly<{ width: number; sill: number; head: number; reveal: number }>;
  roof: readonly (readonly [distance: number, height: number])[];
  /** A fascia already present in neighboring surveyed stock is not re-emitted. */
  frontBeltOwned?: boolean;
  rearCapOwned?: boolean;
  apronDrop?: number;
  cheekFinish?: Paint;
  /** Exact signed legacy parts whose visible cheeks this single shell owns. */
  replaces?: readonly string[];
}>;

export function observationBayModule(out: Structure, bay: ObservationBay) {
  const { width, depth, ceiling, glazing, roof } = bay;
  const { sill, head, reveal } = glazing;
  const half = width / 2, opening = glazing.width / 2;
  const drop = bay.apronDrop ?? 0;
  if (![...bay.at, bay.yaw, width, depth, ceiling, sill, head, reveal, opening, drop].every(Number.isFinite)
      || !(half > 0 && depth > 0 && ceiling > 0 && opening > 0 && opening <= half
        && sill >= 0 && head > sill && head <= ceiling && reveal >= 0 && reveal < depth && drop >= 0)
      || roof.length < 2 || roof[0]?.[0] !== 0 || roof.at(-1)?.[0] !== depth
      || roof.some(([z, y], i) => !Number.isFinite(z) || !Number.isFinite(y)
        || y < ceiling || (i > 0 && z <= roof[i - 1]![0])))
    throw new RangeError("Invalid observation bay envelope");
  const c = Math.cos(bay.yaw), s = Math.sin(bay.yaw);
  const local = ([x, y, z]: Vec3): Vec3 => [
    bay.at[0] + x*c + z*s, bay.at[1] + y, bay.at[2] - x*s + z*c,
  ];
  const quad = (id: string, paint: Paint, vertices: readonly [Vec3,Vec3,Vec3,Vec3], pane = false) => {
    const [a,b,c,d] = vertices.map(local) as [Vec3,Vec3,Vec3,Vec3];
    const part = bay.id + "." + id;
    out.stockFace(part,paint,a,b,c);
    out.stockFace(part,paint,a,c,d);
    if (pane) {
      // Only the two solid facets above contribute collision. The back
      // facing draw is optical only; there is no duplicate collision pane.
      out.facet(part,paint,a,c,b);
      out.facet(part,paint,a,d,c);
    }
  };
  const sheet = (id: string, paint: Paint, y: number, rear: number, up: boolean) => {
    const ring = [[-half,y,0],[-half,y,rear],[half,y,rear],[half,y,0]] as const;
    quad(id,paint,up ? ring : [ring[0],ring[3],ring[2],ring[1]]);
  };
  const front = (id: string, paint: Paint, min: number, max: number, lo: number, hi: number, pane = false) => {
    if (max > min && hi > lo) quad(id,paint,[[min,lo,0],[max,lo,0],[max,hi,0],[min,hi,0]],pane);
  };
  sheet("floor","plate",0,depth,true);
  sheet("ceiling","bulkhead",ceiling,depth,false);
  if (reveal > 0) {
    sheet("sill","ledge-cap",sill,reveal,true);
    sheet("head","bulkhead",head,reveal,false);
  }
  if (!bay.frontBeltOwned) front("belt","frame",-half,half,0,sill);
  front("lintel","frame",-half,half,head,roof[0]![1]);
  front("jamb.left","bulkhead",-half,-opening,sill,head);
  front("jamb.right","bulkhead",opening,half,sill,head);
  if (drop > 0) front("apron","frame",-half,half,-drop,0);
  front("pane","observation-glass",-opening,opening,sill,head,true);
  for (let i=1;i<roof.length;i++) {
    const [z0,y0]=roof[i-1]!, [z1,y1]=roof[i]!;
    quad("lid."+i,"bulkhead",[[-half,y0,z0],[-half,y1,z1],[half,y1,z1],[half,y0,z0]]);
  }
  // Standing inside, left and right cheeks face inwards, opposite normals
  // after rotation. A section break in the lid is retained in both faces.
  for (const sign of [-1,1] as const) {
    const x = sign*half, name = "cheek." + (sign < 0 ? "left" : "right");
    const anchor = local([x,0,0]);
    const profile: Vec3[] = [[x,0,depth], ...roof.slice().reverse().map(([z,y]):Vec3=>[x,y,z])];
    for(let i=1;i<profile.length;i++) {
      const a=local(profile[i-1]!), b=local(profile[i]!);
      out.stockFace(bay.id+"."+name,bay.cheekFinish ?? "bulkhead",anchor,sign<0?b:a,sign<0?a:b);
    }
  }
  const cap=roof.at(-1)![1];
  if (!bay.rearCapOwned && cap > ceiling)
    quad("rear-crown","frame",[[-half,ceiling,depth],[half,ceiling,depth],[half,cap,depth],[-half,cap,depth]]);
}

/** Both original rooms. These are fitted dimensions cross-checked from the
 * source's two independent floors and window planes, not imported meshes.
 * Neither window carries an attachment socket or claims stair/ladder access. */
export function measuredObservationBays(scale: number, o: Vec3): readonly ObservationBay[] {
  const m = (n: number) => scale*n;
  const at = (x:number,y:number,z:number):Vec3=>[m(x-o[0]),m(y-o[1]),m(z-o[2])];
  return [{
    id:"structure.observation.central",at:at(3264,832,-448),yaw:Math.PI,
    width:m(384),depth:m(128),ceiling:m(192),frontBeltOwned:true,
    glazing:{width:m(384),sill:m(24),head:m(160),reveal:m(16)},
    roof:[[0,m(192)],[m(128),m(256)]],
  },{
    id:"structure.observation.aft",at:at(2720,944,2912),yaw:0,
    width:m(384),depth:m(96),ceiling:m(160),apronDrop:m(26.625),rearCapOwned:true,cheekFinish:"soffit-plate",
    glazing:{width:m(256),sill:0,head:m(160),reveal:0},
    roof:[[0,m(186.625)],[m(64),m(208)],[m(96),m(208)]],
  }];
}
