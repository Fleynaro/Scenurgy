import { parseLocalId } from "@scenurgy/contracts";
import type { Context, PageInput, ResolveRequest, Surface } from "../contracts";
import { boundsOf } from "../core";
import { touches } from "../core/spatial";
import { assetResult, rejection } from "../resolver/assets";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import { corners, cut, offset, relative } from "./metric";
import type { streets } from "./network";
import type { Slot } from "./pockets";
import { allocate } from "./projection";

export const grovePathLayout = "grove-path";

type Trail = { length: number; breadth: number; hand: -1 | 1; room: boolean };
const head = .23;
const floor = .075;
const bevel = .08;

/** @param c - Effective context at the plot, mouth, or proposed path.
 * Explicit park paths still own their own plan, including explicit zero. */
function eligible(c: Context) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    c.density !== 0 && c.plantCover !== 0 && c.parkPaths === undefined &&
    (c.urbanDetail ?? 1) >= .58 && (c.industry ?? 0) < .35 &&
    (c.cultivation ?? 0) < .16 && !(c.urbanRelief ?? 0) &&
    c.landUse !== "service" && c.landUse !== "industrial";
}

/** @param p - Measured local length and width. +Z faces the existing street.
 * @returns A narrow approach and a passing turn. A broad lot receives a
 * deeper asymmetric woodland room; a short/narrow address uses a compact
 * centered turn. The first six metres drop smoothly to just above soil. */
function courses(p: Trail) {
  const end = p.length * .5, start = -end, shoulder = p.breadth / 2;
  const room = p.room ? 4.2 : 2.8;
  const width = p.room ? 2.33 : 1.77;
  const shift = p.room ? .27 * p.hand : 0;
  return [
    { z: end, x: 0, half: shoulder, y: head },
    { z: end - 1.7, x: 0, half: shoulder, y: .20 },
    { z: end - 4.8, x: p.hand * .34, half: shoulder, y: .09 },
    { z: end - 7.2, x: p.hand * .58, half: shoulder, y: floor },
    { z: start + room + 2.15, x: p.hand * .46, half: shoulder, y: floor },
    { z: start + room, x: shift, half: width, y: floor },
    { z: start + .78, x: shift, half: width, y: floor },
    { z: start, x: shift, half: width - .53, y: floor },
  ];
}

/** @param lot - Existing vacant residential green address. No new land use.
 * @param input - Current drawing used by the world editor.
 * @param surface - Actual terrain and bearing, not the lot's house datum.
 * @param plan - Native street survey, before any optional frontage cuts.
 * @param stock - Already allocated plants and straight sidewalk apron.
 * @returns A walk plus optional seat, or no change to the original grove.
 * The pedestrian route ends inside public green space, never at the rear
 * fence of the neighbouring address. Only the original apron meets the road. */
