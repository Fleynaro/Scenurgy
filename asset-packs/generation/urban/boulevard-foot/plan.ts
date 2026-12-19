import type { Bounds, Context, PageInput, Surface, XZ } from "../../contracts";
import { boundsOf, pointInPolygon } from "../../core";
import { expand, spatialIndex, touches } from "../../core/spatial";
import { roadY } from "../district";
import type { Parcel } from "../frontage";
import { address, corners, distance, occupies, offset } from "../metric";
import type { streets } from "../network";
import type { Slot } from "../pockets";
import { allocate, projectStreet } from "../projection";
import { promenadePaving } from "../promenade-paving";
import { promenadeStock } from "../promenade-stock";
import { streetCourse } from "../street-finish";
import type { RoadPiece } from "../types";
import { boulevardFootParams, boulevardHalfWidth, footCourses, type FootCurve } from "./paving";
import { add, crossesSheet, delta, dot, overlap, right, unit, walkBoundary, walkFaces, walkLevel } from "./support";

type Plan = ReturnType<typeof streets>;
type Candidate = { lot: Parcel; loop: readonly XZ[]; length: number };
const bed = roadY - 0.08;
const maxReach = 20;
const levels = [-boulevardHalfWidth, -0.34, 0, 0.34, boulevardHalfWidth] as const;

/** @param c - Winning local policy, at a real position on the route.
 * @returns A surface street where neighbourhood walking demand is plausible;
 * a service yard or manually quiet land is not a hidden avenue entrance. */
function publicLocal(c: Context) {
  return c.region === "russia" && (c.era ?? "modern") === "modern" &&
    (c.urbanDetail ?? 1) >= 0.42 && c.parkPaths !== 0 &&
    (c.urbanRelief ?? 0) === 0 && (c.scifi ?? 0) <= .65 && (c.industry ?? 0) < .45 &&
    c.landUse !== "industrial" && c.landUse !== "service";
}

/** @param p - Existing lot, including access rights and planting, not just its house.
 * @returns Oriented legal occupation of ordinary frontages at ground level. */
function reserve(p: Parcel) {
  const apron = p.verge + p.kerbReach;
  return corners(offset(p.at,p.yaw,0,apron/2),p.yaw,Math.max(p.width,p.pavingWidth),p.depth+apron);
}

/** @param p - Proposed strip. @param b - Rectangular pre-existing claim.
 * @returns Whether it actually intersects the protected claim. */
function crossesBox(p: readonly XZ[], b: Bounds) {
  return overlap(p,[b.min,{x:b.max.x,z:b.min.z},b.max,{x:b.min.x,z:b.max.z}]);
}

/** @param p - Original occupied frontage set; dependencies include neighbour ghost lots.
 * @param plan - Native trimmed roads and the district programme.
 * @param input - Immutable owner context, occurrences extend through the ordinary halo.
 * @param surface - Same genuinely dry land as the earlier street allocation.
 * @returns Short pedestrian-only cuts between a local street's existing walk
 * and a busier planted boulevard. A neighbouring usable destination drives
 * the selection, not a procedural random walk over empty available ground. */
