import type { Area, Bounds, Feature, Page, PageInput, Reservation, XZ } from "../contracts";
import { publicWay } from "../urban/sidewalk";
import { streets } from "../urban/network";
import { frontages } from "../urban/frontage";
import { offset } from "../urban/metric";
import { streetJunctionFootprint } from "../urban/projection";
import type { SurveyInput } from "../urban/district";
import { type surfaceFor } from "../terrain";
import { distance, fade } from "../terrain/fields";
import { inlandShoulders } from "../terrain/inland-shoulder";
import { boundsOf, LIMITS, owner, PAGE_SIZE, pageBounds } from "./geometry";
import { encloses, type Prepared } from "./prepare";
import { expand, featureBounds, featureWidth, spatialIndex, touches } from "./spatial";

type OwnerInput = Readonly<{
  surface: ReturnType<typeof surfaceFor>;
  layout: PageInput & SurveyInput;
}>;
const ownerBudget = 48;
const pairBudget = 32;
// Authoritative route/parcel planners already query larger halos. Survey
// one extra complete native owner beyond every positive soil footprint so
// a gradual bank never eats an occurrence arriving from an adjacent page.
const occupancyReach = PAGE_SIZE + 12;
const allowedAreas = new Set(["context", "city", "district", "settlement", "mountain", "forest"]);
// A lake or river anywhere in the same document need not govern a
// detached city. Keep a full 96 m surveyed bank band around the target
// host, wider than the 84 m potential shoulder exclusion. Widths are
// included in the query; a very narrow curve can conservatively veto.
const freshSetback = 96;
const freshWater = (f: Feature) =>
  (f.kind === "area" && f.role === "lake") || (f.kind === "line" && f.role === "river");
const key = ({ x, z }: Page) => x + ":" + z;
const point = (p: XZ): Bounds => ({ min: p, max: p });

function clip(a: Bounds,b: Bounds): Bounds | undefined {
  const q={min:{x:Math.max(a.min.x,b.min.x),z:Math.max(a.min.z,b.min.z)},
    max:{x:Math.min(a.max.x,b.max.x),z:Math.min(a.max.z,b.max.z)}};
  return q.max.x>q.min.x && q.max.z>q.min.z ? q : undefined;
}
function* owners(b: Bounds) {
  const min=owner(b.min),max=owner(b.max);
  for(let x=min.x;x<=max.x;x++)for(let z=min.z;z<=max.z;z++)yield {x,z};
}
type Site = Readonly<{city: Area; mountain?: Area; bounds: Bounds}>;

/** @param p - Physical 4 m terrain station already inside a literal host.
 * @param inset - Metres inside the nearest eligible host boundary.
 * @param surface - Read-only original ground, before optional fill.
 * @returns A portion of existing suppressed terrain, tapering into the
 * last occupied streets and city core. Do not generate a second noise
 * field: a naturally low basin must not suddenly acquire a mound. */
function rollingFringe(p:XZ,inset:number,surface:ReturnType<typeof surfaceFor>):number {
  const edge=(1-fade(inset-12,22))*fade(inset-86,38);
  if(edge<=0)return 0;
  const land=surface.landscape, s=land.survey(p);
  if(s.road<=32 || s.wet<=84 || s.field<=8)return 0;
  const strength=land.urbanRelief(s);
  if(strength<=0)return 0;
  const natural=land.elevation(p,{...s,city:Infinity,road:Infinity,relief:0});
  const graded=land.elevation(p,s);
  // A bounded fill, no excavation. The actual solver limits the persisted
  // grade and zeroes every triangle overlapping a hard leased envelope.
  return Math.max(0,natural-graded)*.53*edge*strength;
}

/** First-size signed inland authoring pass. Areas with routed water,
 * reservations from mandatory actors, theatres or other unsupported work
 * keep their original physical stage near each certified host. A separate
 * water basin cannot flatten a west-side dry town. Close only genuine compact polygons;
 * no ordinary seed gains a hill or a second city survey. A compact Russian
 * low-rise author may opt in to restoring the existing low hills without
 * drawing a separate mountain. This uses exactly the same signed census.
 *
 * Native, Horizon and Apron all receive the returned address sampler.
 * It reads the original owner planners once per revision, never projected
 * pages, stock or viewpoints. A missing/failed owner excludes its full
 * uncertainty reach rather than borrowing a neighbour’s lease capacity. */
