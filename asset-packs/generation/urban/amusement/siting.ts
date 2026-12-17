import { amusementCourt } from "./court";
import type { Area, Context, XZ } from "../../contracts";
import { boundsOf, dice, pointInPolygon } from "../../core/geometry";
import { areaSize, polygonsOverlap, type Obligation, type Prepared } from "../../core/prepare";
import { compareId, expand, featureBounds, featureWidth, touches } from "../../core/spatial";
import { corners, distance, heading, interpolate, occupies, offset, relative, sweep, within } from "../metric";

type Approach = NonNullable<Obligation["approach"]>;
export type FairOffer = Readonly<{ point: XZ; approach?: Approach }>;
const span = 5.8;
const width = 2.2;
const unavailable = ["residential","industrial","service"] as const;

/** @param c - Resolved physical context, not a demanded style override.
 * @returns Both regions share the street-side contract. A receiving road
 * may have another regional style, but neither end may use working land. */
export function parkContext(c:Context | undefined) {
  return !!c && (c.region === "american" || c.region === "russia") &&
    (c.era === undefined || c.era === "modern") && c.urbanDetail !== 0 &&
    (c.industry ?? 0) < .45 && (c.cultivation ?? 0) < .16 &&
    c.landUse !== "service" && c.landUse !== "industrial";
}

/** @param world - Compiled drawing. @param walk - Actual or proposed entry
 * envelope. @returns Whether it preserves protected and nonpublic land. */
export function publicParkWalk(world:Prepared,walk:readonly XZ[]) {
  if(!walk.every(q => parkContext(world.contextAt(q))) ||
    world.protectedLand?.(walk) || world.landUseOverlap?.(walk,unavailable))return false;
  const scope=boundsOf(walk);
  // A named park quota does not revoke a second authored reserve. Levels
  // on the same field can have different layouts, but not different uses.
  return !world.map.features.some(f=>f.kind==="area"&&!f.id.startsWith("~auto:")&&
    (f.role==="forest"||f.role==="lake"||f.role==="sea"||f.role==="cave"||f.role==="field")&&
    touches(featureBounds(f),scope)&&polygonsOverlap({id:"district-fair-footprint",kind:"area",role:"context",points:walk},f));
}

/** @param world - Compiled drawing, before local infill.
 * @param demand - Exactly one named quota in an explicitly mixed district.
 * @returns A limited list of perpendicular mouths from original road
 * segments. The historic and roadway leases are not touched. Measured
 * compound placement and indexed pedestrian lips still have to pass. */
