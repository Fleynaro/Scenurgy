import { turnBaySection, roadSettings, type TurnBay } from "@scenurgy/routes-pack/roadway";
import type { Context, Surface } from "../contracts";
import { dice, segmentDistance } from "../core";
import { laneEnvelope } from "../core/era";
import { projectedJunctionFootprint } from "./channelized-sites";
import type { Run, SurveyInput } from "./district";
import { mouthSetback, station, turn, type Junction } from "./junction";
import { corners, crosses, distance, hits, offset, sweep, within } from "./metric";
import { allocate } from "./projection";
import { regionalAsphalt } from "./street-finish";
import type { RoadPiece, Sweep } from "./types";

type Bay = TurnBay & { readonly width:number };
type Offer = { n:Junction; arm:number; run:Run; radius:number; bay:Bay; footprint:Sweep[]; rank:number };
const protectedNode=(n:Junction)=>n.nativeSetback!==undefined||n.annularApron!==undefined||!!n.rightTurn;
const wellSet=(c:Context | undefined):c is Context=>!!c && regionalAsphalt(c) &&
  (c.density??.6)>=.74 && (c.urbanDetail??1)>=.72 && (c.urbanRelief??0)===0 &&
  !c.wetness && !c.roadWear && !c.winter && !c.snow &&
  c.walkLeftDemand===undefined && c.walkRightDemand===undefined &&
  c.landUse!=="industrial" && c.landUse!=="service";

/** The extra band enters the actual street/terrain plan before parcels.
 * Only an established generated four-way and a long, clear standard
 * 18 m approach can bid. Keep other junctions, rails, pins and narrower
 * sites on their earlier native profiles. The far road mouth is never moved. */
