import type { Area, Bounds, Feature, Line, VectorMap, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon, segmentDistance } from "./geometry";
import { compareId, expand, featureBounds, touches } from "./spatial";
import { townGrain } from "./town-grain";
import { fitRuralCorridor } from "./road-continuation";

const SPAN = 1024;
const LOOK = 384;
const ROUTE_REACH = 256;
type Land = Readonly<{ area: Area; center: XZ; size: number }>;
const derived = (x: number, z: number, key: string) => `~auto:${String(x)}:${String(z)}:${key}`;
const distanceBetween = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
const q = (n: number) => Math.round(n * 1000) / 1000 || 0;
const quantized = (p: XZ): XZ => ({ x: q(p.x), z: q(p.z) });

function polygon(
  seed: number,
  id: string,
  center: XZ,
  radius: number,
  elongation: number,
): readonly XZ[] {
  const yaw = dice(seed, id + ":yaw") * Math.PI * 2;
  const sides = 6 + Math.floor(dice(seed, id + ":sides") * 3);
  return Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2;
    const r = radius * (0.8 + dice(seed, `${id}:corner:${String(i)}`) * 0.2);
    const along = Math.cos(angle) * r;
    const across = Math.sin(angle) * r * elongation;
    return quantized({
      x: center.x + along * Math.cos(yaw) - across * Math.sin(yaw),
      z: center.z + along * Math.sin(yaw) + across * Math.cos(yaw),
    });
  });
}

function land(map: VectorMap, x: number, z: number): Land {
  const { seed } = map;
  const key = derived(x, z, "region");
  const jitter = (axis: string) => (dice(seed, key + ":" + axis) - 0.5) * 180;
  const center = quantized({ x: x * SPAN + jitter("x"), z: z * SPAN + jitter("z") });
  const sample = dice(seed, key + ":land");
  const role: Area["role"] =
    sample < 0.32
      ? "city"
      : sample < 0.49
        ? "settlement"
        : sample < 0.68
          ? "forest"
          : sample < 0.84
            ? "mountain"
            : sample < 0.91
              ? "lake"
              : "field";
  const base =
    role === "city" ? 320 + dice(seed, key + ":size") * 100 : role === "settlement" ? 170 : 290;
  const form = role === "city" ? townGrain(seed, key, map.context) : undefined;
  const shape = dice(seed, key + ":shape");
  // Never exceed the old 420 m enclosing circle. Signed macro cells may
  // already be 180 m closer than their nominal 1,024 m station spacing.
  const size = form === "market" ? base * 0.91 : base;
  const elongation = form === "market" ? 0.88 + shape * 0.1
    : form === "estate" ? 0.76 + shape * 0.13
    : form === "linear" ? 0.47 + shape * 0.1 : 0.72 + shape * 0.27;
  return {
    area: {
      id: key,
      kind: "area",
      role,
      points: polygon(seed, key, center, size, elongation),
    },
    center,
    size,
  };
}

const urban = (area: Area) => area.role === "city" || area.role === "settlement";

function forbidden(area: Area, features: readonly Feature[]): boolean {
  const box = featureBounds(area);
  return features.some(
    (p) =>
      p.kind === "area" &&
      p.role !== "context" &&
      p.role !== "district" &&
      touches(box, featureBounds(p)),
  );
}

function edge(seed: number, a: Land, b: Land): Line {
  const id = a.area.id + ":link:" + b.area.id;
  const mid = 0.24 + dice(seed, id) * 0.52;
  const offset = (dice(seed, id + ":bend") - 0.5) * 76;
  const dx = b.center.x - a.center.x;
  const dz = b.center.z - a.center.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    kind: "line",
    role: "road",
    id,
    width: 7,
    points: [
      a.center,
      quantized({
        x: a.center.x + dx * mid - (dz / len) * offset,
        z: a.center.z + dz * mid + (dx / len) * offset,
      }),
      b.center,
    ],
  };
}

function blocksRoad(path: Line, authored: readonly Feature[]): boolean {
  // Authored corridors retain priority. Do not inject a parallel highway through
  // the exact same route; the native routing domain handles ordinary crossings.
  return authored.some(
    (f) =>
      f.kind === "line" &&
      f.role === "road" &&
      path.points.every((p) =>
        f.points.slice(1).some((b, i) => {
          const a = f.points[i];
          return a !== undefined && segmentDistance(p, a, b) < (f.width ?? 7);
        }),
      ),
  );
}

