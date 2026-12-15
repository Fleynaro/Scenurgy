import { periodAt, periodPermits, periodPriority, PERIOD_GATES } from "../period-sites";
import type {
  Area,
  Bounds,
  Context,
  Issue,
  PageInput,
  Parts,
  Reservation,
  Surface,
  VectorMap,
} from "../../contracts";
import type { Prepared } from "../../core/prepare";
import { boundsOf, inBounds, owner } from "../../core/geometry";
import { expand, featureWidth, spatialIndex, touches } from "../../core/spatial";
import {
  planFortified,
  type FortifiedPiece,
  type FortifiedResult,
} from "../medieval-fortified-plan";
import { roadY } from "../district";
import { hits, sweep } from "../metric";
import { streetGrade } from "../street-lift";

type Fitted = Extract<FortifiedResult, { ok: true }>;
type Installation = { source: string; piece: FortifiedPiece; context: Context };
type Frame = (bounds: Bounds) => { surface: Surface; obstacles: readonly Reservation[] };
export type Circuits = {
  issues: Issue[];
  claims: (bounds: Bounds) => Reservation[];
  structures: readonly Installation[];
};

/** A closed court is not a filled axis-aligned box. Between successive
 * vertex heights both simple polygons have a fixed crossing order. Pair
 * crossings from both rings by even/odd parity, bound each occupied
 * trapezoid, and split long sloping bands to keep useful inner plots.
 * The existing pin/plant/plot broad phase can consume these reservations.
 * They NEVER become physics or a plate over the public road. */
function alleys(id: string, court: Fitted["court"]) {
  const edges = [court.outer, court.inner].flatMap((points) =>
    points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length];
      if (!b || a.z === b.z) return [];
      const xAt = (z: number) => a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z);
      return [{ min: Math.min(a.z, b.z), max: Math.max(a.z, b.z), xAt }];
    }),
  );
  const marks = [...new Set(edges.flatMap((e) => [e.min, e.max]))].sort((a, b) => a - b);
  const rows: Reservation[] = [];
  for (let k = 1; k < marks.length; k++) {
    const lo = marks[k - 1],
      hi = marks[k];
    if (lo === undefined || hi === undefined) continue;
    const mid = (hi + lo) * 0.5;
    const active = edges
      .filter((e) => e.min < mid && e.max > mid)
      .sort((a, b) => a.xAt(mid) - b.xAt(mid));
    for (let j = 0; j < active.length; j += 2) {
      const west = active[j],
        east = active[j + 1];
      if (!west || !east) throw new RangeError("An enclosure sweep has an unmatched side.");
      // Limit lateral over-reservation at a diagonal face to 2.4 m.
      const pieces = Math.max(
        1,
        Math.ceil(
          Math.max(Math.abs(west.xAt(hi) - west.xAt(lo)), Math.abs(east.xAt(hi) - east.xAt(lo))) /
            2.4,
        ),
      );
      for (let i = 0; i < pieces; i++) {
        const a = lo + (hi - lo) * (i / pieces),
          b = lo + (hi - lo) * ((i + 1) / pieces);
        rows.push({
          id: JSON.stringify([id, "lices", rows.length]),
          bounds: {
            min: { x: Math.min(west.xAt(a), west.xAt(b)), z: a },
            max: { x: Math.max(east.xAt(a), east.xAt(b)), z: b },
          },
        });
      }
    }
  }
  return rows;
}

/** Street polygons other than the declared approach may join it in town
 * or outside but must never pierce a second hole through a wall. Compare
 * each swept chord, not the bounding rectangle of the entire source line. */
function obstacle(map: VectorMap, allowed: string, claims: readonly Reservation[]) {
  const query = spatialIndex(claims.map((c) => ({ bounds: c.bounds, value: c })));
  for (const line of map.features) {
    if (
      line.kind !== "line" ||
      line.id === allowed ||
      (line.role !== "road" && line.role !== "tram")
    )
      continue;
    for (let k = 1; k < line.points.length; k++) {
      const a = line.points[k - 1],
        b = line.points[k];
      if (!a || !b) continue;
      const radius = featureWidth(line) * 0.5;
      const run = sweep(a, b, radius);
      if (query(run.bounds).some((c) => hits(c.bounds, run))) return line.id;
    }
  }
  return;
}

/** @param prepared - Immutable uncut revision, never a camera-sized map.
 * @param survey - Same terrain and cave reservations as the neighbouring
 * native streets. @returns One atomic plan for both belts; no fallback to
 * the next road, no second survey per observer. No work on ordinary maps. */
