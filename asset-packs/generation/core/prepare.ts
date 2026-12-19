import { ContextConflict, historicalLand, landUseSurvey, quietDensitySurvey, corridorIssues, type HistoricLand } from "./era";
import type {
  Area,
  Bounds,
  Context,
  Feature,
  Issue,
  LandUseQuery,
  Line,
  Need,
  Page,
  VectorMap,
  XZ,
} from "../contracts";
import { validateMap } from "./admission";
import { boundsOf, dice, LIMITS, pageBounds, pointInPolygon, segmentDistance } from "./geometry";
import { completionReach, extendRoad, macroFeatures, ruralContinuations } from "./macro";
import { continueRivers } from "./river-continuation";
import { continueRoads, type RuralReceiver } from "./road-continuation";
import { authoredTownExits } from "./authored-town-exits";
import { publicTownPorts, ruralBridge, ruralPort } from "./road-ports";
import { caveReservations, surfaceFor } from "../terrain";
import {
  compareId,
  expand,
  featureBounds,
  featureWidth,
  pointBounds,
  spatialIndex,
  touches,
} from "./spatial";

export type Obligation = Readonly<{
  id: string;
  source: string;
  priority: number;
  need: Need;
  floor?: number;
  points: readonly XZ[];
  area?: Area;
  optional?: true;
  /** A site on a surveyed authored road must be set before local neighbourhood infill. */
  streetPriority?: "before-local-layout";
  /** One short surveyed apron between the compound gate and the outer kerb. */
  approach?: Readonly<{
    at: XZ; width: number; depth: number; yaw: number;
    /** Wider street-side opening, metres; `width` stays the native gate width. */
    precinct?: Readonly<{ mouth: number }>;
    /** A separately drawn public sports site requires native pedestrian fitting. */
    sports?: true;
    /** A named mixed-district fair must physically meet authored street stock. */
    amusement?: true;
    /** Original authored corridor for native venue fitting. */
    stadiumStreet?: Readonly<{ id: string; width: number }>;
    /** Authored industrial gate street; only a measured lowered kerb can host it. */
    industrialStreet?: Readonly<{ id: string; width: number }>;
  }>;
}>;

type WeightedTriangle = Readonly<{ a: XZ; b: XZ; c: XZ; sum: number }>;

function weightedTriangles(polygon: readonly XZ[]): readonly WeightedTriangle[] {
  const n = polygon.length;
  if (n < 3) return [];
  const edges = polygon.map((p) => ({
    x: BigInt(Math.round(p.x * 1000)),
    z: BigInt(Math.round(p.z * 1000)),
  }));
  const turn = (i: number, j: number, k: number) => {
    const a = edges[i]!;
    const b = edges[j]!;
    const c = edges[k]!;
    return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  };
  let area = 0n;
  for (let i = 1; i + 1 < n; ++i) area += turn(0, i, i + 1);
  const side = area > 0n ? 1n : -1n;
  const order = polygon.map((_, i) => i);
  const triangles: WeightedTriangle[] = [];
  let sum = 0;
  // A validated simple polygon has an ear. Exact turns still matter for a
  // narrow valid notch at a large world coordinate, not just on the editor.
  while (order.length >= 3) {
    let clipped = false;
    for (let k = 0; k < order.length; ++k) {
      const i = order[(k + order.length - 1) % order.length]!;
      const j = order[k]!;
      const l = order[(k + 1) % order.length]!;
      const size = turn(i, j, l) * side;
      if (size === 0n) {
        order.splice(k, 1);
        clipped = true;
        break;
      }
      if (
        size < 0n ||
        order.some(
          (m) =>
            m !== i &&
            m !== j &&
            m !== l &&
            turn(i, j, m) * side >= 0n &&
            turn(j, l, m) * side >= 0n &&
            turn(l, i, m) * side >= 0n,
        )
      )
        continue;
      sum += Number(size);
      triangles.push({ a: polygon[i]!, b: polygon[j]!, c: polygon[l]!, sum });
      order.splice(k, 1);
      clipped = true;
      break;
    }
    if (!clipped) return [];
  }
  return triangles;
}

