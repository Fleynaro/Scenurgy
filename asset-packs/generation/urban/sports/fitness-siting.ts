import type { Bounds, Context, PageInput, Surface, XZ } from "../../contracts";
import { boundsOf, dice, pointInPolygon } from "../../core/geometry";
import { compareId, expand, featureBounds, featureWidth, spatialIndex, touches } from "../../core/spatial";
import type { Obligation } from "../../core/prepare";
import type { District } from "../district";
import { roadY } from "../district";
import type { Parcel } from "../frontage";
import { openUse } from "../garden";
import { address, corners, distance, heading, interpolate, occupies, offset, sweep, within } from "../metric";
import type { streets } from "../network";
import { allocate } from "../projection";
import type { RoadPiece } from "../types";
import { conflict, type FrontageClearance } from "../wayside";

type StreetPlan = ReturnType<typeof streets>;
type FitnessForm = "strength" | "balance";

export type FitnessLease = Readonly<{
  /** Actual native street body, not a stylised path or home entrance. */
  road: RoadPiece;
  /** Pedestrian-only link from public sidewalk to the training floor. */
  gate: NonNullable<Obligation["approach"]>;
  /** Full surveyed public envelope, including the open entry. */
  boundary: readonly XZ[];
  /** Dry bearing used by both native bodies. */
  datum: number;
  /** Floor centre; the public parcel remains centred on its full envelope. */
  floor: XZ;
  width: number;
  depth: number;
  form: FitnessForm;
}>;

const entrance = 3.55;
const throat = 2.6;
const fitMargin = 0.6;
// The deeper profile offers a second low transfer rail; the short one
// retains pull-up/dip rails and a separate place to sit and recover.
const profiles = [{width:10.65, depth:10.4}, {width:10.65, depth:9.8}] as const;
const noSports = ["residential", "industrial", "service"] as const;

/** @param c - Effective board context at outdoor grade.
 * @returns True only for detailed modern public estate space. Manual zero,
 * a specifically passive field and private/exclusive zones are not demand. */
export function fitnessAllowed(c:Context) {
  return c.region==="russia" && (!c.era || c.era==="modern") &&
    (c.density??.64)>=.54 && (c.urbanDetail??1)>=.58 && !c.urbanRelief &&
    (c.industry??0)<.35 && (c.cultivation??0)<.16 && c.parkPaths===undefined &&
    c.landUse!=="residential" && c.landUse!=="industrial" && c.landUse!=="service";
}

/** @param p - Occupation already selected by the whole frontage planner.
 * @param seed - World seed used for the already declared open-use programme.
 * @returns Whether visitors must not displace public planting or a walk
 * to make room for sporting noise, even right outside its footprint. */
function quiet(p: Parcel, seed:number) {
  return p.estateGarden || p.parkWalk || p.promenade || p.green || p.ribbonPocket ||
    p.quayAccess || p.bank || p.courtLink || openUse(p,seed)!==undefined;
}

/** @param loop - Oriented candidate, metres.
 * @param d - Current district, not the nearest city centre.
 * @param input - Effective restrictions and vegetation/occupation authoring.
 * @returns True only if the entire parcel lies on available urban land.
 * Deliberate field, forest, park and relief ground keep their programme. */
function inPublicFabric(loop:readonly XZ[], d:District, input:PageInput) {
  const b=boundsOf(loop);
  if (!loop.every((p,i)=>fitnessAllowed(input.contextAt(p)) && pointInPolygon(p,d.zone.points) &&
    within(d.zone.points,p,loop[(i+1)%loop.length] ?? p,.005)) ||
    input.protectedLand?.(loop) || input.landUseOverlap?.(loop,noSports)) return false;
  return !input.map.features.some(f=>f.kind==="area" && !f.id.startsWith("~auto:") &&
    (f.role==="field" || f.role==="forest" || f.role==="lake" || f.role==="sea" || f.role==="cave") &&
    touches(boundsOf(f.points),b) && (loop.some(p=>pointInPolygon(p,f.points)) ||
      f.points.some(p=>pointInPolygon(p,loop)) ||
      loop.some((p,i)=>!outsideSegment(f.points,p,loop[(i+1)%loop.length] ?? p))));
}

