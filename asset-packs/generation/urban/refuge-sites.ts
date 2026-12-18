import { minimumRefugeRoad, type RefugeEnd } from "@scenurgy/routes-pack/roadway";
import type { Context, PageInput, Surface, XZ } from "../contracts";
import { dice, inBounds } from "../core";
import { laneEnvelope } from "../core/era";
import { touches } from "../core/spatial";
import type { CourtGate } from "./court-access";
import { station } from "./junction";
import { distance, heading, offset, relative, sweep } from "./metric";
import { allocate } from "./projection";
import { regionalAsphalt } from "./street-finish";
import { directTraffic } from "./traffic";
import type { RoadPiece } from "./types";
import { planUtilities } from "./utilities";

type End = { readonly road: RoadPiece; readonly end: RefugeEnd; readonly point: XZ; readonly away: XZ; };
export type RefugeSite = End & { readonly hub: RoadPiece; readonly arm: number; };
const at=(road:RoadPiece,p:XZ)=>offset(road.at,road.yaw,p.x,p.z);

/** Busy crossing demand must already be visible in the district. Keep
 * historical, railway, authored and terrain-fitted routes intact. */
function eligible(c:Context) {
  return regionalAsphalt(c) && (c.density??.6)>=.74 && (c.urbanDetail??1)>=.72 &&
    (c.urbanRelief??0)===0 && !c.roadWear && !c.wetness && !c.snow && !c.winter &&
    c.landUse!=="industrial" && c.landUse!=="service" &&
    c.walkLeftDemand===undefined && c.walkRightDemand===undefined;
}

/** Candidate inspection never moves a lane or creates a crossing by name.
 * Look up the exact road on the painted arm's measured external socket.
 * Commit only one approach per junction and one end per road. Restrict the
 * intervention to a single packet owner so the old zebra and both new zebra
 * halves can't coexist or vanish during streaming. */
export function refugeSites(input:PageInput,pieces:readonly RoadPiece[],surface:Surface,
  cuts:ReadonlyMap<string,readonly CourtGate["cut"][]>, claimed:ReadonlySet<string>,
  heritage:ReadonlySet<string>,
): RefugeSite[] {
  const explicit=new Set(input.map.features.flatMap(f=>f.kind==="line" && (f.role==="road"||f.role==="tram")?[f.id]:[]));
  const available=new Map<string,End[]>();
  const ready=(p:RoadPiece)=>!explicit.has(p.source)&&!heritage.has(p.id)&&inBounds(input.bounds,p.at);
  const contextAt=input.streetContextAt??input.contextAt;
  for(const road of pieces) {
    const e=road.route.links[0];
    if(road.classId!=="road" || !ready(road) || !e || road.route.links.length!==1 ||
        e.width<18 || e.bend || e.deck || e.crossing || e.use || e.transitOnly ||
        e.raisedTramRoadBands || road.route.tram?.length || road.route.turnHeads?.length ||
        claimed.has(road.id) || cuts.get(road.id)?.length)continue;
    const a=road.route.nodes[e.from], b=road.route.nodes[e.to], c=contextAt(road.at);
    if(!a||!b||a.supportY!==undefined||b.supportY!==undefined||a.y!==b.y||!eligible(c)||
        distance(a,b)<minimumRefugeRoad)continue;
    const p=allocate(e,c);
    if(p.lanes!==4 || 4*p.laneWidth-12<1.4-1e-8 || Math.min(p.walkLeft,p.walkRight)<1.4)continue;
    const s=at(road,a), t=at(road,b);
    for(const [point,away,end] of [[s,t,"start"],[t,s,"end"]] as const){
      const key=station(point), list=available.get(key)??[];
      list.push({road,end,point,away});available.set(key,list);
    }
  }
  if (!available.size) return [];
  const offers: { site:RefugeSite; rank:number }[]=[];
  for(const hub of pieces) {
    if(hub.classId!=="junction" || !ready(hub) || hub.route.slipLane ||
        hub.route.nodes[0]?.roundaboutRadius!==undefined || hub.route.tram?.length || hub.route.links.length!==4)continue;
    const c=input.contextAt(hub.at);
    if(!eligible(c))continue;
    const traffic=directTraffic(hub,c);
    if(!traffic?.posts.some(p=>p.classId==="traffic-signal"))continue;
    const major=hub.route.links.filter(l=>l.width>=18);
    if(major.length!==2 || Math.abs(major[0]!.width-major[1]!.width)>.2)continue;
    for(const [arm,edge] of traffic.route.links.entries()){
      if(!edge.crossing||edge.width<18)continue;
      const q=hub.route.nodes[edge.to];
      if(!q)continue;
      const hits=available.get(station(at(hub,q)));
      if(hits?.length!==1)continue;
      const e=hits[0]!, yaw=heading(e.point,e.away), limit=offset(e.point,yaw,0,15.3);
      if(!inBounds(input.bounds,limit))continue;
      const reach=edge.width/2;
      const area=sweep(e.point,limit,reach+.18);
      if(input.protectedLand?.(laneEnvelope(e.point,limit,reach,.2)) ||
          input.reservations.some(r=>touches(area.bounds,r.bounds)))continue;
      const physical=[0,3.1,6.15,10.1,15.3].every(s=>[-reach,0,reach].every(x=>{
        const point=offset(e.point,yaw,x,s);
        return eligible(contextAt(point)) && surface.wetDistance(point)>12 &&
          (surface.seaDistance?.(point)??Infinity)>12 && Math.abs(surface.urbanLiftAt?.(point)??0)<.002;
      }));
      if(!physical)continue;
      const posts=planUtilities(e.road,input.map.seed,contextAt)?.posts;
      if(posts?.some(p=>{
        const d=relative(e.point,yaw,at(e.road,p)).z;
        return d>=4.4&&d<=7.9;
      }))continue;
      const seed=dice(input.map.seed,"paired-refuge:"+hub.id+":"+e.road.id);
      offers.push({site:{...e,hub,arm},rank:seed+.002*Math.min(55,distance(e.point,e.away))});
    }
  }
  const hubs=new Set<string>(), roads=new Set<string>(), results:RefugeSite[]=[];
  for(const {site} of offers.sort((a,b)=>b.rank-a.rank)){
    if(hubs.has(site.hub.id)||roads.has(site.road.id))continue;
    hubs.add(site.hub.id);roads.add(site.road.id);results.push(site);
  }
  return results;
}
