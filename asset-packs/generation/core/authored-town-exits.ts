import type { Area, Bounds, Feature, Line, VectorMap, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "./geometry";
import { compareId, expand, featureBounds, featureWidth, spatialIndex, touches } from "./spatial";
import { within } from "../urban/metric";
import { fitRuralCorridor, fitRuralFeederCorridor, fitRuralRiverCorridor, ruralCorridorsOverlap, townRoadContact } from "./road-continuation";
import type { RuralRiverSpan } from "./rural-river";

type Survey = (bounds: Bounds) => readonly Feature[];
type Contact = (road: Line, end: XZ, envelope: readonly Line[], town: Area,
  arms?: readonly XZ[], collector?: string) => boolean;
type Bridge = (road: Line, span: RuralRiverSpan, envelope: readonly Line[]) => boolean;
type FeederTee = (road: Line, at: XZ, envelope: readonly Line[],
  parent: Line, arms: readonly [XZ, XZ]) => boolean;
type Port = Readonly<{at:XZ; approaches:readonly XZ[]}>;
type NativePorts = (town: Area, facing?: XZ, exact?: true) => readonly Port[];

const reach = 1660;
const envelope = reach + 175;
const view = 384;
// These distances bound local countryside work; they are not a world
// graph, a placement grid or promises to extend arbitrary missing routes.
const feederReach = 820, maxParent = 1060;
const feederWindow = feederReach + maxParent + 250;
const dist = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
const middle = (b: Bounds): XZ => ({
  x: (b.min.x + b.max.x) * .5, z: (b.min.z + b.max.z) * .5,
});
function urban(f: Feature): f is Area {
  return f.kind === "area" && (f.role === "settlement" || f.role === "city");
}
function road(f: Feature): f is Line {
  return f.kind === "line" && f.role === "road";
}
/** A centre of the bounding rectangle is only a proposal, never a signed port. */
function depth(p: XZ, zone: Area) {
  if (!pointInPolygon(p, zone.points)) return -1;
  return Math.min(...zone.points.map((a, i) => segmentDistance(p, a, zone.points[(i+1) % zone.points.length]!)));
}
function compatible(ports: readonly Port[], zone:Area, facing:XZ) {
  return ports.filter(({at,approaches})=> depth(at,zone)>=9 &&
    approaches.every(p=>{
      const dx=p.x-at.x,dz=p.z-at.z;
      return (dx*(facing.x-at.x)+dz*(facing.z-at.z))/Math.max(1,dist(p,at)*dist(facing,at)) < .57;
    })).map(p=>p.at).sort((p,q)=>dist(p,facing)-dist(q,facing)||p.x-q.x||p.z-q.z);
}
function ruralSpace(points: readonly XZ[], a:Area,b:Area) {
  let clear=0;
  for(const [i,left] of points.entries()){
    const right=points[i+1];if(!right)continue;
    const m={x:(left.x+right.x)*.5,z:(left.z+right.z)*.5};
    if(!pointInPolygon(m,a.points)&&!pointInPolygon(m,b.points))clear+=dist(left,right);
  }
  return clear>=62;
}

interface Proposal { readonly source: Area; readonly road: Line; }
/** @param read - Pure lookup for a stable, uniquely named settlement in this map revision.
 * @returns A bounded cache shared by all visible owners. Empty results are also
 * stable, so a distant rejected crossing is not surveyed again by every page. */
function remember<T>(read: (source: Area) => T) {
  const entries = new Map<string, { result: T }>();
  return (source: Area): T => {
    const old = entries.get(source.id);
    if (old) return old.result;
    const result = read(source);
    if (entries.size >= 72) {
      const oldest = entries.keys().next();
      if (!oldest.done) entries.delete(oldest.value);
    }
    entries.set(source.id, { result });
    return result;
  };
}

/** @param area - An admitted town; its immutable polygon is never replaced.
 * @returns Whether the whole local port survey fits the compact-town budget. */
function compact(area: Area) {
  const { min, max } = featureBounds(area);
  return Math.max(max.x - min.x, max.z - min.z) <= 680;
}

/** @param town - Original approved land area. @param line - Only the
 * signed street which already serves it. @returns Its identity if the
 * whole collector, including its public shoulders, stays inside town.
 * An exit, auto road, explicit continuation or a short/narrow local lane
 * may express a different intent; do not infer a new intercity pair. */
function enclosedCollector(town: Area, line: Line) {
  const width = featureWidth(line);
  if (line.id.startsWith("~auto:") || line.continuation || width < 9.6) return;
  let length = 0;
  for (const [i, a] of line.points.entries()) {
    const b = line.points[i + 1];
    if (!b) continue;
    if (!within(town.points, a, b, width / 2 + 2)) return;
    length += dist(a, b);
  }
  if (length >= 72) return line.id;
  return;
}

/** At most one optional centred public outlet for a roadless authored town.
 * Keep source polygons, drawn roads and the completed seeded network as
 * prior claims. A compact pair helps only when neither already has an
 * outlet. Nothing runs from one observer to a guessed horizon point. */
export function authoredTownExits(
  map: VectorMap, authority: Survey, seeded: Survey,
  established: (bounds: Bounds) => readonly Line[], native: Contact, nativePorts: NativePorts,
  bridge: Bridge, tee: FeederTee,
) {
  const possible = map.features.filter((f): f is Area => urban(f) &&
    !f.id.startsWith("~auto:") && !f.enclosure && !f.required?.length &&
    (f.context?.density ?? map.context?.density ?? 1) > 0 &&
    (f.context?.era ?? map.context?.era ?? "modern") === "modern" &&
    !["industrial","service","recreation"].includes(f.context?.landUse ?? ""));
  const byArea = spatialIndex(possible.map(value => ({value,bounds:featureBounds(value)})));
  const cache = new Map<string, Proposal | null>();
  const portCache = new Map<string, readonly Port[]>();
  const ports = (source:Area) => {
    let found=portCache.get(source.id);
    if (!found) {
      found=nativePorts(source);
      portCache.set(source.id,found);
      if(portCache.size>72)portCache.delete(portCache.keys().next().value!);
    }
    return found;
  };
  const plan = (source: Area): Proposal | null => {
    if (cache.has(source.id)) return cache.get(source.id)!;
    const route = find(source);
    cache.set(source.id, route);
    if (cache.size > 72) cache.delete(cache.keys().next().value!);
    return route;
  };
  function find(source: Area): Proposal | null {
    const box = featureBounds(source), a = middle(box), range = expand(box, reach + 300);
    const signed = authority(range), background = seeded(range);
    const servedBy = [...signed, ...background].filter(road);
    if (servedBy.some(r => townRoadContact(source, r))) return null;
    const streetPorts = ports(source);
    if (!streetPorts.length) return null;

    // Rank actual neighbouring seeded settlement areas. The usual macro
    // suppression already removed those owned by an authored plan.
    const destinations = background.filter((f): f is Area => urban(f) && f.id.startsWith("~auto:"))
      .map(target => ({ target, center: middle(featureBounds(target)) }))
      .filter(({center}) => dist(a,center)>380 && dist(a,center)<reach)
      .sort((p,q)=>dist(p.center,a)-dist(q.center,a)||compareId(p.target,q.target)).slice(0,4);
    for (const {target,center:b} of destinations) {
      const endpoints = servedBy.flatMap(r => [r.points[0]!,r.points.at(-1)!])
        .filter(p=>depth(p,target)>=25).sort((p,q)=>dist(p,a)-dist(q,a)||p.x-q.x||p.z-q.z)
        .slice(0,2);
      // Existing street legs must leave a sector wider than the native
      // junction reserve. The city centre is used for ranking only.
      const origins = compatible(streetPorts,source,b).slice(0,3);
      const nearTarget = compatible(nativePorts(target,a),target,a);
      const receivers = [...new Map([...nearTarget.slice(0,3),...endpoints]
        .map(p=>[p.x+":"+p.z,p])).values()].slice(0,4);
      if (!origins.length || !receivers.length) continue;
      const search = expand(boundsOf([a,b]), 320);
      const inherited = established(search);
      if (inherited.some(r=>townRoadContact(source,r))) return null;
      const known = [...new Map([...signed,...background,...inherited].map(f=>[f.id,f])).values()].sort(compareId);
      const id = "~auto:rural-road:editor:" + source.id + ":" + target.id;
      // For this small signed insertion, prefer the two real approach
      // axes and short in-town adjustments over a combinatorial search.
      for (const [u,v] of [[0,0],[1,0],[0,1],[2,0],[1,1],[0,2],[0,3]] as const) {
        const start = origins[u], end = receivers[v];
        if (!start || !end) continue;
        const fitted = fitRuralCorridor(map, start, end, id, known, [source]);
        if (fitted && ruralSpace(fitted.points,source,target) && native(fitted,start,inherited,source) && native(fitted,end,inherited,target))
          return { source, road: fitted };
      }
    }
    return null;
  }

  /** @param source - A compact signed town.
   * @returns A roadless town, or precisely one enclosed public collector;
   * any external approach or ambiguous case is already served. A collector
   * pair is separate, not a retroactive change to the original priority. */
  const pairContext = remember((source): { collector?: string } | undefined => {
    if (plan(source)) return;
    const area = expand(featureBounds(source), view);
    const contacts = new Map(
      [...authority(area), ...seeded(area), ...established(area)]
        .filter((f): f is Line => road(f) && townRoadContact(source, f))
        .map(f => [f.id, f]),
    );
    if (!contacts.size) return {};
    if (contacts.size !== 1) return;
    const line = contacts.values().next().value;
    const collector = line && enclosedCollector(source, line);
    if (collector) return { collector };
    return;
  });
  const neighbours = remember((source) => {
    if (!compact(source)) return [];
    const bounds = featureBounds(source),
      center = middle(bounds);
    return byArea(expand(bounds, reach))
      .filter((target) => target !== source && compact(target) &&
        !touches(expand(bounds, 24), featureBounds(target)))
      .map((target) => ({ target, distance: dist(center, middle(featureBounds(target))) }))
      .filter(({ distance }) => distance > 380 && distance < reach)
      .sort((a, b) => a.distance - b.distance || compareId(a.target, b.target))
      .slice(0, 4);
  });
  const nearest = remember((source): Area | undefined => {
    const nearby = neighbours(source);
    // Keep the original roadless pairing precedence. A town with an
    // enclosed collector competes only with another of the same kind.
    const kind = nearby.length ? pairContext(source) : undefined;
    return kind ? nearby.find(({ target }) => {
      const context = pairContext(target);
      return context && !!context.collector === !!kind.collector;
    })?.target : undefined;
  });

  const exactPorts = remember((source) => nativePorts(source, undefined, true));

  /** A mutual pick spends at most one public approach from either
   * neighbourhood. Identity and geometry are identical from both ends. */
  const pair = remember((source): Line | undefined => {
    const target = nearest(source);
    if (!target || compareId(source, target) >= 0 || nearest(target) !== source) return;
    return connectPair(source, target, true);
  });

  /** The final, dry-only pass cannot spend a town already allocated by an
   * older same-kind pair. Test the old projection at its canonical address,
   * irrespective of the viewer or which partner found the other first. */
  function hasOlderPair(source: Area) {
    const target = nearest(source);
    return !!target && nearest(target) === source &&
      !!pair(compareId(source, target) < 0 ? source : target);
  }

  const mixedNeighbour = remember((source): Area | undefined => {
    const nearby = neighbours(source), local = nearby.length ? pairContext(source) : undefined;
    if (!local) return;
    const opposite = nearby.filter(({ target }) => {
      const peer = pairContext(target);
      return peer && !!peer.collector !== !!local.collector;
    });
    // Ordinary same-kind regions never need a second native fit here.
    if (!opposite.length || hasOlderPair(source)) return;
    return opposite.find(({ target }) => !hasOlderPair(target))?.target;
  });
  const mixedPair = remember((source): Line | undefined => {
    const target = mixedNeighbour(source);
    if (!target || compareId(source, target) >= 0 || mixedNeighbour(target) !== source) return;
    return connectPair(source, target, false);
  });

  function connectPair(source: Area, target: Area, canBridge: boolean): Line | undefined {
    const a = middle(featureBounds(source)), b = middle(featureBounds(target));
    const starts = compatible(exactPorts(source), source, b).slice(0, 3),
      ends = compatible(exactPorts(target), target, a).slice(0, 3);
    if (!starts.length || !ends.length) return;
    const search = expand(boundsOf([...source.points, ...target.points]), 260);
    const inherited = established(search);
    const known = [...new Map([...authority(search), ...seeded(search), ...inherited]
      .map((f) => [f.id, f])).values()].sort(compareId);
    // Recheck with the whole corridor in view. Any enclosed signed
    // collector remains protected in the fitter, never an endpoint
    // which an automatic process is allowed to extend or reposition.
    const left = pairContext(source)?.collector, right = pairContext(target)?.collector;
    if (known.some(f => road(f) &&
      ((f.id !== left && townRoadContact(source, f)) ||
        (f.id !== right && townRoadContact(target, f))))) return;
    const id = "~auto:rural-road:town-pair:" + JSON.stringify([source.id, target.id]);
    const candidates = ([[0, 0], [1, 0], [0, 1], [2, 0], [1, 1], [0, 2], [1, 2], [2, 1], [2, 2]] as const)
      .flatMap(([u, v]) => {
        const start = starts[u], end = ends[v];
        const outgoing = exactPorts(source).find(({ at }) => at === start)?.approaches,
          receiving = exactPorts(target).find(({ at }) => at === end)?.approaches;
        if (!start || !end || !outgoing?.length || !receiving?.length) return [];
        const joins = (fitted: Line) => ruralSpace(fitted.points, source, target) &&
          native(fitted, start, inherited, source, outgoing, left) &&
          native(fitted, end, inherited, target, receiving, right);
        return [{start, end, joins}];
      });
    // Exhaust the old dry alternatives before considering any bridge, not
    // merely the first proposed pair of streets. The same original two
    // sockets still have to survive on the final connected native layout.
    let dryOpportunity = false;
    for (const {start, end, joins} of candidates) {
      const fitted = fitRuralCorridor(map, start, end, id, known, [source, target]);
      if (fitted) {
        dryOpportunity = true;
        if (joins(fitted)) return fitted;
      }
    }
    if (!canBridge || dryOpportunity || !known.some(f => f.role === "river" && !f.id.startsWith("~auto:"))) return;
    let audits = 0;
    for (const {start, end, joins} of candidates) {
      const fitted = fitRuralRiverCorridor(map, start, end, id, known, [source, target],
        (road, span) => ++audits <= 8 && bridge(road, span, inherited) && joins(road));
      if (fitted) return fitted;
      if (audits >= 8) return;
    }
    return undefined;
  }

  interface Corridor { road: Line; ends: readonly [Area, Area]; }
  const accepted = remember((source): Corridor | undefined => {
    const historic = pair(source), mixed = historic ? undefined : mixedPair(source);
    const road = historic ?? mixed;
    if (!road) return;
    const target = historic ? nearest(source) : mixedNeighbour(source);
    if (!target) return;
    const local = byArea(expand(featureBounds(road), envelope));
    // Same elections as before: all primary lanes win; a same-kind pair
    // beats mixed work independent of its ID or which page published it.
    if (local.some(other => {
      const primary = plan(other)?.road;
      if (primary && ruralCorridorsOverlap(road, primary)) return true;
      const previous = (!historic || compareId(other, source) < 0) && pair(other);
      if (previous && ruralCorridorsOverlap(road, previous)) return true;
      const next = mixed && compareId(other, source) < 0 && mixedPair(other);
      return !!next && ruralCorridorsOverlap(road, next);
    })) return;
    return { road, ends: [source,target] };
  });
  const acceptedPrimary = remember((source): Line | undefined => {
    const road = plan(source)?.road;
    if (!road) return;
    const contenders = byArea(expand(featureBounds(road),envelope));
    if (!contenders.some(other => {
      const earlier = compareId(other,source)<0 && plan(other)?.road;
      return !!earlier && ruralCorridorsOverlap(road,earlier);
    })) return road;
    return;
  });
  function allocated(source: Area) {
    if (accepted(source)) return true;
    const historical = nearest(source);
    if (historical && accepted(historical)?.ends.includes(source)) return true;
    const peer = mixedNeighbour(source);
    return !!peer && !!accepted(peer)?.ends.includes(source);
  }
  interface Feeder { road: Line; spine: string; metres: number; }
  const proposedFeeder = remember((source): Feeder | undefined => {
    if (possible.length < 3 || !compact(source) || !pairContext(source) || allocated(source)) return;
    const center = middle(featureBounds(source));
    const ports = exactPorts(source);
    if (!ports.length) return;
    const around = byArea(expand(featureBounds(source), feederWindow));
    const installedPairs = around.flatMap(other => {
      const old = accepted(other);
      return old ? [old] : [];
    });
    const corridors = installedPairs.filter(old =>
      !old.ends.includes(source) &&
      old.road.points.slice(1).reduce((length,b,i)=>length+dist(b,old.road.points[i]!),0) <= maxParent);
    const primaryRoads = around.flatMap(other => {
      const kept = acceptedPrimary(other);
      return kept ? [kept] : [];
    });
    // Pick existing straight, interior stations. A synthetic cut through
    // the parent's authored centreline would change its phase and identity.
    const choices = corridors.flatMap(({road,ends}) => road.points.flatMap((at,i) => {
      const l = road.points[i-1], r = road.points[i+1], to = dist(center,at);
      if (!l || !r || to > feederReach || to < 310 || ends.some(city => {
        const box=featureBounds(city);
        return touches(box,expand(boundsOf([at]),40));
      })) return [];
      if (Math.min(dist(l,at),dist(r,at)) < 28) return [];
      const cosine=((l.x-at.x)*(r.x-at.x)+(l.z-at.z)*(r.z-at.z))/(dist(l,at)*dist(r,at));
      if (cosine>-.96) return [];
      return [{road,at,arms:[l,r] as const,to}];
    })).sort((a,b)=>a.to-b.to || compareId(a.road,b.road) || a.at.x-b.at.x || a.at.z-b.at.z).slice(0,6);
    const collector=pairContext(source)?.collector;
    let audits = 0;
    for (const into of choices) {
      const starts = compatible(ports,source,into.at).slice(0,3);
      if (!starts.length) continue;
      const search=expand(boundsOf([...source.points,into.at]),260);
      const inherited=established(search);
      const installed=[
        ...new Map([...inherited,
          ...installedPairs.map(o=>o.road),...primaryRoads]
          .filter(o=>touches(expand(search,384),featureBounds(o)))
          .map(o=>[o.id,o])).values(),
      ];
      const known=[...new Map([...authority(search),...seeded(search),...installed]
        .map(f=>[f.id,f])).values()].sort(compareId);
      if (known.some(f=>road(f)&&f.id!==collector&&townRoadContact(source,f))) return;
      const id="~auto:rural-road:town-feeder:"+JSON.stringify([source.id,into.road.id]);
      for(const start of starts) {
        const exit=ports.find(p=>p.at===start);
        if (!exit?.approaches.length) continue;
        const fitted=fitRuralFeederCorridor(map,start,into.at,id,known,source,into.road);
        if(!fitted)continue;
        if(++audits>7) return;
        if(!tee(fitted,into.at,installed,into.road,into.arms)||
           !native(fitted,start,installed,source,exit.approaches,collector)) continue;
        return {road:fitted,spine:into.road.id,metres:fitted.points.slice(1)
          .reduce((length,b,i)=>length+dist(b,fitted.points[i]!),0)};
      }
    }
    return;
  });

  return (bounds: Bounds) => {
    const demand = expand(bounds,view);
    const out: Line[] = [];
    const local = byArea(expand(demand, envelope)).sort(compareId);
    for(const source of local){
      const placed = acceptedPrimary(source);
      if(placed && touches(demand,featureBounds(placed))) out.push(placed);
    }
    for (const source of local) {
      const placed = accepted(source)?.road;
      if (placed && touches(demand,featureBounds(placed))) out.push(placed);
    }
    for (const source of local) {
      const candidate = proposedFeeder(source);
      if (!candidate || !touches(demand,featureBounds(candidate.road))) continue;
      // The shortest independently supported spur wins a given older
      // corridor. A second camera must see the same election, even if the
      // other town itself is outside its loaded navigation tiles.
      const rivals = byArea(expand(featureBounds(candidate.road),feederWindow));
      if (rivals.some(other=>{
        if(other===source)return false;
        const earlier=proposedFeeder(other);
        return !!earlier &&
          (earlier.metres<candidate.metres ||
            (earlier.metres===candidate.metres&&compareId(other,source)<0)) &&
          (earlier.spine===candidate.spine||ruralCorridorsOverlap(candidate.road,earlier.road));
      })) continue;
      out.push(candidate.road);
    }
    return out.sort(compareId);
  };
}