/** Recomputed from signed absolute cells; no dependency on request order. */
export function macroFeatures(
  map: VectorMap,
  page: Bounds,
  authored: readonly Feature[],
): readonly Feature[] {
  const required = expand(page, LOOK);
  const xi = Math.floor((required.min.x - 512) / SPAN);
  const xj = Math.floor((required.max.x + 512) / SPAN);
  const zi = Math.floor((required.min.z - 512) / SPAN);
  const zj = Math.floor((required.max.z + 512) / SPAN);
  const result: Feature[] = [];
  const selected = new Map<string, Land>();
  const get = (x: number, z: number): Land => {
    const key = `${String(x)}:${String(z)}`;
    let v = selected.get(key);
    if (!v) {
      v = land(map, x, z);
      selected.set(key, v);
    }
    return v;
  };
  for (let x = xi; x <= xj; ++x)
    for (let z = zi; z <= zj; ++z) {
      const a = get(x, z);
      const suppressed = forbidden(a.area, authored);
      if (!suppressed && touches(required, featureBounds(a.area))) {
        result.push(a.area);
        if (a.area.role === "mountain") {
          // A broad scope asks terrain to search for dry, traversable mouths.
          // It must not promise a precise auto point that may have no suitable floor.
          result.push({ ...a.area, id: derived(x, z, "caverns"), role: "cave" });
        }
      }
      if (!suppressed && urban(a.area)) {
        for (const [dx, dz] of [
          [1, 0],
          [0, 1],
        ] as const) {
          const b = get(x + dx, z + dz);
          if (urban(b.area) && !forbidden(b.area, authored)) {
            const path = edge(map.seed, a, b);
            if (touches(required, featureBounds(path)) && !blocksRoad(path, authored))
              result.push(path);
          }
        }
      }
      // A lowland sleeve follows fixed row coordinates; station samples hash grid
      // intersections so both adjacent macro cells emit the same seam vertex.
      if (dice(map.seed, `watershed:${String(z)}`) < 0.48) {
        const turn = (station: number): number =>
          (dice(map.seed, `watershed:${String(z)}:${String(station)}`) - 0.5) * 176;
        const from = x * SPAN - SPAN / 2;
        const centre = z * SPAN + SPAN * 0.38;
        const path: Line = {
          id: derived(x, z, "stream"),
          kind: "line",
          role: "river",
          width: 18,
          points: [
            quantized({ x: from, z: centre + turn(x) }),
            quantized({ x: from + SPAN / 2, z: centre + (turn(x) + turn(x + 1)) / 2 }),
            quantized({ x: from + SPAN, z: centre + turn(x + 1) }),
          ],
        };
        if (
          touches(required, featureBounds(path)) &&
          !authored.some(
            (f) =>
              ((f.kind === "line" && f.role === "river") ||
                (f.kind === "area" &&
                  ["city", "settlement", "lake", "sea", "field"].includes(f.role))) &&
              touches(featureBounds(f), featureBounds(path)),
          )
        ) {
          result.push(path);
        }
      }
    }
  return result.sort(compareId);
}

// March only from authored endpoints, preferring the outgoing direction;
// geometric intersections, not a named "connect-to" relation, select a town.
export function extendRoad(line: Line, nearby: readonly Area[]): Line {
  if (line.role !== "road" || !nearby.length) return line;
  function candidate(a: XZ, b: XZ): XZ | undefined {
    if (nearby.some((c) => line.points.some((p) => pointInPolygon(p, c.points)))) {
      // A road can already enter one town; exclude it only at this end below.
      if (nearby.some((c) => pointInPolygon(a, c.points))) return;
    }
    const len = distanceBetween(a, b);
    if (!len) return;
    const dx = (a.x - b.x) / len;
    const dz = (a.z - b.z) / len;
    for (let step = 6; step <= ROUTE_REACH; step += 6) {
      const p = quantized({ x: a.x + step * dx, z: a.z + step * dz });
      const found = nearby.find((c) => pointInPolygon(p, c.points));
      if (found) {
        // Prefer a point slightly inside, giving the local builder space to
        // join the first street. Limit the extension to its actual boundary.
        const deep = quantized({ x: p.x + 12 * dx, z: p.z + 12 * dz });
        return pointInPolygon(deep, found.points) ? deep : p;
      }
    }
    return undefined;
  }
  const startA = line.points[0], startB = line.points[1];
  const endA = line.points.at(-1), endB = line.points.at(-2);
  if (!startA || !startB || !endA || !endB) return line;
  const start = line.continuation === "start" || line.continuation === "both" ? undefined : candidate(startA, startB);
  const end = line.continuation === "end" || line.continuation === "both" ? undefined : candidate(endA, endB);
  if (!start && !end) return line;
  return { ...line, points: [...(start ? [start] : []), ...line.points, ...(end ? [end] : [])] };
}

