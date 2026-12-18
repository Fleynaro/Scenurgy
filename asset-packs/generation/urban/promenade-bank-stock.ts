import type { Values } from "../contracts";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { offset } from "./metric";
import type { Slot } from "./pockets";
import type { PromenadeCourse } from "./promenade-paving";

type Habitat = "copse" | "glade" | "shade" | "young";

/** @param courses - Native profile in signed lot coordinates.
 * @param x - Proposed trunk or plant centre, metres from the lot pivot.
 * @param half - Horizontal extent of the fitted slot, metres.
 * @returns The common raised soil band over the whole occupied interval.
 * Include the vertices of each touched segment; linear edges cannot
 * leave this envelope between survey points. */
function soilBand(courses: readonly PromenadeCourse[], x: number, half: number) {
  let inner = -Infinity, outer = Infinity;
  for (let i=1;i<courses.length;i++) {
    const a=courses[i-1], b=courses[i];
    if (!a || !b || b.x<x-half || a.x>x+half) continue;
    inner=Math.max(inner,a.bank+.92,b.bank+.92);
    outer=Math.min(outer,a.edge,b.edge);
  }
  return {inner,outer};
}

/** @param lot - Admitted river-side section. +Z points towards the river.
 * @param seed - World seed for immutable station, nursery and age choices.
 * @param courses - Exact paving profile; never spend any part of the clear walk.
 * @param rise - Fixed native top of planted promenade in metres.
 * @param crown - Shared finite birch/linden recipes, including smaller stock.
 * @returns Irregular three-section groupings: a copse or shade tree, clustered
 * young growth and a low open outlook. Fittings share the same source address
 * across pages and never fall on terminal/gate taper. */
export function bankFurnish(
  lot: Parcel, seed: number, courses: readonly PromenadeCourse[], rise: number,
  crown: (bright: boolean,radius: number)=>Values,
): Slot[] {
  const {id,at,yaw,width,context,corridor,block,station} = lot;
  const cover=context.plantCover??0.68, detail=context.urbanDetail??1;
  if (cover===0 || detail===0) return [];
  const stem=(key:string)=>dice(seed,id+":river-stock:"+key);
  const phase=Math.floor(3*dice(seed,corridor+":"+block+":river-habitat"));
  const shifted=station+phase, cell=Math.floor(shifted/3), key=corridor+":"+block+":"+cell;
  const group=dice(seed,key+":park-copse");
  // Three slots form a compositional rhythm, but the next block may face
  // a different neighbor. A sight-line gap is not another small tree.
  const groups: readonly (readonly Habitat[])[] = [
    ["copse","glade","copse"],["shade","young","glade"],["young","copse","shade"],
  ];
  const kind=groups[group<.39?0:group<.66?1:2]?.[shifted%3]??"shade";
  const out: Slot[]=[];
  const place=(name:string,x:number,z:number,w:number,d:number,options:Slot["options"], canopy=false)=>{
    if (Math.abs(x)+w/2>width/2-.055 || Math.abs(z)+d/2>lot.depth/2-.055) return false;
    const rootReach=canopy?.48:w/2, rootDepth=canopy?.48:d/2;
    const {inner,outer}=soilBand(courses,x,rootReach);
    // A tall crown has more room above the soil than its collar on the
    // ground. The provider still fits the mature crown within the whole
    // plot envelope; a root may never stand on the heel or through-way.
    if (z-rootDepth<inner+.035 || z+rootDepth>outer-.18) return false;
    out.push({id:id+":"+name, at:offset(at,yaw,x,z), width:w,depth:d, step:rise,
      turn:(stem(name+":heading")-.5)*.24,streetside:"square",options});
    return true;
  };
  const tracks=kind==="copse"?[-.285,-.025,.263] : kind==="young"?[-.18,.225] :
    kind==="shade"?[-.15+stem("inset")*.30] : [];
  for (const [j,stationRatio] of tracks.entries()) {
    const juvenile=kind==="young"||kind==="copse"&&j>0;
    const birch=juvenile || stem("birch"+j)>.59;
    const desired=juvenile?1.2:kind==="copse"?1.8:2.1;
    const w=juvenile?4.7:5.7, d=juvenile?4.75:5.52;
    const limit=width/2-w/2-.08;
    const x=Math.max(-limit,Math.min(limit,width*stationRatio+(stem("jitter-x"+j)-.5)*.62));
    // Provider dials use its native decimal grids. Reuse measured nursery
    // stock as the fallback, not an approximated intermediate radius.
    const seeds=(ratio:number)=>juvenile ? {...crown(birch,ratio),height:6.4} : crown(birch,ratio);
    const options=[desired,juvenile?1.1:1.5,juvenile?.9:1.3,1.1].map(radius=>(
      {classId:"tree",params:seeds(radius)}));
    const {inner,outer}=soilBand(courses,x,.48);
    const layer=stem("stratum"+j);
    const center=(inner+outer)/2-.08+(juvenile?(layer>.52?.66:-.73):(.72*(layer-.5)));
    if (!place("tree."+j,x,center,w,d,options,true)) {
      // Terminals can squeeze the safe root area, not the existing
      // pavement. Leave the smallest eligible supplier at its centre.
      place("tree."+j,x,(inner+outer)/2,w,d,options.slice(1),true);
    }
  }
  if (detail<.56 || (context.winter??0)>.32 || (context.snow??0)>.08) return out;
  // Sheltered loose clumps behind the front path maintain pockets of
  // elbow room. The low stock never replaces an open water view with a hedge.
  const colony=kind==="glade" ? [0.23] : kind==="shade" ? [-.31,.27,.39] :
    kind==="young" ? [-.33,.012,.34] : [-.38,-.16,.11,.342];
  const count=cover<.36?2:colony.length;
  for (const [j,stationRatio] of colony.slice(0,count).entries()) {
    const x=width*stationRatio+(stem("clump"+j)-.5)*.34, w=1.57;
    const {inner,outer}=soilBand(courses,x,w/2);
    const z=kind==="glade"?inner+.85:outer-.96-.26*stem("cluster-depth"+j);
    const low=kind==="glade"||stem("brush"+j)<.42;
    const size=low?.44:.64, h=low?.53:.91;
    const bush={height:h,radius:size,depth:.76,lean:0,flowers:low?.13:.025,berries:0,
      leaf:low?0x687746:0x465f36,fresh:low?0x93a463:0x7d9957,canes:low?7:10};
    place("understorey."+j,x,z,w,1.44,[{classId:"shrub",params:bush},
      {classId:"shrub",params:{...bush,radius:.43}}]);
  }
  return out;
}