export function enclose(prepared: Prepared, survey: Frame): Circuits | undefined {
  const map = prepared.map;
  const districts = map.features.filter((f): f is Area => f.kind === "area" && !!f.enclosure);
  if (!districts.length) return;
  const byID = new Map(map.features.map((f) => [f.id, f]));
  const claims: Reservation[] = [],
    structures: Installation[] = [],
    issues: Issue[] = [];
  for (const area of districts) {
    const spec = area.enclosure;
    if (!spec) continue;
    const source = area.id,
      bounds = boundsOf(area.points);
    const reject = (message: string) => {
      issues.push({ source, code: "conflict", message, bounds });
    };
    const approach = byID.get(spec.approach);
    if (approach?.kind !== "line" || approach.role !== "road") {
      reject("Gate approach is not a road: " + spec.approach);
      break;
    }
    const outer = spec.outer ? byID.get(spec.outer) : undefined,
      inner = spec.inner ? byID.get(spec.inner) : undefined;
    const belts =
      outer?.kind === "area" && inner?.kind === "area"
        ? { outer: outer.points, inner: inner.points }
        : undefined;
    if ((spec.outer || spec.inner) && !belts) {
      reject("Both original wall contours are required.");
      break;
    }
    const region = boundsOf([...area.points, ...approach.points]);
    if (Math.max(region.max.x - region.min.x, region.max.z - region.min.z) > 860) {
      reject("Keep the gate approach and district in one local survey (860 m).");
      break;
    }
    const { surface, obstacles } = survey(expand(region, 12));
    const grade = streetGrade(map, surface);
    const result = planFortified({
      id: source,
      seed: map.seed,
      envelope: area.points,
      ...(belts && { belts }),
      road: { points: approach.points, width: featureWidth(approach) },
      groundAt: (p) => surface.groundAt(p),
      roadY: (p) => roadY + (grade?.at(p) ?? 0),
      wetDistance: (p) => surface.wetDistance(p),
      obstacles: [...obstacles, ...claims],
    });
    if (!result.ok) {
      const issue = result.issues[0];
      reject(
        "Enclosure " +
          (issue?.belt ?? "survey") +
          ": " +
          (issue?.message ?? "No admissible pair of contours."),
      );
      break;
    }
    const exclusion = alleys(source, result.court);
    const solids = [...result.pieces.map((p) => ({ id: p.id, bounds: p.claim })), ...exclusion];
    const blocked = obstacle(map, spec.approach, solids);
    if (blocked) {
      reject("Road " + blocked + " crosses a wall or its inter-wall court.");
      break;
    }
    if (
      claims.some((r) => result.court.excludesLot(r.bounds)) ||
      obstacles.some((r) => result.court.excludesLot(r.bounds))
    ) {
      reject("An occupied reserve blocks the inter-wall court.");
      break;
    }
    for (const piece of result.pieces) {
      const context = prepared.contextAt(piece.at);
      const foreign = piece.sites.map((loop) => prepared.nonHistoricLand?.(loop)).find(Boolean);
      if (context.era !== "medieval" || foreign) {
        reject(
          "Enclosure needs medieval land across each wall footprint. Check " +
            (foreign ?? source) +
            ".",
        );
        break;
      }
      // Only a planner with a verified second bearer can lease the middle
      // of the vault. The independent native asset retains its own floor.
      const linked =
        piece.classId === "town-gatehouse"
          ? { ...piece, params: { ...piece.params, throughWidth: result.road.width } }
          : piece;
      structures.push({ source, piece: linked, context });
    }
    if (issues.length) break;
    claims.push(...result.reservations, ...exclusion);
  }
  const query = spatialIndex(claims.map((r) => ({ bounds: r.bounds, value: r })));
  return { issues, structures, claims: (b) => query(expand(b, 384)) };
}

/** @param input - Physical detail, signed owner and cancellation token.
 * @param plans - Complete district installations. @returns Whole native
 * occurrences and narrow owner dependencies; never a solid gate AABB. */
export async function raiseCircuits(input: PageInput, plans: Circuits): Promise<Parts> {
  const instances: Parts["instances"][number][] = [],
    issues: Issue[] = [];
  const neighbours = new Map<string, ReturnType<typeof owner>>();
  const lamps =
    input.lod === 2
      ? new Set<string>()
      : periodPermits(
          plans.structures.flatMap(({ piece, context }) =>
            inBounds(input.bounds, piece.at) && piece.classId === "town-gatehouse"
              ? [
                  {
                    id: piece.id,
                    score: periodPriority(piece.id, piece.classId, context, input.map.seed),
                  },
                ]
              : [],
          ),
          PERIOD_GATES,
        );
  for (const { source, piece, context } of plans.structures) {
    const { id, classId, at, yaw, params, claim } = piece;
    if (!inBounds(input.bounds, at)) {
      if (touches(input.bounds, claim)) {
        const page = owner(at);
        neighbours.set(JSON.stringify(page), page);
      }
      continue;
    }
    if (input.crop && !touches(input.crop, claim)) continue;
    input.signal?.throwIfAborted();
    const r = await input.resolve({
      id,
      classId,
      seed: params.seed,
      providerId: "buildings.fortification",
      context,
      lod: input.lod,
      params: { ...params },
      ...(input.signal && { signal: input.signal }),
    });
    if (r.issue) {
      issues.push({ ...r.issue, source });
      break;
    }
    const { providerId, meshes, contact } = r.asset;
    const instance = {
      id,
      source,
      at,
      yaw,
      classId,
      providerId,
      meshes,
      context,
      params: r.asset.params,
      ...(contact && { contact }),
    };
    instances.push(instance);
    if (lamps.has(id)) {
      const lamp = await periodAt(input, instance);
      if (lamp) instances.push(lamp);
    }
  }
  return { instances, issues, reservations: [], dependencies: [...neighbours.values()] };
}
