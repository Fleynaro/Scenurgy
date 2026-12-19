import type { Area, Bounds, Feature, Page, PageInput, Reservation, XZ } from "../contracts";
import { publicWay } from "../urban/sidewalk";
import { streets } from "../urban/network";
import { frontages } from "../urban/frontage";
import { sharedEstatePlans } from "../urban/infill";
import { offset } from "../urban/metric";
import { streetJunctionFootprint } from "../urban/projection";
import type { SurveyInput } from "../urban/district";
import { type surfaceFor } from "../terrain";
import { distance, fade, noise, PITCH } from "../terrain/fields";
import { inlandShoulders } from "../terrain/inland-shoulder";
import { boundsOf, LIMITS, owner, PAGE_SIZE, pageBounds } from "./geometry";
import { encloses, type Prepared } from "./prepare";
import type { RequiredPlan } from "./placements";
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
type GreenEdge = Readonly<{ district:Area; parks:readonly Area[]; fields:(window:Bounds)=>Area[] }>;
type Site = Readonly<{city: Area; mountain?: Area; greenEdge?:GreenEdge; bounds: Bounds}>;
/** @returns The diagonal reach of a native triangle in metres. Resolve after
 * terrain modules initialize rather than reading a cyclic import at startup. */
const nativeTriangleReach = () => Math.SQRT2 * PITCH;
const parkReach=76;
const unbuiltGreen=(a:Area)=>(a.context?.cultivation??0)<.16&&
  (a.context?.parkPaths??0)>0 && (a.context?.urbanDetail??1)>0 &&
  (a.context?.era??"modern")==="modern"&&(a.context?.region??"russia")==="russia"&&
  (a.context?.industry??0)<.45&&(a.floor??0)===0&&!a.id.startsWith("~auto:");
const meadow=(a:Area)=>a.context?.density===0&&(a.context.plantCover??0)>0&&
  a.context.cultivation===0&&!(a.context.parkPaths??0)&&!a.id.startsWith("~auto:");

/** A logical contact between a signed low-rise district and a real park.
 * The inset is inside the district, not a slope under the park pavement.
 * A nearest-park rectangle only starts a query; the sampled distance is
 * to the actual authored ring, including angled or concave boundaries. */
function parkEdges(areas:readonly Area[],cities:readonly Area[]) {
  const fields=spatialIndex(areas.filter(a=>a.role==="field")
    .map(value=>({bounds:boundsOf(value.points),value})));
  const parks=(b:Bounds)=>fields(b).filter(unbuiltGreen);
  return areas.flatMap(district=>{
    if(district.role!=="district"||district.id.startsWith("~auto:")||(district.floor??0)!==0||
        (district.context?.urbanRelief??0)<=0||district.context?.landUse==="industrial"||
        district.context?.landUse==="service"||(district.context?.era??"modern")!=="modern")return [];
    const bounds=boundsOf(district.points);
    if(Math.min(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)<40)return [];
    const adjacent=parks(expand(bounds,parkReach));
    if(!adjacent.length||adjacent.length>12)return [];
    // A detached contour must not start work in the undisputed countryside.
    const city=cities.find(host=>encloses(district,host));
    if(!city)return [];
    // A large district does not make us survey its remote streets.
    // Each park guards the nearby slice; the exact ring is tested later.
    return adjacent.flatMap(park=>{
      const reach=clip(bounds,expand(boundsOf(park.points),parkReach));
      return reach?[{city,bounds:reach,greenEdge:{district,parks:adjacent,fields}}]:[];
    });
  });
}

function openGreenRoll(p:XZ,edge:GreenEdge,surface:ReturnType<typeof surfaceFor>) {
  const triangleReach = nativeTriangleReach();
  const inwards=-distance(p,edge.district);
  if(inwards<=triangleReach)return 0;
  const bank=Math.min(...edge.parks.map(park=>distance(p,park)));
  if(bank<=triangleReach+6||bank>=parkReach)return 0;
  const land=surface.landscape,s=land.survey(p);
  if(s.road<=11||s.wet<=56||s.sea<=68)return 0;
  if(s.field<=triangleReach+4){
    // Ordinary fields retain their grade, even before a literal crop is
    // resolved. A deliberately planted, building-free meadow is the sole
    // field exception; no affected triangle can cross into a second field.
    const near=edge.fields(expand(point(p),triangleReach+4))
      .map(a=>({a,d:distance(p,a)})).filter(q=>q.d<=triangleReach+4);
    if(!near.length||near.some(q=>!meadow(q.a)||q.d>=-triangleReach))return 0;
  }
  const natural=land.elevation(p,{...s,city:Infinity,road:Infinity,relief:0});
  const graded=land.elevation(p,s);
  // Do not invent a second hill over a naturally low point. The oblique
  // coarse grain blends a grassy crest into thinner patches of shoulders;
  // it is world-addressed and independent of block/road/owner orientation.
  const grain=.70+.24*noise(land.seed^0x2d74b,p.x+.27*p.z,p.z,55);
  const mask=(1-fade(inwards-triangleReach,22)) *
    (1-fade(bank-triangleReach-6,14))*fade(bank-38,parkReach-38);
  return Math.max(0,natural-graded)*grain*mask;
}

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

