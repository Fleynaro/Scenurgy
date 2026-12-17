import type { Bounds, Feature, Line, VectorMap, XZ } from "../contracts";
import { boundsOf, dice, LIMITS, pointInPolygon, segmentDistance } from "./geometry";
import { compareId, expand, featureBounds, featureWidth, spatialIndex, touches } from "./spatial";

type Span = Readonly<{ a: XZ; b: XZ; bounds: Bounds }>;
type Block = Readonly<{ source: Feature; pad: number; edges: readonly Span[] }>;
const step = 16;
const shortest = 4 * step;
const longest = 12 * step;
// The native dry shoulder ends 45m outside the wet outline. Add the
// complete 4m diagonal terrain triangle and the adjacent normal sample.
const bank = 55;
// Also keep the survey outside the existing coastal optical component
// search and 154m authored low-rise relief protection band.
const distant = 164;
// The largest admitted rectangular pin is 128m on either axis.
const pin = bank + Math.ceil(128 * Math.SQRT1_2);
const span = (a: XZ, b: XZ): Span => ({ a, b, bounds: boundsOf([a, b]) });
const turn = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

/** @param left - One proposed straight station interval.
 * @param right - A real authorial or inferred obstruction edge.
 * @returns Exact Euclidean separation, including crossed and parallel edges. */
function spanDistance(left: Span, right: Span) {
  const { a, b } = left,
    { a: c, b: d } = right;
  if (
    touches(left.bounds, right.bounds) &&
    turn(a, b, c) * turn(a, b, d) <= 0 &&
    turn(c, d, a) * turn(c, d, b) <= 0
  )
    return 0;
  return Math.min(
    segmentDistance(a, c, d),
    segmentDistance(b, c, d),
    segmentDistance(c, a, b),
    segmentDistance(d, a, b),
  );
}

/** @param source - One scheme feature, not a local terrain crop.
 * @returns Its protected envelope beyond the physical geometry, if any.
 * Zoning by itself is not a topological obstruction: opted-in rivers can
 * pass through a city, while actual roads, pins and hard contours win. */
function reserve(source: Feature): Block | undefined {
  if (source.kind === "point") return { source, pad: pin, edges: [] };
  const pad =
    source.kind === "line"
      ? bank + featureWidth(source) / 2
      : source.role === "sea" || source.context?.urbanRelief !== undefined
        ? distant
        : source.role === "mountain"
          ? 90
          : source.required?.length ||
              source.enclosure ||
              source.context?.landUse === "industrial" ||
              source.context?.landUse === "service" ||
              ["forest", "field", "lake", "land", "cave"].includes(source.role)
            ? bank
            : undefined;
  if (pad === undefined) return;
  return { source, pad, edges: ring(source) };
}

/** @param source - One open line or implicitly closed area.
 * @returns The actual consecutive edges, closing only a polygon. */
function ring(source: Exclude<Feature, { kind: "point" }>) {
  const edges: Span[] = [];
  let previous = source.kind === "area" ? source.points.at(-1) : undefined;
  for (const p of source.points) {
    if (previous) edges.push(span(previous, p));
    previous = p;
  }
  return edges;
}

/** @param blocks - Prepared blockers covering this bounded station search.
 * @param globalRelief - A genuine world-wide hill request under authored cities.
 * @returns A conservative capsule test with exact obstruction edges, not
 * a rectangle denial along the whole area of an oblique road or shoreline. */
function clearance(blocks: readonly Feature[], globalRelief: boolean) {
  const query = spatialIndex(
    blocks.flatMap((source) => {
      const value =
        globalRelief &&
        source.kind === "area" &&
        (source.role === "city" || source.role === "settlement")
          ? { source, pad: distant, edges: ring(source) }
          : reserve(source);
      // Width is already included by reserve for lines.
      const bounds = source.kind === "point" ? boundsOf([source.at]) : boundsOf(source.points);
      return value ? [{ value, bounds: expand(bounds, value.pad) }] : [];
    }),
  );
  return (walk: Span, radius: number, original: Line, attached: Span) =>
    query(expand(walk.bounds, radius)).some(({ source, pad, edges }) => {
      const peer =
        source.kind === "line" &&
        (source.id === tailId(original, "start") || source.id === tailId(original, "end"));
      const gap = peer ? radius + featureWidth(source) / 2 : pad + radius;
      if (source === original) {
        const forward = (p: XZ) =>
          (p.x - attached.a.x) * (attached.a.x - attached.b.x) +
          (p.z - attached.a.z) * (attached.a.z - attached.b.z);
        // Behind the endpoint, the implied wet collar already belongs to
        // the original stroke. Only a loop returning ahead can hit the new
        // reach. Existing hard water from every other source stays guarded.
        return edges.some(
          (s) =>
            (forward(s.a) > 0 || forward(s.b) > 0) &&
            touches(expand(walk.bounds, 2 * radius), s.bounds) &&
            spanDistance(walk, s) <= 2 * radius,
        );
      }
      if (source.kind === "point") return segmentDistance(source.at, walk.a, walk.b) <= gap;
      if (
        source.kind === "area" &&
        (pointInPolygon(walk.a, source.points) || pointInPolygon(walk.b, source.points))
      )
        return true;
      return edges.some(
        (s) => touches(expand(walk.bounds, gap), s.bounds) && spanDistance(walk, s) <= gap,
      );
    });
}