/** @param polygon - Occupied closed outline.
 * @param a - First metric end of a proposed public edge.
 * @param b - Other metric end.
 * @returns True if the candidate edge does not cross the authored outline. */
function outsideSegment(polygon:readonly XZ[],a:XZ,b:XZ) {
  // Witness actual edge intersections; corners alone miss thin protected
  // park fingers extending through the middle of an otherwise open bay.
  const side=(p:XZ,q:XZ,r:XZ)=>(q.x-p.x)*(r.z-p.z)-(q.z-p.z)*(r.x-p.x);
  return !polygon.some((p,i)=>{
    const q=polygon[(i+1)%polygon.length];
    if(!q || Math.max(a.x,b.x)<Math.min(p.x,q.x) || Math.max(p.x,q.x)<Math.min(a.x,b.x) ||
      Math.max(a.z,b.z)<Math.min(p.z,q.z) || Math.max(p.z,q.z)<Math.min(a.z,b.z))return false;
    return side(a,b,p)*side(a,b,q)<=0 && side(p,q,a)*side(p,q,b)<=0;
  });
}

/** @param occupied - Complete street-front inventory with retained housing,
 * parks and public paths; not just the current renderer's visible bodies.
 * @param plan - Local signed road/estate network.
 * @param input - Current page context and admitted reservations.
 * @param surface - Exact native dry bearing query.
 * @param clear - Existing street/terrain/priority clearance authority.
 * @returns Sparse new public micro-sites. The closest established home is
 * demand evidence, not the right to walk through that home's lot. Every new
 * site opens on its own native kerb and consumes otherwise unallocated land. */