export function completionReach(bounds: Bounds): Bounds {
  return expand(bounds, SPAN * 1.8);
}

type Cell = readonly [number, number];

/** Optional long through roads are planned lazily beyond city limits. Each
 * pair is canonical in signed cell space, with one complete corridor per
 * pair (rather than short stubs from each observer). Land surveyed for
 * a plan includes the entire approach and remains immutable on this
 * revision. No pathfinder over the world, no sector-local random seed. */
export function ruralContinuations(map: VectorMap,
  signed: (bounds: Bounds) => readonly Feature[],
  legacy: (bounds: Bounds) => readonly Feature[],
  native: (road: Line, end: XZ) => boolean,
) {
  const cells = new Map<string, Land>();
  const surveys = new Map<string, Line | null>();
  const get = (pt: Cell) => {
    const k = pt.join(":");
    const v = cells.get(k);
    if(v) return v;
    const value = land(map,...pt);
    cells.set(k,value);
    if(cells.size>512)cells.delete(cells.keys().next().value!);
    return value;
  };
  // The first ring preserves connected orthogonal roads. A diagonal can
  // only span a genuine country gap, not double an existing L route.
  const steps: readonly Cell[] = [[2,0],[-2,0],[0,2],[0,-2],[1,1],[1,-1],[-1,1],[-1,-1]];
  const country = (p: Cell) => ["field","forest"].includes(get(p).area.role);
  const isTown = (p: Cell) => urban(get(p).area);
  const peers = (from: Cell) => {
    if(!isTown(from))return [];
    return steps.flatMap(([dx,dz])=>{
      const to:Cell=[from[0]+dx,from[1]+dz];
      if(!isTown(to))return [];
      if(!dx||!dz){
        const middle:Cell=[from[0]+dx/2,from[1]+dz/2];
        if(!country(middle))return [];
        // When both axes could use this same pass, choose one signed
        // bearing before grading so two unrelated corridors cannot cross.
        const normal = dx ? ([0,1] as const) : ([1,0] as const);
        const above:Cell=[middle[0]+normal[0],middle[1]+normal[1]];
        const below:Cell=[middle[0]-normal[0],middle[1]-normal[1]];
        if(isTown(above)&&isTown(below)&&
          (dice(map.seed, derived(...middle,"pass-bearing"))<.5)!==!!dx)return [];
      }else{
        const side:Cell=[from[0]+dx,from[1]], cross:Cell=[from[0],from[1]+dz];
        if(isTown(side)||isTown(cross)||(!country(side)&&!country(cross)))return [];
      }
      const a=get(from),b=get(to);
      const id=a.area.id<b.area.id
        ? "~auto:rural-road:"+a.area.id+":"+b.area.id
        : "~auto:rural-road:"+b.area.id+":"+a.area.id;
      const distance= distanceBetween(a.center,b.center);
      return [{ to,id,score:distance*(.94+dice(map.seed,id)*.13) }];
    }).sort((a,b)=>a.score-b.score||compareId(a,b));
  };
  return (bounds: Bounds) => {
    const demand=expand(bounds,LOOK), result:Line[]=[];
    const x0=Math.floor(demand.min.x/SPAN)-2,x1=Math.ceil(demand.max.x/SPAN)+1,
      z0=Math.floor(demand.min.z/SPAN)-2,z1=Math.ceil(demand.max.z/SPAN)+1;
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const from:Cell=[x,z], a=get(from);
      if(!urban(a.area))continue;
      // One recommended route per town keeps the optional stock sparse.
      // A mutual pick is identical even when the far town isn't rendered.
      const chosen=peers(from)[0];
      if(!chosen)continue;
      const b=get(chosen.to);
      if(compareId(a.area,b.area)>=0||peers(chosen.to)[0]?.id!==chosen.id)continue;
      const envelope=expand(boundsOf([a.center,b.center]),205);
      if(!touches(envelope,demand))continue;
      if(!surveys.has(chosen.id)){
        const around=expand(envelope,154), authority=signed(around);
        const out=forbidden(a.area,authority)||forbidden(b.area,authority)
          ? undefined : fitRuralCorridor(map,a.center,b.center,chosen.id,
            [...authority,...legacy(around)].sort(compareId));
        surveys.set(chosen.id, out && native(out,a.center) && native(out,b.center) ? out : null);
        if(surveys.size>96)surveys.delete(surveys.keys().next().value!);
      }
      const fitted=surveys.get(chosen.id);
      if(fitted&&touches(featureBounds(fitted),demand))result.push(fitted);
    }
    return result.sort(compareId);
  };
}