// A seeded shift of an indexed low-discrepancy sequence, not a mutable PRNG.
function fraction(n: number, base: number): number {
  let result = 0;
  let weight = 1;
  while (n) {
    weight /= base;
    result += (n % base) * weight;
    n = Math.floor(n / base);
  }
  return result;
}

function candidates(seed: number, id: string, triangles: readonly WeightedTriangle[]): XZ[] {
  const final = triangles.at(-1);
  if (!final) return [];
  const da = dice(seed, id + ":area");
  const du = dice(seed, id + ":u");
  const dv = dice(seed, id + ":v");
  return Array.from({ length: LIMITS.candidates }, (_, i) => {
    const target = ((fraction(i + 1, 2) + da) % 1) * final.sum;
    let lo = 0;
    let hi = triangles.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (target < triangles[mid]!.sum) hi = mid;
      else lo = mid + 1;
    }
    const { a, b, c } = triangles[lo]!;
    const u = Math.sqrt((fraction(i + 1, 3) + du) % 1);
    const v = (fraction(i + 1, 5) + dv) % 1;
    return {
      x: a.x + u * ((b.x - a.x) * (1 - v) + (c.x - a.x) * v),
      z: a.z + u * ((b.z - a.z) * (1 - v) + (c.z - a.z) * v),
    };
  });
}

function requirements(map: VectorMap): readonly Obligation[] {
  const list: Obligation[] = [];
  for (const feature of map.features) {
    const floor = feature.floor === undefined ? {} : { floor: feature.floor };
    if (feature.kind === "point" && feature.need) {
      const n = feature.need;
      const yaw = n.yaw ?? feature.yaw;
      list.push({
        id: "pin:" + feature.id,
        source: feature.id,
        priority: feature.priority ?? 0,
        ...floor,
        need: { ...n, ...(yaw === undefined ? {} : { yaw }) },
        points: [feature.at],
      });
    } else if (feature.kind === "area" && feature.required?.length) {
      const triangles = feature.required.some(n=>n.classId!=="amusement-court") ? weightedTriangles(feature.points) : [];
      for (const { id, count = 1, ...need } of feature.required) {
        for (let i = 0; i < count; ++i) {
          const key = "area:" + feature.id.length + ":" + feature.id + ":" + id + ":" + i;
          list.push({
            id: key,
            source: feature.id,
            priority: feature.priority ?? 0,
            ...floor,
            area: feature,
            need,
            // A district fair searches only real authored sidewalk mouths.
            points: need.classId === "amusement-court" ? [] : candidates(map.seed, key, triangles),
          });
        }
      }
    }
  }
  return list;
}

/** @param feature - Validated simple area. @returns Absolute square metres. */
export function areaSize(feature: Area): number {
  const p = feature.points[0];
  if (!p) return 0;
  let area = 0;
  for (let i = 1; i + 1 < feature.points.length; ++i) {
    const a = feature.points[i];
    const b = feature.points[i + 1];
    if (!a || !b) continue;
    area += cross(p, a, b);
  }
  return Math.abs(area / 2);
}

const cross = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

function proper(a: XZ, b: XZ, c: XZ, d: XZ): boolean {
  const across = (x: number, y: number) => Math.min(x, y) < -1e-9 && Math.max(x, y) > 1e-9;
  return across(cross(a, b, c), cross(a, b, d)) && across(cross(c, d, a), cross(c, d, b));
}

/** @param inner - Candidate contained area. @param outer - Host authoring ring.
 * @returns True when the whole polygon is enclosed, including edges through notches. */
