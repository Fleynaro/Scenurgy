import { priorityTableLength, type PriorityTableEnd } from "@scenurgy/routes-pack/roadway";
import type { Context, PageInput, Surface, XZ } from "../contracts";
import { inBounds } from "../core";
import { laneEnvelope } from "../core/era";
import type { CourtGate } from "./court-access";
import { collectorWidth } from "./interchange";
import { station } from "./junction";
import { distance, heading, hits, offset, relative, sweep } from "./metric";
import { allocate } from "./projection";
import { directTraffic } from "./traffic";
import type { RoadPiece } from "./types";
import { planUtilities } from "./utilities";

/** Both pieces are locally owned. A collector beyond the page may receive the
 * unchanged third socket, but its geometry is not part of the intervention. */
export interface PriorityCrossing {
  readonly road: RoadPiece;
  readonly hub: RoadPiece;
  readonly arm: number;
  readonly end: PriorityTableEnd;
}
type Span = { readonly road: RoadPiece; readonly end: PriorityTableEnd };

/** @param context - The resolved local district on the actual road or walking bank.
 * @returns Whether a low-speed residential neighbourhood may have a raised
 * crossing. Preserve other uses, authored demand, grade and wet/worn recipes. */
function localUse(context: Context) {
  return context.region === "russia" && (context.era ?? "modern") === "modern" &&
    (context.scifi ?? 0) <= 0.65 && context.urbanDetail !== 0 &&
    context.landUse !== "industrial" && context.landUse !== "service" &&
    (context.industry ?? 0) < 0.45 && (context.density ?? 0.6) >= 0.52 &&
    (context.urbanRelief ?? 0) === 0 && !(context.roadWear || context.wetness) &&
    context.walkLeftDemand === undefined && context.walkRightDemand === undefined;
}

/** @param p - Built road's stock transform. @param n - Native local node.
 * @returns A world-space exact mouth, independent of page request order. */
const world = (p: RoadPiece, n: XZ) => offset(p.at,p.yaw,n.x,n.z);

/** @param input - The owning window's canonical PageInput.
 * @param pieces - Actual trimmed lines and hubs, including neighbour references.
 * @param surface - The same ground/hydrology used to admit the road.
 * @param cuts - The owner has already admitted all driveway openings.
 * @param heritage - Existing manually protected historic geometry.
 * @returns At most one attachment per unambiguous dry feeder. No topology,
 * ports, original kerb widths or leases change. In particular, do not invent
 * a new crossing where the old one did not have two actual walking approaches. */