export function groveTrail(lot: Parcel, input: PageInput, surface: Surface,
  plan: ReturnType<typeof streets>, stock: readonly Slot[]) {
  if (!lot.green || lot.bench || lot.court || lot.exposed || lot.returns.length ||
      lot.width < 14 || lot.depth < 20 || !eligible(lot.context)) return;
  const { at, yaw, depth } = lot, entrance = depth / 2;
  const mouth = offset(at, yaw, 0, entrance + lot.verge + lot.kerbReach);
  const road = servicedBy(plan.pieces, plan.heritage,
    offset(mouth,yaw,0,lot.roadWidth/2), yaw, lot.roadWidth, 17.5);
  const link = road?.route.links[0], a = road?.route.nodes[0], b = road?.route.nodes[1];
  if (!road || !link || !a || !b || !lot.kerbReach) return;
  const bank = relative(road.at,road.yaw,mouth);
  const section = allocate(link, (input.streetContextAt ?? input.contextAt)(road.at));
  const receiving = bank.x < 0 ? section.walkLeft : section.walkRight;
  if (Math.abs(Math.abs(bank.x) - lot.roadWidth / 2) > 1e-4 ||
      (receiving ?? 0) < 1.45 || Math.min(bank.z-a.z,b.z-bank.z) < 2.65) return;
  const broad = lot.width >= 21 && depth >= 28;
  // Give opposite ends of a row opposite hands. Retaining a tree or a dense bush is more
  // important than the long form, so try the mirror and then the short one.
  const preferred = lot.station * 2 < lot.count - 1 ? 1 : -1;
  for (const room of broad ? [true, false] : [false]) for (const hand of [preferred,-preferred]) {
    const length = Math.min(room ? 23 : 15.5,depth*(room ? .81 : .72));
    const trail: Trail = { length, room, hand: hand === 1 ? 1 : -1, breadth: room ? 2.45 : 1.95 };
    const centre = offset(at,yaw,0,entrance-length*.5);
    const span = room ? 5.38 : 4.10;
    const outline = corners(offset(centre,yaw,0,(lot.verge+lot.kerbReach)/2),
      yaw,span,length+lot.verge+lot.kerbReach);
    const bounds = boundsOf(outline);
    const bearing = surface.bearing?.(outline);
    if (!bearing || Math.max(Math.abs(bearing.min-5),Math.abs(bearing.max-5)) > .001 ||
        input.protectedLand?.(outline) || input.landUseOverlap?.(outline,["industrial","service"]) ||
        input.reservations.some(r=>touches(r.bounds,bounds)) ||
        [centre, ...outline, mouth].some(p=>!eligible(input.contextAt(p)) || surface.waterAt(p)!==undefined)) continue;
    // A small zero/region island fully inside this shape might miss all
    // corner probes. Walk the actual overlay boundaries before resolving.
    if (input.map.features.some(f=>f.kind==="area" && f.context &&
        !eligible({...lot.context,...f.context}) && touches(bounds,boundsOf(f.points)) &&
        (f.points.some(p=>{
          const q=relative(centre,yaw,p);
          return Math.abs(q.x)<=span/2 && q.z>=-length/2 && q.z<=length/2+lot.verge+lot.kerbReach;
        }) || outline.some((v,i)=>f.points.some((w,j)=>
          !!cut(v,outline[(i+1)%outline.length]??v,w,f.points[(j+1)%f.points.length]??w)))))) continue;
    const rows = courses(trail);
    // Keep the entire living slot programme as it was. Test the footing/
    // undergrowth reserve of every neighbouring stem before using a turn;
    // the crown can shade the route but a trunk or bush may not take it.
    if (stock.some(s=>{
      if (!s.options.some(o=>o.classId==="tree"||o.classId==="shrub")) return false;
      const q=relative(centre,yaw,s.at);
      const root=1.22;
      for(let j=1;j<rows.length;j++){
        const a=rows[j-1],b=rows[j];
        if(!a||!b||q.z+root<b.z||q.z-root>a.z)continue;
        if(q.x+root>=Math.min(a.x-a.half,b.x-b.half)-bevel &&
          q.x-root<=Math.max(a.x+a.half,b.x+b.half)+bevel)return true;
      }
      return false;
    })) continue;
    const id=lot.id+":green:trail";
    const path:Slot={id,at:centre,width:span,depth:length,tightCrop:true,y:5,
      options:[{classId:"public-paving",params:{layout:grovePathLayout,...trail}}]};
    const seat:Slot={
      id:id+":seat",at:offset(centre,yaw,trail.hand*(room?2.16:1.49),
        -length/2+(room?2.25:1.80)),
      width:0.86,depth:2.08,turn:-trail.hand*Math.PI/2,tightCrop:true,
      y:5+floor,streetside:"square",
      options:[{classId:"bench",params:{shell:"wood",places:room?3:2,width:.49,gap:0,armEnds:true,armStep:0}}],
    };
    return {path,seat, exclusion: { origin:centre,yaw,rows }};
  }
  return undefined;
}