/**
 * Geometry-only broad phase. We do not resolve native objects to inspect
 * an empty apron. Keep the legacy massif/settlement path independent of
 * authored park work and don't broaden either one to historic or cut land.
 */
export function parkReliefScope(prepared:Prepared) {
  const {map}=prepared;
  if(map.mode!=="exterior"||prepared.protectedLand||(map.context?.era??"modern")!=="modern"||
      (map.context?.region!=="russia"&&!map.features.some(f=>f.context?.region==="russia"))||
      map.features.some(f=>f.kind==="area"&&(!!f.enclosure||
        f.role==="mountain"&&!f.id.startsWith("~auto:"))))return;
  const areas=map.features.filter((f):f is Area=>f.kind==="area");
  if(!areas.some(a=>a.role==="district"&&(a.context?.urbanRelief??0)>0)||
     !areas.some(a=>a.role==="field"&&unbuiltGreen(a)))return;
  const towns=areas.filter(a=>(a.role==="city"||a.role==="settlement")&&!a.id.startsWith("~auto:"));
  const sites=parkEdges(areas,towns);
  if(!sites.length)return;
  const nearby=spatialIndex(sites.map(value=>({bounds:value.bounds,value})));
  return {
    sites,
    reachesApron(bounds:Bounds,hole:Bounds){
      // A coarse 64 m apron station refines its neighbour when a true
      // interior rise approaches the shared boundary. Include this reach
      // before deciding whether the one-time placement plan is needed.
      const near=expand(bounds,64);
      return nearby(near).some(site=>{
        const b=clip(site.bounds,near);
        return b&&(b.min.x<hole.min.x+64||b.min.z<hole.min.z+64||
          b.max.x>hole.max.x-64||b.max.z>hole.max.z-64);
      });
    },
  };
}

type FirmGround=Readonly<{
  placed:readonly Reservation[];
  unknown:readonly Bounds[];
}>;

/** Keep the erected footprint and the separate fitted approach on their
 * original grade. These are immutable, rotated native envelopes measured
 * for the complete stock, not a radius guessed from an editor marker. */