export function signedFitnessGrounds(occupied:readonly Parcel[], plan:StreetPlan, input:PageInput,
  surface:Surface, clear:FrontageClearance):Parcel[] {
  if(!surface.bearing || !plan.estateFeeders.size)return [];
  const bearing=surface.bearing;
  const homes=new Map<string,Parcel[]>();
  for(const p of occupied) {
    if(!p.estateFeeder || p.court || p.exposed || !p.kerbReach || quiet(p,input.map.seed))continue;
    const found=homes.get(p.corridor);
    if(found)found.push(p);else homes.set(p.corridor,[p]);
  }
  if(!homes.size)return [];
  const claims=spatialIndex(occupied.map(value=>({bounds:value.bounds,value})));
  const nonMotor=spatialIndex(input.map.features.flatMap(f=>f.kind==="line" &&
    (f.role==="river" || f.role==="tram") ? [{bounds:featureBounds(f),value:f}] : []));
  const eligible:Array<{lot:Parcel;score:number}>=[];
  for(const piece of plan.estateFeeders) {
    const known=homes.get(piece.id), district=plan.fronts.get(piece), l=piece.route.links[0];
    const a=l&&piece.route.nodes[l.from], b=l&&piece.route.nodes[l.to];
    if(!known?.length||!district||!l||!a||!b||piece.route.links.length!==1||piece.classId!=="road"||
      piece.at.y!==roadY||l.deck||l.bend||l.use||l.transitOnly||l.crossing||a.y!==0||b.y!==0||
      piece.route.tram?.length||piece.route.drives?.length||l.width>16||district.density<.54)continue;
    const cross=allocate(l);
    if(Math.min(cross.walkLeft??0,cross.walkRight??0)<1.39)continue;
    const from=offset(piece.at,piece.yaw,a.x,a.z), to=offset(piece.at,piece.yaw,b.x,b.z);
    const length=distance(from,to), tangent=heading(from,to);
    let best: typeof eligible[number] | undefined;
    for(const profile of profiles) {
      const w=profile.width+fitMargin,d=profile.depth+entrance;
      const margin=w/2+5.4;
      const stride=2.75*Math.max(1,Math.ceil((length-2*margin)/2.75/30));
      for(let along=margin;along<=length-margin;along+=stride) {
        const station=interpolate(from,to,along/length);
        for(const bank of [-1,1]) {
          const yaw=tangent+bank*Math.PI/2;
          const kerb=offset(station,yaw,0,-l.width/2);
          const at=offset(kerb,yaw,0,-d/2);
          // The same signed bank is required. Walking from the other side
          // cannot be inferred without a retained road crossing.
          const peers=known.filter(p=>Math.cos(p.yaw-yaw)>.95 && distance(p.at,kerb)<72)
            .sort((p,q)=>distance(p.at,kerb)-distance(q.at,kerb)||compareId(p,q));
          const host=peers[0];
          if(!host || !fitnessAllowed(input.contextAt(at)))continue;
          const boundary=corners(at,yaw,w,d), bounds=boundsOf(boundary);
          if(!inPublicFabric(boundary,district,input) ||
            claims(expand(bounds,1.45)).some(p=>quiet(p,input.map.seed)) ||
            nonMotor(bounds).some(f=>f.points.some((p,i)=>{
              const q=f.points[i+1];return !!q&&occupies(boundary,sweep(p,q,featureWidth(f)/2+.05));
            })))continue;
          const half=w/2+.4;
          // The sole clearance exemption is the collinear source road;
          // the other three sides remain outside every native corridor.
          const quad=[
            offset(station,yaw,half,0),offset(station,yaw,-half,0),
            offset(station,yaw,-half,-l.width/2-d-.65),
            offset(station,yaw,half,-l.width/2-d-.65),
          ] as const;
          if(!clear(district,quad,boundary,bounds,l.width))continue;
          const g=bearing(boundary), radius=Math.hypot(w,d)/2;
          if(!g||g.max-g.min>.075||surface.wetDistance(at)<radius+15||
            (surface.seaDistance?.(at)??Infinity)<radius+40||
            [at,...boundary].some(p=>(surface.urbanReliefAt?.(p)??0)>.01))continue;
          const id=address(piece.source,"public-fitness",piece.id,bank);
          // Feeder permissions are not inherited from the house object.
          // Construct an independent parcel whose only overlap concession
          // is its own certified link to the public sidewalk.
          const lot:Parcel={
            id,source:piece.source,at,yaw,bounds,width:w,depth:d,verge:0,roadWidth:l.width,
            station:Math.round(along*10),count:1,corridor:piece.id,block:bank,pavingWidth:w,
            kerbReach:0,returns:[],context:input.contextAt(at),centerScore:host.centerScore,
            urbanity:host.urbanity,density:host.density,village:false,court:true,exposed:false,
            fitness:{
              road:piece,boundary,datum:g.max,
              floor:offset(kerb,yaw,0,-entrance-profile.depth/2),
              gate:{at:offset(kerb,yaw,0,-entrance/2),yaw,width:throat,depth:entrance,sports:true,
                stadiumStreet:{id:piece.source,width:l.width}},
              width:profile.width,depth:profile.depth,
              form:profile.depth>=10.3 && peers.length<=2 && claims(expand(bounds,42)).some(p=>
                p.corridor===piece.id && (p.estateGarden||p.ribbonPocket) && distance(p.at,kerb)<42)
                ?"balance":"strength",
            },
          };
          if(claims(expand(bounds,.22)).some(p=>conflict(lot,p)))continue;
          const score=distance(host.at,kerb)+.2*dice(input.map.seed,id+":"+along.toFixed(3));
          if(!best||score<best.score)best={lot,score};
        }
      }
      if(best)break;
    }
    if(best)eligible.push(best);
  }
  // Local separation is adjudicated against both owner halos. A change
  // of page or LOD cannot grant a second adjacent facility on this bank.
  return eligible.filter((a)=>touches(expand(input.bounds,27),a.lot.bounds) &&
    !eligible.some(b=>a!==b && distance(a.lot.at,b.lot.at)<46 &&
      (b.score<a.score || (b.score===a.score && b.lot.id<a.lot.id))))
    .map(a=>a.lot);
}