/** @param exclusion - Stations of an installed native walk.
 * @param p - World position of the centre of a grass fan.
 * @param margin - Reach of all of its vertices beyond that centre.
 * @returns True if its blade footprint can overlap the registered path. */
export function coversGroveTrail(exclusion: NonNullable<ReturnType<typeof groveTrail>>["exclusion"],
  p: {x:number;z:number}, margin: number) {
  const q=relative(exclusion.origin,exclusion.yaw,p), rows=exclusion.rows;
  for(let j=1;j<rows.length;j++){
    const a=rows[j-1],b=rows[j];
    if(!a||!b||q.z+margin<b.z||q.z-margin>a.z)continue;
    if(q.x+margin>=Math.min(a.x-a.half,b.x-b.half)-bevel &&
       q.x-margin<=Math.max(a.x+a.half,b.x+b.half)+bevel) return true;
  }
  return false;
}

/** @param r - Idempotent public paving build for the admitted grove address.
 * @returns One gravel sheet with shallow buried shoulders, never a slab of
 * filled land under the canopy. Its surface is identical at all three LODs. */
export function grovePaving(r:ResolveRequest){
  const {length,breadth,hand,room}=r.params??{};
  if(!r.context||!eligible(r.context)||r.strictEra==="medieval"||
      typeof length!=="number"||!Number.isFinite(length)||length<14||length>23||
      typeof room!=="boolean"||(hand!==-1&&hand!==1)||breadth!==(room?2.45:1.95)||
      Object.keys(r.params??{}).some(k=>!["layout","length","breadth","hand","room"].includes(k)))
    return rejection(r,"unsupported","Grove walk needs a surveyed pedestrian frontage");
  const rows=courses({length,breadth,hand,room});
  const positions:number[]=[],normals:number[]=[],indices:number[]=[];
  for(const [j,row] of rows.entries()){
    const x=row.x-row.half,z=row.z,y=row.y,q=row.x+row.half;
    // At the entry the sealed lip shares the old apron without a wider
    // bevel sticking through its contact plane.
    const wing=j===0?0:bevel;
    positions.push(x,y,z,q,y,z,x,y,z,x-wing,-.035,z,q+wing,-.035,z,q,y,z);
    const prev=rows[Math.max(j-1,0)]??row, next=rows[Math.min(j+1,rows.length-1)]??row;
    const fall=(next.y-prev.y)/(next.z-prev.z);
    const slope=Math.hypot(1,fall);
    normals.push(0,1/slope,-fall/slope,0,1/slope,-fall/slope,-1,0,0,-1,0,0,1,0,0,1,0,0);
    if(!j)continue;
    const a=(j-1)*6,b=j*6;
    indices.push(a,a+1,b,a+1,b+1,b);
    for(const k of [2,4]) indices.push(a+k,b+k,a+k+1,a+k+1,b+k,b+k+1);
  }
  // Close the dead-end retaining edge; it is not an invisible fence or
  // a step in the last walking span.
  const n=positions.length/3, end=rows.at(-1)!;
  positions.push(end.x-end.half,end.y,end.z,end.x+end.half,end.y,end.z,
    end.x+end.half+bevel,-.035,end.z,end.x-end.half-bevel,-.035,end.z);
  normals.push(0,0,-1,0,0,-1,0,0,-1,0,0,-1);
  indices.push(n,n+1,n+2,n,n+2,n+3);
  const id=parseLocalId("grove-gravel","/grove-path");
  const weather=.17*(r.context.snow??0)-.11*(r.context.wetness??0);
  return assetResult(r,"base.public-paving",r.params??{},[{
    part:id,material:"grove-gravel",stock:"gravel",color:[.49+weather,.442+weather,.371+weather],
    roughness:.93,metallic:0,positions:new Float32Array(positions),
    normals:new Float32Array(normals),indices:new Uint16Array(indices),
    surfaces:[{part:id,slot:id,firstIndex:0,indexCount:indices.length}],
  }],0,{x:0,y:0,z:0});
}