export function boulevardFootLinks(
  p: readonly Parcel[], plan: Plan, input: PageInput, surface: Surface,
): Parcel[] {
  if (!surface.bearing || !plan.towns.length) return [];
  const bearing = surface.bearing;
  const read = input.streetContextAt ?? input.contextAt;
  const roads = new Map(plan.pieces.map(r => [r.id,r]));
  const estate = spatialIndex(p.map(value => ({ value,bounds:value.bounds })));
  const avenue = spatialIndex(p.flatMap(value => {
    const r = roads.get(value.corridor), link = r?.route.links[0];
    if (!value.promenade || value.roadWidth <= 0 || !link || !r ||
        plan.heritage.has(r.id) || !publicLocal(value.context) ||
        !["arterial","collector"].includes(streetCourse(link,allocate(link,read(r.at))))) return [];
    return [{value,bounds:value.bounds}];
  }));
  const way = spatialIndex(plan.paved.map(value => ({value,bounds:value.run.bounds})));
  const excluded = spatialIndex(input.map.features.flatMap(f => {
    if (f.kind !== "area") return [];
    const hard = f.role === "forest" || f.role === "field" || f.role === "lake" ||
      (f.context?.parkPaths === 0 || f.context?.urbanDetail === 0 ||
      (f.context?.region !== undefined && f.context.region !== "russia"));
    return hard ? [{value:f.points,bounds:boundsOf(f.points)}] : [];
  }));
  const effect = expand(input.bounds, maxReach + 4);
  const publicLand = (pos: XZ) => publicLocal(input.contextAt(pos)) &&
    (surface.urbanReliefAt?.(pos) ?? 0) === 0 && surface.wetDistance(pos) > 6.5 &&
    (surface.seaDistance?.(pos) ?? Infinity) > 24;
  const staged = new Map<string, Candidate>();
  const projected = new Map<string, ReturnType<typeof projectStreet>>();
  const native = (r: RoadPiece) => {
    let mesh = projected.get(r.id);
    if (!mesh) {
      mesh = projectStreet(r.route,read(r.at),1,input.signal,{seed:input.map.seed});
      projected.set(r.id,mesh);
    }
    return mesh;
  };
  const footprints = new Map<string, ReturnType<typeof walkFaces>>();
  const hardRoad = (r: RoadPiece) => {
    let tris = footprints.get(r.id);
    if (!tris) {
      tris = walkFaces(native(r).meshes,r.at,r.yaw,["routes:road","routes:walk","routes:verge","routes:kerb"]);
      footprints.set(r.id,tris);
    }
    return tris;
  };
  const targets = new Map<string, ReturnType<typeof promenadeLanding>>();
  for (const r of plan.pieces) {
    const { at, route, yaw } = r, l = route.links[0], context = read(at);
    if (r.classId !== "road" || route.links.length !== 1 || !l || l.width > 11 ||
        l.use || l.bend || l.deck || l.crossing || l.transitOnly || route.tram?.length ||
        plan.heritage.has(r.id) || !publicLocal(context)) continue;
    const a=route.nodes[l.from], b=route.nodes[l.to], section=allocate(l,context);
    if (!a || !b || Math.abs(at.y + a.y - roadY) > 0.0001 || a.y !== b.y ||
        Math.max(section.walkLeft ?? 0,section.walkRight ?? 0) < 1.39 ||
        !["service","residential"].includes(streetCourse(l,section))) continue;
    const ends = [offset(at,yaw,a.x,a.z),offset(at,yaw,b.x,b.z)];
    if (!ends.some(q => touches(effect,boundsOf([q])) &&
        avenue(expand(boundsOf([q]),maxReach)).length > 0)) continue;
    const portStock = native(r).ports;
    const ledge = walkFaces(native(r).meshes,r.at,r.yaw,["routes:walk","routes:kerb"]);
    for (const port of portStock) {
      if (port.surface !== "walk" || port.width < 1.39) continue;
      const start=offset(at,yaw,port.center[0],port.center[2]), from=at.y+port.center[1];
      const outward=unit(offset({x:0,z:0},yaw,port.forward[0],port.forward[2]));
      if (!touches(effect,boundsOf([start])) || !publicLand(start) || Math.abs(from-(bed+.23)) > .004)
        continue;
      // A terminal is valuable only if it brings actual nearby housing to
      // the boulevard. The physically occupied verge remains subordinate.
      const occupied = estate(expand(boundsOf([start]),35));
      if (!occupied.some(x => !x.court && !x.green && !x.village && x.density >= .54 &&
          (x.context.landUse === undefined || x.context.landUse === "residential" ||
            x.context.landUse === "mixed") && distance(x.at,start) < 35)) continue;
      if (!levels.every(s => [0.03,.18,.43,.60].every(t => {
        const y = walkLevel(ledge,add(add(start,outward,-t),right(outward),s));
        return y !== undefined && Math.abs(y-from) < .004;
      }))) continue;

      const toward = avenue(expand(boundsOf([start]),maxReach))
        .sort((a,b) => distance(a.at,start)-distance(b.at,start) || (a.id < b.id ? -1:1)).slice(0,4);
      for (const h of toward) {
        if (h.corridor === r.id || !publicLand(h.at)) continue;
        let landing = targets.get(h.id);
        if (!landing) { landing = promenadeLanding(h,input); targets.set(h.id,landing); }
        if (!landing) continue;
        for (const [f,g] of walkBoundary(landing.hard)) {
          const edge=distance(f,g);
          if (edge < 2*boulevardHalfWidth+.06 || Math.abs(f.y-g.y)>.005) continue;
          const side = unit(delta(g,f));
          for (const atEdge of [0.5,0.35,0.65]) {
            if (Math.min(atEdge,1-atEdge)*edge < boulevardHalfWidth+.015) continue;
            const last=add(f,side,atEdge*edge), straight=distance(start,last);
            if (straight < 3.5 || straight > maxReach ||
                dot(outward,unit(delta(last,start))) < .22) continue;
            for (const sign of [-1,1]) {
              const inward=add({x:0,z:0},right(side),sign);
              if (dot(inward,unit(delta(last,start))) < .24 ||
                  !levels.every(s => [.03,.4,.8,1.2].every(t => {
                    const y=walkLevel(landing.hard,add(add(last,inward,t),side,s));
                    return y !== undefined && Math.abs(y-f.y)<.005;
                  }))) continue;
              const link = r.id + ":" + port.id.replace(/\.(left|right)$/, "");
              for (const ease of [.24,.34,.44]) {
                const curve: FootCurve=[start,add(start,outward,straight*ease),
                  add(last,inward,-straight*.28),last];
                const rows=footCourses(curve);
                if (!rows.length) continue;
                const loop=[...rows.map(s=>s.left),...rows.map(s=>s.right).reverse()];
                const bounds=boundsOf(loop);
                const length=rows.reduce((sum,q,i)=>sum+(i?distance(rows[i-1]?.at??q.at,q.at):0),0);
                const winner = staged.get(link);
                if (winner && winner.length <= length) continue;
                if (input.protectedLand?.(loop) || input.landUseOverlap?.(loop,["industrial","service"]) ||
                    input.reservations.some(q => touches(q.bounds,bounds)&&crossesBox(loop,q.bounds)) ||
                    excluded(bounds).some(q=>overlap(loop,q)) ||
                    crossesSheet(loop,bounds,landing.soil) || landing.fixtures.some(q => overlap(loop,q))) continue;
                if (estate(bounds).some(q => q.id !== h.id &&
                    (q.parkWalk ? q.parkWalk.footprint.some(box => crossesBox(loop, box)) : overlap(loop,reserve(q)))))
                  continue;
                const nearbyRoads = way(bounds).filter(q => q.id !== r.id && occupies(loop,q.run));
                // Broad quarter-parcel rectangles used to reject a paved gap
                // on diagonal streets. Read only the affected native tops.
                if (nearbyRoads.some(q => {
                  const host=roads.get(q.id);
                  return !host || host.classId === "bridge" || host.classId === "interchange" ||
                    crossesSheet(loop,bounds,hardRoad(host));
                })) continue;
                const footprint: Bounds[] = [];
                let clear=true;
                for (let i=1;i<rows.length;i++) {
                  const prev=rows[i-1],next=rows[i];
                  if (!prev || !next) {clear=false;break;}
                  const quad=[prev.left,prev.right,next.right,next.left], box=boundsOf(quad);
                  const g=bearing(quad);
                  const y=from+(f.y-from)*next.fraction;
                  if (!g || g.min < y-.29 || g.max > y-.048 ||
                      quad.some(v=>!publicLand(v))) { clear=false;break; }
                  footprint.push(box);
                }
                if (!clear) continue;
                const pivot={x:(bounds.min.x+bounds.max.x)/2,z:(bounds.min.z+bounds.max.z)/2};
                const c=input.contextAt(pivot);
                if (!publicLocal(c)) continue;
                const id=address(r.source,"boulevard-foot-link",r.id,port.id,h.id);
                const width=bounds.max.x-bounds.min.x+.002,depth=bounds.max.z-bounds.min.z+.002;
                const slot: Slot={id,at:pivot,y:bed,width,depth,options:[{
                  classId:"public-paving",params:boulevardFootParams(pivot,curve,from-bed,f.y-bed)}]};
                staged.set(link,{length,loop,lot:{
                  id, at:pivot, bounds, yaw:0, width,depth,source:r.source,context:c, verge:0,kerbReach:0,
                  pavingWidth:width,roadWidth:0,returns:[],parkWalk:{slots:[slot],footprint},
                  station:0,count:1,block:0,corridor:r.id,centerScore:0,density:c.density??h.density,
                  urbanity:surface.urbanityAt?.(pivot)??1,court:true,village:false,exposed:false,
                }});
              }
            }
          }
        }
      }
    }
  }
  const candidates=[...staged.values()];
  const rivals=spatialIndex(candidates.map(value=>({value,bounds:value.lot.bounds})));
  return candidates.filter(a=>!rivals(a.lot.bounds).some(b=>
    b.lot.id < a.lot.id && overlap(a.loop,b.loop))).map(v=>v.lot);
}

/** @param host - Actual already accepted boulevard course.
 * @param input - Same pinned world and factory request as infill.
 * @returns Separated hard paving, planted heel and safe furniture envelopes.
 * Using the actual indexed stock is important: the broad concrete actor
 * also contains a raised garden, which must not count as a receiving walk. */
function promenadeLanding(host: Parcel, input: PageInput) {
  const stock=promenadeStock(host,input.map.seed,.23), slab=stock[0], choice=slab?.options[0];
  if (!slab || !choice?.params) return;
  const out=promenadePaving({id:slab.id,classId:choice.classId,seed:input.map.seed,
    lod:1,context:host.context,params:choice.params});
  if (out.issue) return;
  const pivot={...slab.at,y:bed};
  const hard=walkFaces(out.asset.meshes,pivot,host.yaw,["paving"]);
  const soil=walkFaces(out.asset.meshes,pivot,host.yaw,["garden-soil"]);
  const fixtures=stock.slice(1).map(p=>corners(p.at,host.yaw+(p.turn??0),p.width,p.depth));
  return {hard,soil,fixtures};
}