export function amusementOffers(world:Prepared,demand:Obligation):FairOffer[] {
  const land=demand.area;
  if (!land || land.role!=="district" || land.context?.landUse!=="mixed") return [];
  const bounds=boundsOf(land.points);
  if (Math.min(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)<27) return [];
  const center=land.points.reduce((p,q)=>({x:p.x+q.x/land.points.length,z:p.z+q.z/land.points.length}),{x:0,z:0});
  const search=expand(bounds,10);
  const local=world.map.features.filter(f=>f.kind==="line"&&touches(featureBounds(f),search)).sort(compareId);
  const roads=world.authoredRoads.filter(f=>touches(featureBounds(f),search)).slice(0,20);
  const accepted:Array<{point:XZ;approach:Approach;rank:number;id:string}>=[];
  for(const road of roads){
    const roadWidth=featureWidth(road);
    if((road.height ?? 0)!==0 || roadWidth<8.8 || roadWidth>20)continue;
    for(let i=1;i<road.points.length&&i<64;i++){
      const a=road.points[i-1],b=road.points[i];
      if(!a||!b)continue;
      const length=distance(a,b),axis=heading(a,b),margin=5.1;
      if(length<2*margin+3||!touches(expand(boundsOf([a,b]),roadWidth/2+span),search))continue;
      const middle=Math.max(margin,Math.min(length-margin,relative(a,axis,center).z));
      for(const d of [0,-5,5,-11,11]){
        const station=middle+d;
        if(station<margin||station>length-margin)continue;
        const centerline=interpolate(a,b,station/length);
        for(const side of [-1,1]){
          const yaw=axis+side*Math.PI/2;
          const requested=demand.need.yaw;
          if(requested!==undefined&&Math.abs(Math.atan2(Math.sin(requested-yaw),Math.cos(requested-yaw)))>.006)continue;
          const at=offset(centerline,yaw,0,-(roadWidth+span)/2);
          const point=offset(at,yaw,0,-span/2-9);
          const loop=corners(at,yaw,width,span+.24);
          if(!pointInPolygon(point,land.points)||!loop.every((q,j)=>
            pointInPolygon(q,land.points)&&within(land.points,q,loop[(j+1)%loop.length]??q,.001)))continue;
          if(!publicParkWalk(world,loop))continue;
          // Survey the paved approach without authorizing unrelated
          // rights-of-way in the gap between the two native structures.
          if(local.some(f=>f.kind==="line"&&f.points.some((first,j)=>{
            const last=f.points[j+1];
            if(!last)return false;
            if(f.id===road.id && Math.abs(relative(centerline,yaw,first).z)<.003 &&
              Math.abs(relative(centerline,yaw,last).z)<.003)return false;
            return occupies(loop,sweep(first,last,featureWidth(f)/2+.02));
          })))continue;
          accepted.push({point,rank:Math.abs(d)+.02*distance(point,center),
            id:JSON.stringify([road.id,i,side,station]),approach:{at,width,depth:span,yaw,amusement:true,
              stadiumStreet:{id:road.id,width:roadWidth}}});
        }
      }
    }
  }
  return accepted.sort((a,b)=>a.rank-b.rank||compareId(a,b)).slice(0,8);
}

/** @param world - Complete authored drawing, before decoration and before page cropping.
 * @returns Optional public park opportunities. One light lottery per explicitly
 * mixed, sufficiently roomy district. No inferred district, unspecified land
 * programme, small residential block or arbitrary seed gets a mandatory park.
 * The same full-mask and actual sidewalk proof used by authored parks still
 * has to pass; a failed offer emits neither an object nor an authoring issue. */
export function optionalAmusement(world: Prepared): Obligation[] {
  if (world.map.mode !== "exterior" || !world.authoredRoads.length) return [];
  const wanted = world.map.features.filter(f =>
    f.kind === "point" && f.role === "object" && f.need?.classId === amusementCourt);
  const districts = world.map.features.filter((f): f is Area =>
    f.kind === "area" && f.role === "district" && !f.id.startsWith("~auto:") &&
    f.context?.landUse === "mixed" &&
    !f.required?.some(n => n.classId === amusementCourt)).sort(compareId);
  const offers: Obligation[] = [];
  for (const land of districts.slice(0, 40)) {
    const { min, max } = boundsOf(land.points);
    if (Math.min(max.x - min.x, max.z - min.z) < 52 || areaSize(land) < 4800) continue;
    // The full lot is validated by the survey. This point only reads the
    // policy; a deeply concave district with no representative centre may skip.
    const centre = { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2 };
    if (!pointInPolygon(centre, land.points) || wanted.some(f =>
      f.kind === "point" && pointInPolygon(f.at, land.points))) continue;
    const c = world.contextAt(centre), detail = c.urbanDetail ?? 0.62, density = c.density ?? 0.52;
    if (!parkContext(c) || c.landUse !== "mixed" || detail < 0.46 || density < 0.18 ||
      (c.centrality ?? 0.36) > 0.82 || (c.urbanRelief ?? 0) > 0) continue;
    const id = JSON.stringify(["optional-amusement", land.id]);
    // Variety is scoped to the real district, never re-rolled on page/LOD.
    if (dice(world.map.seed, id) >= 0.22 + 0.45 * detail) continue;
    const includePlay = dice(world.map.seed, id + ":family") < 0.25 + 0.45 * density;
    offers.push({
      id, source: land.id, area: land, points: [], priority: land.priority ?? 0, optional: true,
      need: { classId: amusementCourt, params: { carousel: true, ...(includePlay && { familyPlay:true }) } },
    });
    if (offers.length === 4) break; // Bound all-detail audits in a very large authored drawing.
  }
  return offers;
}