export function fitTurnBays(nodes:ReadonlyMap<string,Junction>, edges:readonly Run[],
  input:SurveyInput, surface:Surface, rail:(r:Run)=>boolean, stock:readonly Sweep[],
  hub:(n:Junction)=>RoadPiece) {
  const read=input.contextAt, chosen=new Map<Run,Bay>();
  if(!read)return chosen;
  const plain=(r:Run)=>!r.hard&&!r.socket&&!r.overRiver&&!r.transitOnly&&!r.use&&!r.baseline&&!rail(r);
  const pins=input.map.features.flatMap(f=>f.kind==="point"?[{at:f.at,reach:Math.hypot(f.width??4,f.depth??4)/2}]:[]);
  function free(r:Sweep, incident:ReadonlySet<Run>) {
    return !input.reservations.some(s=>hits(s.bounds,r)) &&
      !pins.some(p=>segmentDistance(p.at,r.a,r.b)<=r.radius+p.reach) &&
      !stock.some(s=>crosses(s,r)) && !edges.some(e=>!incident.has(e)&&crosses(e,r));
  }
  function dry(q:Sweep,angle:number) {
    const length=distance(q.a,q.b),count=Math.max(1,Math.ceil(length/6));
    return Array.from({length:count+1},(_,i)=>i).every(i=>{
      const d=length*i/count;
      return [-q.radius,0,q.radius].every(x=>{
        const p=offset(q.a,angle,x,d);
        return wellSet(read!(p))&&surface.wetDistance(p)>18&&
          (surface.seaDistance?.(p)??Infinity)>150&&Math.abs(surface.urbanLiftAt?.(p)??0)<.002;
      });
    });
  }
  const offers:Offer[]=[];
  for(const n of nodes.values()) {
    const c=read(n.p);
    if(!wellSet(c)||n.arms.length!==4||protectedNode(n))continue;
    if(n.arms.some(a=>!plain(a.run)))continue;
    const major=n.arms.filter(a=>a.run.width===18),minor=n.arms.filter(a=>a.run.width>=8.8&&a.run.width<12);
    if(major.length!==2||minor.length!==2||turn(major[0]!.angle,major[1]!.angle)<2.96||
        turn(minor[0]!.angle,minor[1]!.angle)<2.8)continue;
    const gap=Math.min(Math.PI/2,...n.arms.flatMap((a,i)=>n.arms.slice(i+1).map(b=>turn(a.angle,b.angle))));
    if(gap<1.24)continue;
    const incident=new Set(n.arms.map(a=>a.run));
    for(const [k,{run,toward,angle}] of n.arms.entries()){
      if(run.width!==18||run.walks&&Math.abs(run.walks[0]-run.walks[1])>1e-7)continue;
      const other=nodes.get(station(toward));
      const isStart=station(n.p)===station(run.a);
      // A physical block may reserve a pocket at exactly one end even when
      // its two windows or owner pages are streamed in the opposite order.
      const pick=dice(input.map.seed,"left-pocket-end:"+run.id)<.5;
      if(pick!==isStart||!other||protectedNode(other)||other.arms.length<2||
          distance(run.a,run.b)>=107.5)continue;
      const width=20.8+Math.min(.8,.4*Math.floor(((c.density??.74)-.74)/.07));
      const radius=mouthSetback(width/2,gap);
      const length=distance(n.p,toward)-radius-other.radius;
      // Two or three waiting cars without taking the useful lead-in from
      // the next junction. Compact neighbourhood refuges remain a separate
      // treatment. Leave a further 2.5 m for a neighbouring trim to vary.
      if(length<50.8||n.arms.some(a=>distance(n.p,a.toward)-radius-
          (nodes.get(station(a.toward))?.radius??0)<12))continue;
      const bay={end:isStart?"start":"end",originalWidth:18,width,
        storage:Math.min(22,16+(length-50.8)*.54),taper:25.5+(width-20.8)*3} as const;
      const at=offset(n.p,angle,0,radius);
      const tail=offset(at,angle,0,bay.storage+bay.taper+1);
      const wide=sweep(at,tail,width/2+.18);
      const court=sweep(n.p,n.p,Math.hypot(radius,width/2)+.2);
      const left=minor.find(m=>Math.sin(m.angle-angle)>.65);
      if(!left||(nodes.get(station(left.toward))?.arms.length??0)<2||
          !run.district||!within(run.district.zone.points,at,tail,width/2+.5)||
          !free(wide,incident)||!free(court,incident)||
          input.protectedLand?.(laneEnvelope(at,tail,wide.radius,.2))||
          input.protectedLand?.(corners(n.p,0,court.radius*2,court.radius*2))||
          !dry(wide,angle)||!n.arms.every(a=>[-a.run.radius,0,a.run.radius].every(x=>{
            const q=offset(n.p,a.angle,x,radius);
            return wellSet(read(q)) && surface.wetDistance(q)>18 &&
              Math.abs(surface.urbanLiftAt?.(q)??0)<.002;
          })))continue;
      const section=allocate({from:0,to:1,width,pocketApproach:true,...(run.walks&&{walks:run.walks})},c);
      try {
        turnBaySection(roadSettings(section),bay,length-2.5);
        const arms=n.arms.map((a,i)=> i===k?{...a,run:{...a.run,width,radius:width/2}}:a);
        const candidate={...n,radius,arms,leftTurnPocket:k};
        const footprint=projectedJunctionFootprint(hub(candidate),c);
        if(!footprint.length)continue;
        const rank=dice(input.map.seed,"left-pocket-site:"+station(n.p)+":"+run.id)+length*.015;
        offers.push({n,arm:k,run,radius,bay,footprint,rank});
      } catch (error) { if(!(error instanceof RangeError))throw error; }
    }
  }
  for(const o of offers.sort((a,b)=>b.rank-a.rank||station(a.n.p).localeCompare(station(b.n.p)))){
    if(o.n.leftTurnPocket!==undefined||chosen.has(o.run))continue;
    const arm=o.n.arms[o.arm]!;
    o.n.arms[o.arm]={...arm,run:{...arm.run,width:o.bay.width,radius:o.bay.width/2}};
    o.n.radius=o.radius;
    o.n.leftTurnPocket=o.arm;
    o.n.junctionFootprint=o.footprint;
    chosen.set(o.run,o.bay);
  }
  return chosen;
}
