import type { Area, Bounds, Feature, Line, VectorMap, XZ } from "../contracts";
import { dice, pointInPolygon, segmentDistance } from "./geometry";
import { compareId, expand, featureBounds, touches } from "./spatial";
import { townGrain } from "./town-grain";

const SPAN = 1024;
const LOOK = 384;
const ROUTE_REACH = 256;
type Land = Readonly<{ area: Area; center: XZ; size: number }>;
const derived = (x: number, z: number, key: string) => `~auto:${String(x)}:${String(z)}:${key}`;
const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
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
    const len = distance(a, b);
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