export function requiredGround(plan:RequiredPlan):FirmGround|undefined {
  const unknown:Bounds[]=[];
  for(const {obligation,issue} of plan.failures){
    if(issue.code==="cancelled")return;
    if(obligation.area){
      // An unresolved quota can't give permission to raise the unproven
      // plot or the immediate owner-scale support around its entrances.
      unknown.push(expand(boundsOf(obligation.area.points),PAGE_SIZE));
    }else {
      if(!obligation.points.length)return;
      // A failed point provides no measured envelope. Exclude its
      // complete owner plus its neighbours, not the rest of the drawing.
      for(const p of obligation.points)unknown.push(expand(pageBounds(owner(p)),PAGE_SIZE));
    }
    if(issue.bounds)unknown.push(expand(issue.bounds,PAGE_SIZE));
  }
  const placed=plan.placements.flatMap(p=>p.service?[p.reservation,p.service.reserve]:[p.reservation]);
  return {placed,unknown};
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
export function inlandGround(prepared: Prepared, read: (page: Page) => OwnerInput,
  park?: Readonly<{scope: NonNullable<ReturnType<typeof parkReliefScope>>; firm:FirmGround}>,
) {
  const {map}=prepared;
  if (map.mode!=="exterior" || (prepared.obligations.length&&!park) || prepared.protectedLand ||
      ((map.context?.urbanRelief??0)<=0 &&
        !map.features.some(f=>(f.context?.urbanRelief??0)>0))) return;
  if ((map.context?.era??"modern")!=="modern")return;
  const legacy=!prepared.obligations.length&&!map.features.some(f=>(f.context?.era??"modern")!=="modern" ||
    (f.context?.cultivation??0)>0 || (f.context?.parkPaths??0)>0 ||
    (f.kind==="area" ? !!f.enclosure || (!freshWater(f) && !allowedAreas.has(f.role)) :
      !freshWater(f) && (f.kind!=="line" || f.role!=="road" || featureWidth(f)>=17)));
  const areas=map.features.filter((f):f is Area=>f.kind==="area");
  const regional=map.context?.region==="russia"||map.features.some(f=>f.context?.region==="russia");
  const mountains=map.features.filter((f):f is Area=>f.kind==="area"&&f.role==="mountain"&&!f.id.startsWith("~auto:"));
  const cities=map.features.filter((f):f is Area=>f.kind==="area"&&
    (f.role==="city"||f.role==="settlement")&&!f.id.startsWith("~auto:"));
  if (!cities.length) return;
  // Old mountain and settlement fringe eligibility is unchanged. Only a
  // literal local district plus a genuinely signed park can start a new
  // inland census when the old path correctly excludes complex settings.
  const lowland=legacy&&mountains.length===0&&regional;
  const green=park?.scope.sites??[];
  if(!green.length&&(!legacy||(!mountains.length&&!lowland)))return;
  if(legacy&&mountains.length*cities.length>pairBudget)return;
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
    if(patches.length>=pairBudget)return false;
    const extra=new Set<string>();
    // Reject giant spreads in O(budget), not kilometres of raster land.
    for(const p of owners(expand(site.bounds,occupancyReach))){
      if(Math.abs(p.x)>LIMITS.pageIndex||Math.abs(p.z)>LIMITS.pageIndex)return false;
      const id=key(p);
      if(!budget.has(id))extra.add(id);
      if(extra.size+budget.size>ownerBudget)return false;
    }
    for(const id of extra)budget.add(id);
    patches.push(site);
    return true;
  }
  // One inadmissibly large optional park must not silence a smaller
  // neighbourhood on a separate owner. Leave the legacy all-or-nothing
  // budget below unchanged.
  for(const site of green)add(site);
  if(legacy)for(const city of cities) {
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
  // Preserve thin negative editor strokes at triangle scale, not just
  // those containing a sampled knot. A conflicting positive request
  // cannot push soil onto an explicitly rejected or working footprint.
  const veto=green.length?spatialIndex(areas.filter(a=>a.role==="context"||a.role==="district")
    .filter(a=>a.context?.urbanRelief===0 ||
      a.context?.landUse==="industrial"||a.context?.landUse==="service"||
      (a.context?.region!==undefined&&a.context.region!=="russia") ||
      (a.context?.era!==undefined&&a.context.era!=="modern"))
    .map(value=>({bounds:boundsOf(value.points),value}))):undefined;
  const occupied=park&&spatialIndex(park.firm.placed.map(value=>({bounds:value.bounds,value})));
  const disputed=park&&spatialIndex(park.firm.unknown.map(bounds=>({bounds,value:bounds})));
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
      const lots=frontages(plan,way.layout,surface,green.length>0);
      const junctions:Reservation[]=[];
      for(const piece of plan.pieces){
        if(piece.classId!=="junction")continue;
        const context=(layout.streetContextAt??layout.contextAt)(piece.at);
        for(const [i,sector] of streetJunctionFootprint(piece.route,context).entries()){
          const bounds=boundsOf(sector.map(([x,,z])=>offset(piece.at,piece.yaw,x,z)));
          junctions.push({id:piece.id+":soil-junction:"+i,bounds});
        }
      }
      // Reserve even the unbuilt offers a later verified estate may use.
      // There is no model resolve, and an uncertain local owner fails closed.
      const estates=green.length?sharedEstatePlans(lots,way.layout,
        {plan,surface,lots:lots.filter(lot=>!lot.fitness)}):[];
      owned=[
        ...way.layout.reservations,...way.pavement,...junctions,
        ...estates.map(({plot:{lot}})=>({id:lot.id,bounds:lot.bounds})),
        ...lots.flatMap(lot=>lot.parkWalk
          ? [...lot.parkWalk.footprint,...(green.length?lot.parkWalk.room?.footprint??[]:[])]
            .map((bounds,i)=>({id:lot.id+":"+i,bounds}))
          : [{id:lot.id,bounds:lot.bounds},...(green.length&&lot.spaciousEstate?
            [{id:lot.id+":expanded",bounds:lot.spaciousEstate.bounds}]:[])]),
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
      const unsafe=[...(disputed?.(window)??[])];
      const reserved=[...(occupied?.(window)??[])];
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
      if(candidates.some(a=>a.mountain&&distance(p,a.city)<-12&&distance(p,a.mountain)<-12))
        return surface.landscape.inlandHint(p);
      const triangleReach = nativeTriangleReach();
      let potential=0;
      for(const {city,greenEdge} of candidates) {
        if(greenEdge){
          const open=openGreenRoll(p,greenEdge,surface);
          if(!open || veto?.(expand(point(p),triangleReach)).some(a=>distance(p,a)<=triangleReach))continue;
          try {
            const c=prepared.contextAt(p);
            const strength=Math.min(c.urbanRelief??0,greenEdge.district.context?.urbanRelief??0);
            if(c.region==="russia"&&(c.era??"modern")==="modern"&&strength>0&&
                (c.density??.5)<=.49&&c.landUse!=="industrial"&&c.landUse!=="service"&&
                (c.industry??0)<.45&&(c.cultivation??0)<.16)
              potential=Math.max(potential,open*strength);
          } catch { /* A disputed editor contour does not grant landscape. */ }
          continue;
        }
        if(!lowland)continue;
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