export function encloses(inner: Area, outer: Area): boolean {
  for (let i = 0; i < inner.points.length; ++i) {
    const a = inner.points[i];
    const b = inner.points[(i + 1) % inner.points.length];
    if (
      !a ||
      !b ||
      !pointInPolygon(a, outer.points) ||
      !pointInPolygon({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, outer.points)
    )
      return false;
    for (let j = 0; j < outer.points.length; ++j) {
      const c = outer.points[j];
      const d = outer.points[(j + 1) % outer.points.length];
      if (c && d && proper(a, b, c, d)) return false;
    }
  }
  return true;
}

function nested(inner: Area, outer: Area): boolean {
  return areaSize(inner) < areaSize(outer) && encloses(inner, outer);
}

/** @param a - First valid simple polygon. @param b - Second polygon.
 * @returns True for shared interior, not a coincident boundary alone. */
export function polygonsOverlap(a: Area, b: Area): boolean {
  function strict(p: XZ, area: Area): boolean {
    if (!pointInPolygon(p, area.points)) return false;
    let previous = area.points.at(-1);
    for (const current of area.points) {
      if (previous && segmentDistance(p, previous, current) < 1e-8) return false;
      previous = current;
    }
    return true;
  }
  function sharedSide(p: XZ, q: XZ, r: XZ, s: XZ): boolean {
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const len = Math.hypot(dx, dz);
    if (len === 0 || Math.abs(cross(p, q, r)) / len > 1e-8 || Math.abs(cross(p, q, s)) / len > 1e-8)
      return false;
    const station = (v: XZ) => ((v.x - p.x) * dx + (v.z - p.z) * dz) / (len * len);
    const u = station(r);
    const v = station(s);
    const low = Math.max(0, Math.min(u, v));
    const high = Math.min(1, Math.max(u, v));
    if ((high - low) * len < 1e-7) return false;
    const t = (low + high) * 0.5;
    // Co-boundary edges with interiors on opposite sides merely touch.
    // A tiny inward/inward witness finds overlap without assuming winding.
    return [-0.00002, 0.00002].some((epsilon) => {
      const probe = {
        x: p.x + dx * t - (dz / len) * epsilon,
        z: p.z + dz * t + (dx / len) * epsilon,
      };
      return strict(probe, a) && strict(probe, b);
    });
  }
  if (a.points.some((p) => strict(p, b)) || b.points.some((p) => strict(p, a))) return true;
  let pa = a.points.at(-1);
  for (const na of a.points) {
    if (pa) {
      let pb = b.points.at(-1);
      for (const nb of b.points) {
        if (pb && (proper(pa, na, pb, nb) || sharedSide(pa, na, pb, nb))) return true;
        pb = nb;
      }
    }
    pa = na;
  }
  return false;
}

type Zoning = { features: readonly Feature[]; issues: readonly Issue[] };
function completeDistricts(canonical: VectorMap): Zoning {
  if (canonical.mode !== "exterior") return { features: canonical.features, issues: [] };
  const regions = canonical.features.filter(
    (f): f is Area => f.kind === "area" && (f.role === "city" || f.role === "settlement"),
  );
  const fixed = spatialIndex(regions.map((value) => ({ value, bounds: featureBounds(value) })));
  const derived: Area[] = [];
  const issues: Issue[] = [];
  const districts = canonical.features
    .filter((f): f is Area => f.kind === "area" && f.role === "district")
    .sort((a, b) => areaSize(b) - areaSize(a) || compareId(a, b));
  for (const district of districts) {
    const bounds = featureBounds(district);
    const candidates = [
      ...fixed(bounds),
      ...derived.filter((a) => touches(featureBounds(a), bounds)),
    ];
    if (candidates.some((a) => encloses(district, a))) continue;
    const incompatible = candidates.sort(compareId).find((a) => polygonsOverlap(district, a));
    if (incompatible) {
      issues.push({
        code: "conflict",
        source: district.id,
        bounds,
        message:
          "District " +
          district.id +
          " crosses the boundary of " +
          authoredSource(incompatible.id) +
          ".",
      });
      continue;
    }
    // The synthetic region enables grading and lot generation, but the
    // original district still owns context and hard quotas exactly once.
    derived.push({
      kind: "area",
      points: district.points,
      ...(district.context !== undefined ? { context: district.context } : {}),
      ...(district.priority !== undefined ? { priority: district.priority } : {}),
      id: "~auto:district:" + district.id,
      role: areaSize(district) >= 48_000 ? "city" : "settlement",
    });
  }
  return { features: [...canonical.features, ...derived].sort(compareId), issues };
}
export function authoredSource(id: string): string {
  const prefix = "~auto:district:";
  return id.startsWith(prefix) ? id.slice(prefix.length) : id;
}

function layer(feature: Feature): number {
  if (feature.kind === "point") return 3;
  if (feature.kind === "line") return 2;
  return feature.role === "district" || feature.role === "context" ? 1 : 0;
}

export { ContextConflict };
function contains(feature: Feature, point: XZ): boolean {
  switch (feature.kind) {
    case "area":
      return pointInPolygon(point, feature.points);
    case "point":
      return Math.abs(feature.at.x - point.x) < 1e-7 && Math.abs(feature.at.z - point.z) < 1e-7;
    case "line":
      return feature.points
        .slice(1)
        .some(
          (b, i) => segmentDistance(point, feature.points[i]!, b) <= featureWidth(feature) * 0.5,
        );
  }
}

export type Prepared = Readonly<{
  map: VectorMap;
  contextAt: (p: XZ, floor?: number, inherited?: Context) => Context;
  featuresFor: (bounds: Bounds) => VectorMap;
  forPage: (page: Page) => VectorMap;
  protectedLand?: HistoricLand;
  landUseOverlap?: LandUseQuery;
  landUseCovers?: LandUseQuery;
  quietDensityCovers?: (ring: readonly XZ[], density: number) => boolean;
  nonHistoricLand?: HistoricLand;
  obligations: readonly Obligation[];
  /** Original normalized lines, before any city or macro endpoint growth. */
  authoredRoads: readonly Line[];
  zoningIssues: (bounds: Bounds) => readonly Issue[];
}>;

/** Compile source constraints and the spatial index once per request revision. */
export function prepareMap(input: unknown): {
  prepared?: Prepared;
  issues: ReturnType<typeof validateMap>["issues"];
} {
  const checked = validateMap(input);
  if (!checked.map) return { issues: checked.issues };
  const canonical = checked.map;
  const zoning = completeDistricts(canonical);
  const fixed = new Set(
    canonical.features.flatMap((f) =>
      f.kind === "area" && f.enclosure ? [f.enclosure.approach] : [],
    ),
  );
  const cityIndex = spatialIndex(
    zoning.features.flatMap((f) =>
      f.kind === "area" && (f.role === "city" || f.role === "settlement")
        ? [{ bounds: featureBounds(f), value: f }]
        : [],
    ),
  );
  const map: VectorMap =
    canonical.mode === "interior"
      ? canonical
      : {
          ...canonical,
          features: zoning.features.map((f) => {
            if (f.kind !== "line" || f.role !== "road" || fixed.has(f.id)) return f;
            const near = [
              ...new Set([
                ...cityIndex(expand(pointBounds(f.points[0]!), 256)),
                ...cityIndex(expand(pointBounds(f.points.at(-1)!), 256)),
              ]),
            ].sort(compareId);
            return near.length ? extendRoad(f, near) : f;
          }),
        };
  const index = spatialIndex(
    map.features.map((value) => ({ value, bounds: featureBounds(value) })),
  );
  // The added wet corridors are source-scoped once per revision. Keep their
  // separate spatial index so they cannot suppress the pre-existing macro
  // waters or change which authored strokes participate in the editor.
  const contextual = spatialIndex(
    canonical.features
      .filter((f) => f.context !== undefined)
      .map((value) => ({ value, bounds: featureBounds(value) })),
  );
  const containCache = new Map<string, boolean>();
  function moreSpecific(inner: Feature, outer: Feature): boolean {
    if (inner.kind !== "area" || outer.kind !== "area") return false;
    const key = JSON.stringify([inner.id, outer.id]);
    const cached = containCache.get(key);
    if (cached !== undefined) return cached;
    const contained = nested(inner, outer);
    if (containCache.size < 4096) containCache.set(key, contained);
    return contained;
  }
  // Reuse one source precedence rule for single point context and the
  // separate occupied-land query. A nested district can override a town;
  // a single fixture must never turn the land underneath it into a district.
  function choose<T extends Feature>(candidates: readonly T[], key: string, p: XZ): T | undefined {
    const eligible = candidates
      .filter((f) => !candidates.some((other) => other !== f && moreSpecific(other, f)))
      .sort(compareId);
    const first = eligible[0];
    if (!first) return;
    const other = eligible.find((f) => f.context?.[key] !== first.context?.[key]);
    if (other)
      throw new ContextConflict({
        code: "conflict",
        source: first.id,
        bounds: pointBounds(p),
        message:
          "Incompatible " + key + " in equal-rank contexts " + first.id + " and " + other.id + ".",
      });
    return first;
  }
  /** Match the single-axis rules of contextAt on eligible ground areas only. */
  const areaWinner = (axis: "era" | "landUse" | "density" | "region") => (areas: readonly Area[], p: XZ) => {
    if (areas.length < 2) return areas[0];
    const rank = Math.max(...areas.map(layer));
    const local = areas.filter((a) => layer(a) === rank);
    const priority = Math.max(...local.map((a) => a.priority ?? 0));
    return choose(
      local.filter((a) => (a.priority ?? 0) === priority),
      axis,
      p,
    );
  };
  const eraAt = areaWinner("era");
  const landUses = landUseSurvey(canonical, areaWinner("landUse"));
  const quietDensityCovers = quietDensitySurvey(canonical, areaWinner("density"), areaWinner("region"));
  const protectedLand = historicalLand(canonical, eraAt);
  const nonHistoricLand = fixed.size ? historicalLand(canonical, eraAt, true) : undefined;
  // A hard transit demand is one source, including the parts on distant
  // owners. Reject it before any observer publishes an orphan section.
  if (canonical.mode === "exterior") {
    try {
      const blocked = corridorIssues(canonical.features, protectedLand);
      if (blocked.length) return { issues: blocked };
    } catch (error) {
      if (error instanceof ContextConflict) return { issues: [error.issue] };
      throw error;
    }
  }
  const contextAt = (p: XZ, floor?: number, inherited?: Context): Context => {
    const scopes = contextual(pointBounds(p)).filter(
      (f) => contains(f, p) && (canonical.mode !== "interior" || (f.floor ?? 0) === (floor ?? 0)),
    );
    if (!scopes.length)
      return inherited ? { ...canonical.context, ...inherited } : (canonical.context ?? {});
    if (scopes.length > 96)
      throw new ContextConflict({
        code: "budget",
        message: "Too many overlapping context scopes at one location (limit 96).",
        bounds: pointBounds(p),
      });
    type Axis = { layer: number; priority: number; candidates: Feature[] };
    const axes = new Map<string, Axis>();
    for (const scope of scopes) {
      const l = layer(scope);
      const priority = scope.priority ?? 0;
      for (const key of Object.keys(scope.context ?? {})) {
        const prior = axes.get(key);
        if (!prior || l > prior.layer || (l === prior.layer && priority > prior.priority)) {
          axes.set(key, { layer: l, priority, candidates: [scope] });
        } else if (l === prior.layer && priority === prior.priority) prior.candidates.push(scope);
      }
    }
    const effective = { ...canonical.context, ...inherited };
    for (const [key, axis] of axes) {
      const first = choose(axis.candidates, key, p);
      const value = first?.context?.[key];
      if (value === undefined) continue;
      Object.assign(effective, { [key]: value });
    }
    return effective;
  };
  const macroAt = (bounds: Bounds) => macroFeatures(map, bounds, index(completionReach(bounds)));
  const rivers = map.mode === "exterior" ? continueRivers(map, macroAt) : [];
  const nearRiver = (bounds: Bounds) => rivers.filter(f => touches(bounds,featureBounds(f)));
  const visualSources = (bounds: Bounds) => [
    ...index(expand(bounds,384)), ...nearRiver(expand(bounds,384)), ...macroAt(bounds),
  ].sort(compareId);
  // Preflight at the two canonical receiving owners, not whichever
  // window requested the proposal first. The survey never recursively
  // asks for another optional rural road.
  const streetSurvey = (bounds: Bounds, features: readonly Feature[]) => {
    const focused = { ...map, features: [...features].sort(compareId) };
    const surface=surfaceFor(focused);
    return { bounds, map:focused, surface, contextAt, reservations:caveReservations(focused,surface),
      ...(protectedLand && {protectedLand}), ...(landUses.landUseCovers&&{landUseCovers:landUses.landUseCovers}) };
  };
  const native = (road: Line, at: XZ, local: (bounds: Bounds)=> readonly Feature[], receiver?: RuralReceiver) =>
    ruralPort(road,at,bounds=>streetSurvey(bounds,[...local(bounds),road]),receiver);
  const roads = map.mode === "exterior" ? continueRoads(map, (bounds) => [
    ...index(bounds), ...macroAt(bounds), ...nearRiver(bounds),
  ], fixed, (road,at,prior,receiver)=>native(road,at,bounds=>[...visualSources(bounds),
    ...prior.filter(f=>touches(featureBounds(f), expand(bounds,384))),
  ],receiver)) : [];
  const extras = [...rivers,...roads];
  const continued = extras.length
    ? spatialIndex(extras.map((value) => ({ value, bounds: featureBounds(value) })))
    : undefined;
  const ruralAt = map.mode === "exterior" ? ruralContinuations(map,
    (bounds) => [...index(bounds), ...(continued?.(bounds) ?? [])],
    macroAt, (road,at)=>native(road,at,bounds=>[...visualSources(bounds),
      ...roads.filter(f=>touches(featureBounds(f),expand(bounds,384))),
    ])) : undefined;
  const authoredExitsAt = ruralAt && authoredTownExits(map,
    (bounds)=>[...index(bounds), ...(continued?.(bounds) ?? [])],
    macroAt, ruralAt,
    (road,at,others,town,arms,collector)=>native(road,at,bounds=>[
      ...visualSources(bounds),
      ...[...roads,...others].filter(f=>touches(featureBounds(f),expand(bounds,384))),
    ],arms ? { id: town.id, socket: arms, ...(collector && { collector }) } : town.id),
    (town,facing,exact)=>publicTownPorts(town,bounds=>streetSurvey(bounds,visualSources(bounds)),facing,exact),
    (road,span,others)=>ruralBridge(road,span,bounds=>streetSurvey(bounds,[
      ...visualSources(bounds), road,
      ...[...roads,...others].filter(f=>touches(featureBounds(f),expand(bounds,384))),
    ])),
    (road,at,others,parent,arms)=>native(road,at,bounds=>[
      ...visualSources(bounds),
      ...[...roads,...others].filter(f=>touches(featureBounds(f),expand(bounds,384))),
    ], { id: parent.id, socket: arms, ruralTee: true }),
  );
  const completed = continued ? { ...map, features: [...map.features, ...extras] } : map;
  function featuresFor(bounds: Bounds): VectorMap {
    if (map.mode === "interior") return map;
    const halo = expand(bounds, 384);
    const local = index(halo);
    const competitors = index(completionReach(bounds));
    const features = [...local, ...(continued?.(halo) ?? []), ...macroFeatures(map, bounds, competitors),
      ...(ruralAt?.(bounds) ?? []), ...(authoredExitsAt?.(bounds) ?? [])].sort(compareId);
    return { ...map, features };
  }
  const obligations = requirements(canonical);
  return {
    prepared: {
      map: completed,
      contextAt,
      ...landUses,
      ...(quietDensityCovers && { quietDensityCovers }),
      featuresFor,
      forPage: (page) => featuresFor(pageBounds(page)),
      ...(protectedLand && { protectedLand }),
      ...(nonHistoricLand && { nonHistoricLand }),
      obligations,
      authoredRoads: (obligations.some(o=>o.area && o.need.classId==="amusement-court") ||
        canonical.features.some(f => f.kind === "area" && (
          (f.role === "district" && f.context?.landUse === "mixed" && f.context.urbanDetail !== 0) ||
          ((f.role === "context" || (f.role === "district" && f.context?.landUse === "industrial")) &&
            (f.context?.industry ?? 0) >= 0.45))))
        ? canonical.features.filter((f):f is Line => f.kind === "line" && f.role === "road").sort(compareId) : [],
      zoningIssues: (bounds) => zoning.issues.filter((i) => !i.bounds || touches(i.bounds, bounds)),
    },
    issues: [],
  };
}
