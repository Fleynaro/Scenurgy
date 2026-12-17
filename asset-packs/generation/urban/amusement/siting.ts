import { amusementCourt } from "./court";
import type { Area, Context, XZ } from "../../contracts";
import { boundsOf, dice, pointInPolygon } from "../../core/geometry";
import { areaSize, polygonsOverlap, type Obligation, type Prepared } from "../../core/prepare";
import { compareId, expand, featureBounds, featureWidth, touches } from "../../core/spatial";
import { corners, distance, heading, interpolate, occupies, offset, relative, sweep, within } from "../metric";

type Approach = NonNullable<Obligation["approach"]>;
export type FairOffer = Readonly<{
  point: XZ;
  approach?: Approach;
  /** Optional expanded trial. Its compact fallback keeps the original recipe. */
  grounds?: "district";
}>;
const span = 5.8;
const width = 2.2;
const unavailable = ["residential","industrial","service"] as const;
const gardenWidth = 112;
const gardenDepth = 68;
const compactStations = [0,-5,5,-11,11] as const;
const broadStations = [0,-7,7,-15,15,-23,23] as const;

/** A zero housing density is not alone a request for a ride. The positive
 * park-walk axis and the authored mixed polygon describe an open reserve.
 * Do not turn an ordinary vacant field or a denser downtown into a theme park. */
function reservedGround(land:Area) {
  return land.context?.landUse === "mixed" && land.context.density === 0 &&
    (land.context.parkPaths ?? 0) >= .56;
}
function ample(land:Area) {
  const {min,max}=boundsOf(land.points);
  return Math.min(max.x-min.x,max.z-min.z)>=76 && areaSize(land)>=9000;
}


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
  const explicitLarge=demand.need.params?.grounds==="district";
  const broad=ample(land)&&(explicitLarge||!!demand.optional&&reservedGround(land));
  if(explicitLarge&&!broad)return [];
  const accepted:Array<FairOffer&{rank:number;id:string}>=[];
  const large:Array<FairOffer&{rank:number;id:string}>=[];
  const stations=broad ? [...new Set([...compactStations,...broadStations])] : compactStations;
  const fits=(loop:readonly XZ[])=>loop.every((q,j)=>
    pointInPolygon(q,land.points)&&within(land.points,q,loop[(j+1)%loop.length]??q,.001));
  const clear=(loop:readonly XZ[],road:string,centreline:XZ,yaw:number)=>!local.some(f=>
    f.kind==="line"&&f.points.some((first,j)=>{
      const last=f.points[j+1];
      if(!last)return false;
      if(f.id===road&&Math.abs(relative(centreline,yaw,first).z)<.003&&
        Math.abs(relative(centreline,yaw,last).z)<.003)return false;
      return occupies(loop,sweep(first,last,featureWidth(f)/2+.02));
    }));
  const pinClear=(loop:readonly XZ[])=>!world.map.features.some(f=>
    f.kind==="point"&&!!f.need&&pointInPolygon(f.at,loop));
  for(const road of roads){
    const roadWidth=featureWidth(road);
    if((road.height ?? 0)!==0 || roadWidth<8.8 || roadWidth>20)continue;
    for(let i=1;i<road.points.length&&i<64;i++){
      const a=road.points[i-1],b=road.points[i];
      if(!a||!b)continue;
      const length=distance(a,b),axis=heading(a,b),margin=5.1;
      if(length<2*margin+3||!touches(expand(boundsOf([a,b]),roadWidth/2+span),search))continue;
      const middle=Math.max(margin,Math.min(length-margin,relative(a,axis,center).z));
      for(const d of stations){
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
          if(!pointInPolygon(point,land.points)||!fits(loop)||
            !publicParkWalk(world,loop)||!clear(loop,road.id,centerline,yaw))continue;
          const row={point,rank:Math.abs(d)+.02*distance(point,center),
            id:JSON.stringify([road.id,i,side,station]),approach:{at,width,depth:span,yaw,
              amusement:true as const,stadiumStreet:{id:road.id,width:roadWidth}}};
          if(!explicitLarge&&compactStations.some(k=>k===d))accepted.push(row);
          if(!broad||!broadStations.some(k=>k===d))continue;
          // Reserve enough continuous depth *behind* the short signed
          // throat. This is a cheap orientation trial, not a promise to
          // stretch or flatten the final native footprint.
          const rear=offset(at,yaw,0,-(span+gardenDepth)/2);
          const park=corners(rear,yaw,gardenWidth,gardenDepth);
          const region=world.contextAt(rear).region;
          if(!fits(park)||!publicParkWalk(world,park)||!clear(park,road.id,centerline,yaw)||
            !pinClear(park)||[rear,...park].some(q=>{
              const c=world.contextAt(q);
              return c.region!==region||(c.urbanRelief??0)>0||!!demand.optional&&
                (c.density!==0||(c.parkPaths??0)<.56);
            }))continue;
          // Do not hide narrow restored housing inside the candidate's
          // continuous open grounds merely because corner probes miss it.
          if(demand.optional&&world.map.features.some(f=>f.kind==="area"&&f.id!==land.id&&
            (f.role==="district"||f.role==="context")&&(f.context?.density??0)>0&&
            (f.priority??0)>=(land.priority??0)&&touches(featureBounds(f),boundsOf(park))&&
            polygonsOverlap({id:"large-public-grounds",kind:"area",role:"context",points:park},f)))continue;
          large.push({...row,grounds:"district"});
        }
      }
    }
  }
  const rank=(a:typeof accepted[number],b:typeof accepted[number])=>a.rank-b.rank||compareId(a,b);
  if(explicitLarge)return large.sort(rank).slice(0,6);
  if(!large.length)return accepted.sort(rank).slice(0,8);
  return [...large.sort(rank).slice(0,4),...accepted.sort(rank).slice(0,4)];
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
    const reserved=reservedGround(land)&&ample(land)&&c.density===0&&(c.parkPaths??0)>=.56;
    if (!parkContext(c) || c.landUse !== "mixed" || detail < 0.46 ||
      (density < 0.18 && !reserved) ||
      (c.centrality ?? 0.36) > 0.82 || (c.urbanRelief ?? 0) > 0) continue;
    const id = JSON.stringify(["optional-amusement", land.id]);
    // Variety is scoped to the real district, never re-rolled on page/LOD.
    if (dice(world.map.seed, id) >= 0.22 + 0.45 * detail) continue;
    const familyDensity=reserved ? world.map.context?.density ?? .52 : density;
    const includePlay = dice(world.map.seed, id + ":family") < 0.25 + 0.45 * familyDensity;
    offers.push({
      id, source: land.id, area: land, points: [], priority: land.priority ?? 0, optional: true,
      need: { classId: amusementCourt, params: { carousel: true, ...(includePlay && { familyPlay:true }) } },
    });
    if (offers.length === 4) break; // Bound all-detail audits in a very large authored drawing.
  }
  return offers;
}