const mm = (x: number) => Math.round(x * 1000) / 1000 || 0;
type End = Exclude<NonNullable<Line["continuation"]>, "both">;
const tailId = (source: Line, end: End) => `~auto:river-extension:${source.id}:${end}`;

/** @param draft - The prepared source roads and terrain before adding any tails.
 * @param macro - The unmodified macro environment overlapping one local search.
 * @returns Bounded optional inland tails, all using the same actual wet-field
 * and terrain pipeline as the donor. Source points, width, colour context,
 * relative order and JSON remain authored; neither endpoint has to succeed. */
export function continueRivers(
  draft: VectorMap,
  macro: (bounds: Bounds) => readonly Feature[],
): readonly Line[] {
  const sources = draft.features.filter(
    (f): f is Line => f.kind === "line" && f.role === "river" && !!f.continuation,
  );
  if (!sources.length) return [];
  const authored = spatialIndex(
    draft.features.map((value) => ({ value, bounds: featureBounds(value) })),
  );
  const tails: Line[] = [];
  /** @param source - Original river; its drawn curve is never replaced.
   * @param end - The requested exterior-facing endpoint of this stroke.
   * @returns One separately indexed tail, or none if the first 64m cannot fit. */
  function branch(source: Line, end: End): Line | undefined {
    const a = source.points.at(end === "start" ? 0 : -1),
      b = source.points.at(end === "start" ? 1 : -2);
    if (!a || !b) return;
    const length = Math.hypot(a.x - b.x, a.z - b.z);
    if (!(length > 0)) return;
    const dx = (a.x - b.x) / length,
      dz = (a.z - b.z) / length,
      radius = featureWidth(source) / 2;
    const around = expand(boundsOf([a]), longest + distant + radius + 26);
    const nearby = authored(around);
    const blocked = clearance(
      [...nearby, ...macro(around), ...tails],
      (draft.context?.urbanRelief ?? 0) > 0,
    );
    const attached = span(a, b),
      key = `${source.id}:${end}`;
    const count = 9 + Math.floor(dice(draft.seed, key + ":length") * 4);
    const phase = dice(draft.seed, key + ":phase") * 2 * Math.PI;
    const scale = 76 + 32 * dice(draft.seed, key + ":scale");
    const amplitude = 7 + 6 * dice(draft.seed, key + ":width");
    const points = [a];
    let last = a;
    for (let j = 1; j <= count; j++) {
      const d = j * step;
      // Preserve the outgoing tangent on the first complete section. Ease
      // the seeded crossfall into a broad bend rather than kinking the join.
      const ease = Math.min(1, (d - step) / (3 * step));
      const side =
        ease * ease * (3 - 2 * ease) * amplitude * Math.sin(phase + (d / scale) * 2 * Math.PI);
      const at = { x: mm(a.x + d * dx - side * dz), z: mm(a.z + d * dz + side * dx) };
      if (
        Math.max(Math.abs(at.x), Math.abs(at.z)) + radius + bank > LIMITS.coordinate ||
        blocked(span(last, at), radius, source, attached)
      )
        break;
      points.push(at);
      last = at;
    }
    if ((points.length - 1) * step < shortest) return;
    return {
      id: tailId(source, end),
      kind: "line",
      role: "river",
      width: featureWidth(source),
      points,
    };
  }
  for (const source of sources.sort(compareId)) {
    for (const end of ["start", "end"] as const) {
      if (source.continuation !== end && source.continuation !== "both") continue;
      const tail = branch(source, end);
      if (tail) tails.push(tail);
    }
  }
  return tails;
}