export function inlandGround(prepared: Prepared, read: (page: Page) => OwnerInput) {
  const {map}=prepared;
  if (map.mode!=="exterior" || prepared.obligations.length || prepared.protectedLand ||
      ((map.context?.urbanRelief??0)<=0 &&
        !map.features.some(f=>(f.context?.urbanRelief??0)>0))) return;
  if ((map.context?.era??"modern")!=="modern" ||
      map.features.some(f=>(f.context?.era??"modern")!=="modern" ||
        (f.context?.cultivation??0)>0 || (f.context?.parkPaths??0)>0 ||
        (f.kind==="area" ? !!f.enclosure || (!freshWater(f) && !allowedAreas.has(f.role)) :
          !freshWater(f) && (f.kind!=="line" || f.role!=="road" || featureWidth(f)>=17)))) return;
  const mountains=map.features.filter((f):f is Area=>f.kind==="area"&&f.role==="mountain"&&!f.id.startsWith("~auto:"));
  const cities=map.features.filter((f):f is Area=>f.kind==="area"&&
    (f.role==="city"||f.role==="settlement")&&!f.id.startsWith("~auto:"));
  if (!cities.length || mountains.length*cities.length>pairBudget) return;
  const lowland=mountains.length===0 &&
    (map.context?.region==="russia" || map.features.some(f=>f.context?.region==="russia"));
  if(!mountains.length&&!lowland)return;
  const waters=map.features.filter(freshWater);
  // Existing explicit massif rules stay exactly as they were. Only a
  // compact lowland shoulder earns independent hydrological admission.
  if(mountains.length&&waters.length)return;
  const freshwater=waters.length
    ? spatialIndex(waters.map(value=>({bounds:featureBounds(value),value}))) : undefined;
  // Do not widen the existing mountainous pass or alter its regional
  // semantics. The new fallback is only for layouts with no explicit massif.
  const rollScopes = lowland ? map.features
    .filter((f): f is Area => f.kind === "area" && (f.context?.urbanRelief ?? 0) > 0 &&
      (f.role === "context" || (f.role === "district" && !f.id.startsWith("~auto:"))))
    .map(area => ({ area, bounds: boundsOf(area.points) })) : [];
  const patches:Site[]=[];
  const budget=new Set<string>();
  function add(site:Site):boolean {
    const {bounds}=site;
    // Reject giant spreads in O(budget), not kilometres of raster land.
    for(const p of owners(expand(bounds,occupancyReach))){
      if(Math.abs(p.x)>LIMITS.pageIndex||Math.abs(p.z)>LIMITS.pageIndex)return false;
      budget.add(key(p));
      if(budget.size>ownerBudget)return false;
    }
    patches.push(site);
    return patches.length<=pairBudget;
  }
  for(const city of cities) {
    const bounds=boundsOf(city.points);
    if(lowland) {
      if(freshwater?.(expand(bounds,freshSetback)).length)continue;
      // Only a real request attached to this host, not another city's mask,
      // can start the cost of certifying the terrain.
      const requested=(city.context?.urbanRelief??map.context?.urbanRelief??0)>0 ||
        rollScopes.some(scope=>touches(scope.bounds,bounds)&&encloses(scope.area,city));
      if(requested&&!add({city,bounds}))return;
    } else for(const mountain of mountains) {
      const both=clip(bounds,boundsOf(mountain.points));
      if(both&&!add({city,mountain,bounds:both}))return;
    }
  }
  if(!patches.length)return;
  const active=spatialIndex(patches.map(value=>({bounds:value.bounds,value})));
  const surveyed=new Map<string,ReturnType<typeof surfaceFor>>();
  const leases=new Map<string,readonly Reservation[]|null>();

  function lease(page:Page):readonly Reservation[]|null {
    const id=key(page);
    if(leases.has(id))return leases.get(id)!;
    let owned:readonly Reservation[]|null=null;
    try {
      if(!budget.has(id) || prepared.zoningIssues(pageBounds(page)).length)return null;
      const {surface,layout}=read(page);
      if(surface.issues.length||surface.portals.length||surface.landscape.marine)return null;
      const plan=streets(layout,surface);
      if(plan.issues.length||plan.depots.length)return null;
      const way=publicWay(plan,layout,surface);
      const lots=frontages(plan,way.layout,surface);
      const junctions:Reservation[]=[];
      for(const piece of plan.pieces){
        if(piece.classId!=="junction")continue;
        const context=(layout.streetContextAt??layout.contextAt)(piece.at);
        for(const [i,sector] of streetJunctionFootprint(piece.route,context).entries()){
          const bounds=boundsOf(sector.map(([x,,z])=>offset(piece.at,piece.yaw,x,z)));
          junctions.push({id:piece.id+":soil-junction:"+i,bounds});
        }
      }
      owned=[
        ...way.layout.reservations,...way.pavement,...junctions,
        ...lots.flatMap(lot=>lot.parkWalk
          ? lot.parkWalk.footprint.map((bounds,i)=>({id:lot.id+":"+i,bounds}))
          : [{id:lot.id,bounds:lot.bounds}]),
      ];
      surveyed.set(id,surface);
      return owned;
    } catch {
      // An optional display feature cannot make an otherwise valid page
      // unavailable. Coverage around the uncertain owner remains flat.
      return null;
    } finally {
      leases.set(id,owned);
    }
  }
  const base=(p:XZ)=>surveyed.get(key(owner(p)));
  const field=inlandShoulders({
    active:core=>active(core).length>0,
    census(window){
      const covered=new Set<string>();
      const unsafe:Bounds[]=[];
      const reserved:Reservation[]=[];
      for(const pair of active(window)){
        const need=clip(pair.bounds,window);
        if(!need)continue;
        for(const page of owners(expand(need,occupancyReach))){
          const id=key(page);
          if(covered.has(id))continue;
          covered.add(id);
          const bounds=pageBounds(page), ledgers=lease(page);
          if(!ledgers)unsafe.push(expand(bounds,PAGE_SIZE));
          else reserved.push(...ledgers.filter(r=>touches(window,r.bounds)));
        }
      }
      return {protected:reserved,unknown:unsafe};
    },
    potential(p){
      const surface=base(p);
      if(!surface)return 0;
      const candidates=active(point(p));
      if(!lowland)return candidates.some(a=>a.mountain&&distance(p,a.city)<-12&&distance(p,a.mountain)<-12)
        ? surface.landscape.inlandHint(p) : 0;
      let potential=0;
      for(const {city} of candidates) {
        const inset=-distance(p,city);
        if(inset<=12||inset>=124)continue;
        // Apply inherited values, including an explicit nested zero or a
        // change to nonresidential or American stock. A disputed context
        // does not grant fill; the base page handles its own diagnostics.
        try {
          const c=prepared.contextAt(p);
          if(c.region!=="russia"||(c.urbanRelief??0)<=0||(c.density??.5)>.49||
              c.landUse==="industrial"||c.landUse==="service"||(c.industry??0)>=.45)continue;
        } catch { continue; }
        potential=Math.max(potential,rollingFringe(p,inset,surface));
      }
      return potential;
    },
    wetDistance(p){return base(p)?.wetDistance(p)??0;},
  });
  const coarse=new Map<string,boolean>();
  return {
    ...field,
    apronDetail(p:XZ,signal?:AbortSignal){
      const id=p.x+":"+p.z;
      const have=coarse.get(id);
      if(have!==undefined)return have;
      if(!active(expand(point(p),64)).length)return false;
      let needed=false;
      // Both cells sharing this coarse station use one immutable metric.
      // Looking one coarse cell around it guarantees that a genuinely
      // raised inner 16 m sample gets a finer neighbouring edge. Do not
      // turn author boxes or empty census masks into extra tessellation.
      for(let dz=-64;dz<=64&&!needed;dz+=16)
        for(let dx=-64;dx<=64;dx+=16){
          signal?.throwIfAborted();
          if(field.knot(p.x+dx,p.z+dz,signal)>.125){needed=true;break;}
        }
      coarse.set(id,needed);
      if(coarse.size>256){
        const oldest=coarse.keys().next().value;
        if(oldest!==undefined)coarse.delete(oldest);
      }
      return needed;
    },
  };
}
