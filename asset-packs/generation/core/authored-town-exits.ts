import type { Area, Bounds, Feature, Line, VectorMap, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "./geometry";
import { compareId, expand, featureBounds, spatialIndex, touches } from "./spatial";
import { fitRuralCorridor, ruralCorridorsOverlap, townRoadContact } from "./road-continuation";

type Survey = (bounds: Bounds) => readonly Feature[];
type Contact = (road: Line, end: XZ, envelope: readonly Line[], town: Area) => boolean;
type Port = Readonly<{at:XZ; approaches:readonly XZ[]}>;
type NativePorts = (town: Area,facing?: XZ)=>readonly Port[];

const reach = 1660;
const envelope = reach + 175;
const view = 384;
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
/** At most one optional centred public outlet for a roadless authored town.
 * Keep source polygons, drawn roads and the completed seeded network as
 * prior claims. Nothing runs from one observer to a guessed horizon point. */
export function authoredTownExits(
  map: VectorMap, authority: Survey, seeded: Survey,
  established: (bounds: Bounds) => readonly Line[], native: Contact, nativePorts: NativePorts,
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
        const fitted = fitRuralCorridor(map, start, end, id, known, source);
        if (fitted && ruralSpace(fitted.points,source,target) && native(fitted,start,inherited,source) && native(fitted,end,inherited,target))
          return { source, road: fitted };
      }
    }
    return null;
  }
  return (bounds: Bounds) => {
    const demand = expand(bounds,view);
    const out: Line[] = [];
    for (const source of byArea(expand(demand,envelope)).sort(compareId)) {
      const candidate = plan(source);
      if (!candidate || !touches(demand,featureBounds(candidate.road))) continue;
      // Overlapping optional approaches yield to a deterministic neighbour.
      // Compare independent proposals, not the set this viewer happened to load.
      const conflicts = byArea(expand(featureBounds(candidate.road),envelope))
        .filter(other=>compareId(other,source)<0)
        .some(other=>{
          const earlier = plan(other);
          return !!earlier && ruralCorridorsOverlap(candidate.road, earlier.road);
        });
      if (!conflicts) out.push(candidate.road);
    }
    return out.sort(compareId);
  };
}