export function priorityCrossings(
  input: PageInput, pieces: readonly RoadPiece[], surface: Surface,
  cuts: ReadonlyMap<string, readonly CourtGate["cut"][]>, heritage: ReadonlySet<string>,
): PriorityCrossing[] {
  const explicit = new Set(input.map.features.flatMap(f=>
    f.kind==="line" && (f.role==="road" || f.role==="tram") ? [f.id] : []));
  const candidates=pieces.filter(h=>h.classId==="junction" && h.route.links.length===3 &&
    h.route.nodes[0]?.roundaboutRadius === undefined && h.route.links.some(l=>l.width===8.8) &&
    h.route.links.filter(l=>l.width===collectorWidth).length===2 &&
    inBounds(input.bounds,h.at) && localUse(input.contextAt(h.at)));
  if(!candidates.length) return [];
  const ends=new Map<string,Span[]>();
  for(const road of pieces) {
    const s=road.route.links[0];
    if(road.classId!=="road" || road.route.links.length!==1 || !s || s.bend || s.crossing ||
        s.transitOnly || s.deck || s.use || s.raisedTramRoadBands || road.route.tram?.length ||
        road.route.turnHeads?.length || explicit.has(road.source) || heritage.has(road.id)) continue;
    const a=road.route.nodes[s.from], b=road.route.nodes[s.to];
    if(!a || !b || a.supportY!==undefined || b.supportY!==undefined || a.y!==b.y) continue;
    for(const [n,end] of [[a,"start"],[b,"end"]] as const) {
      const key=station(world(road,n));
      const entries=ends.get(key)??[];
      entries.push({road,end});
      ends.set(key,entries);
    }
  }
  const offers: PriorityCrossing[] = [];
  const claimed=new Set<string>(), contested=new Set<string>();
  for(const hub of candidates) {
    const {at,route}=hub;
    if(hub.classId!=="junction" || !inBounds(input.bounds,at) || explicit.has(hub.source) || heritage.has(hub.id) ||
        route.links.length!==3 || route.tram?.length ||
        route.links.some(l=>l.from!==0 || l.use || l.bend || l.deck || l.transitOnly)) continue;
    const context=input.contextAt(at);
    if(!localUse(context) || surface.wetDistance(at)<20) continue;
    const arm=route.links.findIndex(l=>l.width===8.8);
    const major=route.links.filter(l=>l.width===collectorWidth);
    if(arm<0 || major.length!==2 || !directTraffic(hub,context)?.route.links[arm]?.crossing) continue;
    const minor=route.links[arm]!;
    const p=route.nodes[major[0]!.to],q=route.nodes[major[1]!.to],t=route.nodes[minor.to];
    if(!p||!q||!t||[p,q,t].some(n=>n.supportY!==undefined)) continue;
    const dot=(a:XZ,b:XZ)=>(a.x*b.x+a.z*b.z)/(Math.hypot(a.x,a.z)*Math.hypot(b.x,b.z));
    if(dot(p,q)>-.975 || Math.max(Math.abs(dot(p,t)),Math.abs(dot(q,t)))>.42) continue;
    const sockets=route.links.map(l=>route.nodes[l.to]).map(n=>n && ends.get(station(world(hub,n))));
    if(sockets.some(s=>s?.length!==1)) continue;
    const {road,end}=sockets[arm]![0]!;
    const link=road.route.links[0]!;
    if(link.width!==minor.width || !inBounds(input.bounds,road.at)||cuts.get(road.id)?.length) continue;
    const c=(input.streetContextAt??input.contextAt)(road.at);
    const allocated=allocate(link,c);
    if(!localUse(c) || allocated.lanes!==2 || allocated.laneWidth<2.5 ||
        Math.min(allocated.walkLeft??0,allocated.walkRight??0)<1.25) continue;
    const a=road.route.nodes[link.from]!, b=road.route.nodes[link.to]!;
    const length=distance(a,b);
    if(length<priorityTableLength) continue;
    const start=world(road,end==="start"?a:b), far=world(road,end==="start"?b:a);
    const yaw=heading(start,far);
    const limit=offset(start,yaw,0,priorityTableLength);
    const section=sweep(start,limit,minor.width/2);
    if(input.protectedLand?.(laneEnvelope(start,limit,minor.width/2,0)) ||
        input.reservations.some(r=>hits(r.bounds,section))) continue;
    const dry=[0,2.5,4.3,6,priorityTableLength].every(s=>[-1,0,1].every(side=>{
      const p=offset(start,yaw,side*minor.width/2,s);
      return localUse(input.contextAt(p)) && surface.wetDistance(p)>=15 &&
        Math.abs(surface.urbanLiftAt?.(p)??0)<=0.002;
    }));
    if(!dry) continue;
    // Don't move a real utility nor make an existing walking bank squeeze
    // around a pole at the new crossing landings. The other banks keep the
    // same original compact offsets; there is no changed private frontage.
    const utilities=planUtilities(road,input.map.seed,input.streetContextAt??input.contextAt);
    if(utilities?.posts.some(p=>{
      const s=relative(start,yaw,world(road,p)).z;
      return s>=2.85 && s<=5.75;
    })) continue;
    if(claimed.has(road.id)) contested.add(road.id);
    claimed.add(road.id);
    offers.push({road,hub,arm,end});
  }
  return offers.filter(s=>!contested.has(s.road.id));
}
