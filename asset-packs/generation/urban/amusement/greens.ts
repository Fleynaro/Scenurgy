import type { Bounds, XZ } from "../../contracts";
import { dice } from "../../core/geometry";
import type { ParkGroundPocket } from "./ground-pockets";

/** Signed court-local metre rectangle; the eventual surface is an
 * irregular convex planting pocket, not a platform or retained slab. */
export type Bank=Readonly<{x0:number;x1:number;z0:number;z1:number}>;
export type Want=Readonly<{id:string;use:ParkGroundPocket["use"];within:Bank;near:XZ}>;
const clearance=.55; // Keep mineral edging away from the native deck.
const cellMin=9.8; // A metre field sampled from a coarse 4 m terrain mesh.
const maxCells=6;
const tileLimit=245; // One band fits several tree crowns, not the whole reserve.

/** @param a - Candidate bed. @param obstacle - Exactly measured hard
 * uses and already selected pockets. @returns Disjoint remaining
 * rectangles. No obstacle's diagonally opposite corners alone prove fit. */
function cut(a:Bank,obstacle:Bank):Bank[]{
  const l=Math.max(a.x0,obstacle.x0),r=Math.min(a.x1,obstacle.x1),
    b=Math.max(a.z0,obstacle.z0),t=Math.min(a.z1,obstacle.z1);
  if(l>=r||b>=t)return [a];
  return [
    {x0:a.x0,x1:l,z0:a.z0,z1:a.z1},{x0:r,x1:a.x1,z0:a.z0,z1:a.z1},
    {x0:l,x1:r,z0:a.z0,z1:b},{x0:l,x1:r,z0:t,z1:a.z1},
  ].filter(p=>p.x1-p.x0>=cellMin&&p.z1-p.z0>=cellMin);
}

/** Intersect two real reserve ranges rather than widening the artist's scope. */
function intersect(a:Bank,b:Bank):Bank{
  return {x0:Math.max(a.x0,b.x0),x1:Math.min(a.x1,b.x1),z0:Math.max(a.z0,b.z0),z1:Math.min(a.z1,b.z1)};
}

/** @param r - One proven all-detail bed envelope.
 * @returns A positive convex outline. Different corner truncations consume
 * 10–27% of the short dimension, introducing real tapered greens where a
 * paving line meets grass rather than repeated flat squares. */
function chamfer(r:Bank,pick:(role:string)=>number):readonly XZ[]{
  const {x0,x1,z0,z1}=r,base=Math.min(x1-x0,z1-z0);
  const corner=(role:string)=>base*(.1+.17*pick(role));
  const a=corner("sw"),b=corner("se"),c=corner("ne"),d=corner("nw");
  return [{x:x0+a,z:z0},{x:x1-b,z:z0},{x:x1,z:z0+b},{x:x1,z:z1-c},
    {x:x1-c,z:z1},{x:x0+d,z:z1},{x:x0,z:z1-d},{x:x0,z:z0+a}];
}

/** @param r - Selected clear area. @param seek - Attraction or gathering
 * point served by this pocket. Clip long bands continuously by context,
 * leaving the end away from visitors unpaved/unedited instead of flooding it. */
function limited(r:Bank,seek:XZ):Bank{
  const width=r.x1-r.x0,depth=r.z1-r.z0;
  if(width*depth<=tileLimit)return r;
  // Prefer a stretched bed over shrinking both useful sightline sides.
  const aspect=width/depth, w=Math.min(width,Math.max(cellMin,Math.sqrt(tileLimit*aspect))),
    d=Math.min(depth,Math.max(cellMin,tileLimit/w));
  const x=Math.max(r.x0+w/2,Math.min(r.x1-w/2,seek.x));
  const z=Math.max(r.z0+d/2,Math.min(r.z1-d/2,seek.z));
  return {x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2};
}
const area=(a:Bank)=>Math.max(0,a.x1-a.x0)*Math.max(0,a.z1-a.z0);

/** @param seed - Same occurrence recipe for every page and LOD. @param site -
 * Maximum surveyed precinct envelope. @param hard - Exact full-tier paved,
 * ride and building bounds. @param briefs - Space physically adjacent to
 * arrival, family, quiet or café uses, with meaningful relation to access.
 * @returns Independent terrain ownership requests, entirely outside
 * circulation. These contain no meshes and cannot decide local population. */
export function parkGreens(seed:number,site:Bank,hard:readonly Bounds[],briefs:readonly Want[]){
  const occupied:Bank[]=hard.map(b=>({x0:b.min.x-clearance,x1:b.max.x+clearance,
    z0:b.min.z-clearance,z1:b.max.z+clearance}));
  const output:ParkGroundPocket[]=[];
  for(const wish of briefs){
    if(output.length===maxCells)break;
    let cells=[intersect(site,wish.within)].filter(p=>p.x1-p.x0>=cellMin&&p.z1-p.z0>=cellMin);
    for(const o of occupied) {
      cells=cells.flatMap(c=>cut(c,o));
      if(!cells.length)break;
      // A nominated band is bounded in work; preserve generous contiguous
      // candidates before tiny slivers can reach the next subtraction.
      if(cells.length>48)cells.sort((a,b)=>area(b)-area(a)).splice(48);
    }
    const rank=(p:Bank)=>Math.sqrt(area(p))-
      .18*Math.hypot((p.x1+p.x0)/2-wish.near.x,(p.z1+p.z0)/2-wish.near.z);
    const best=cells.sort((a,b)=>rank(b)-rank(a))[0];
    if(!best) continue;
    const room=limited(best,wish.near);
    if(area(room)<108)continue;
    const ask=(role:string)=>dice(seed,"court:variable-greens:"+wish.id+":"+role);
    const feather=Math.min(6.5,Math.max(4,.30*Math.min(room.x1-room.x0,room.z1-room.z0)+.08*ask("edge")));
    const coverage=(wish.use==="quiet"?.85:wish.use==="family"?.83:.76)+.08*ask("cover");
    output.push({id:"park-green-"+wish.id,points:chamfer(room,ask),feather,coverage,use:wish.use});
    occupied.push({x0:room.x0-clearance,x1:room.x1+clearance,z0:room.z0-clearance,z1:room.z1+clearance});
  }
  return output;
}
