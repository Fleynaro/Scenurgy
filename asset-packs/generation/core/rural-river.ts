import type { Area, Feature, Line, XZ } from "../contracts";
import { APRON, PITCH, distance as waterDistance, type LandSurface } from "../terrain/fields";
import { boundsOf, segmentDistance } from "./geometry";
import { expand, featureBounds, featureWidth, touches } from "./spatial";
import { stockRoadSpan } from "../urban/bridge-datum";

type Interval = readonly [start: number, end: number];
export interface RuralRiverSpan {
  /** The one way chord with the contained bridge; other chords stay dry. */
  readonly chord: number;
  /** Structural allowance in metres along that chord. */
  readonly allowance: Interval;
  readonly bank: readonly [XZ, XZ];
  readonly abutment: readonly [XZ, XZ];
}

const size = (a: XZ, b: XZ) => Math.hypot(b.x - a.x, b.z - a.z);
const cross = (x: number, z: number, a: number, b: number) => x * b - z * a;
type RiverAxis = Readonly<{ a: XZ; b: XZ; index: number; line: Line }>;
type Water = Area | Line;
const channel = (f: Feature): f is Water =>
  f.kind !== "point" && (f.role === "river" || f.role === "lake" || f.role === "sea");
const road = (f: Feature): f is Line => f.kind === "line" && f.role === "road";

/** Exact crossing of two centreline chords, in metres from their starts. */
function crossing(a: XZ, b: XZ, c: XZ, d: XZ) {
  const dx = b.x - a.x, dz = b.z - a.z, ex = d.x - c.x, ez = d.z - c.z;
  const length = Math.hypot(dx, dz), bankLength = Math.hypot(ex, ez);
  const u = c.x - a.x, v = c.z - a.z, determinant = cross(dx, dz, ex, ez);
  if (Math.abs(determinant) < 1e-8) return;
  const t = cross(u, v, ex, ez) / determinant, s = cross(u, v, dx, dz) / determinant;
  if (t >= 0 && t <= 1 && s >= 0 && s <= 1)
    return { roadAt: t * length, riverAt: s * bankLength,
      riverLength: bankLength, normal: Math.abs(determinant) / (length * bankLength) };
  return;
}

/** @param at - The lane's world station, in longitudinal metres.
 * @returns The only physical sublevel interval, using the actual terrain
 * triangle cuts. A fixed sampling stride could miss a narrow split bank. */
function oneWet(at: (s: number) => XZ, length: number, read: (p: XZ) => number): Interval | undefined {
  const a = at(0), b = at(length), cuts = [0, length];
  for (const range of [[a.x, b.x], [a.z, b.z], [a.x + a.z, b.x + b.z]] as const) {
    const [start, end] = range;
    if (Math.abs(end - start) < 1e-9) continue;
    const min = Math.min(start, end), max = Math.max(start, end);
    for (let k = (Math.floor(min / PITCH) + 1) * PITCH; k < max; k += PITCH)
      cuts.push(length * (k - start) / (end - start));
  }
  cuts.sort((a, b) => a - b);
  let first: number | undefined, last: number | undefined;
  let l = 0, prior = read(a);
  for (const r of cuts) {
    if (r - l < 1e-8) continue;
    const next = read(at(r));
    if (!Number.isFinite(prior) || !Number.isFinite(next)) return;
    if (prior < 0 || next < 0) {
      if (prior < 0 && next < 0) {
        first ??= l;
        last = r;
      } else {
        const root = l - (r - l) * prior / (next - prior);
        if (prior >= 0 && last !== undefined && root > last + .001) return;
        first ??= prior < 0 ? l : root;
        last = next < 0 ? r : root;
      }
    }
    l = r;
    prior = next;
  }
  if (first !== undefined && last !== undefined && first > 0 && last < length)
    return [first, last];
  return;
}

/** @param features - Authority for hydrology, road and reservation surveys.
 * @returns A conservative single-stock-deck permit, never a new river,
 * a substitute road or an approval to grade any other part of the route.
 * Finite inland reaches only; near a bend, second channel or drawn deck,
 * absence of an automatic route does not grant permission to compromise it. */
export function ruralRiverSpan(
  points: readonly XZ[], width: number, surface: LandSurface, features: readonly Feature[],
): RuralRiverSpan | undefined {
  const radius = width / 2, toe = stockRoadSpan.bankToe;
  const scope = expand(boundsOf(points), 72);
  const water = features.filter((f): f is Water => channel(f) && touches(scope, featureBounds(f)));
  const axes: RiverAxis[] = water.flatMap(f =>
    f.kind === "line" && f.role === "river" && !f.id.startsWith("~auto:")
      ? f.points.slice(1).map((b, index) => ({ a: f.points[index]!, b, index, line: f }))
      : [],
  );
  let chosen: { axis: RiverAxis; chord: number; at: number } | undefined;
  for (const [chord, a] of points.entries()) {
    const b = points[chord + 1];
    if (!b) break;
    for (const axis of axes) {
      if (!touches(boundsOf([a, b]), boundsOf([axis.a, axis.b]))) continue;
      const hit = crossing(a, b, axis.a, axis.b);
      if (!hit) continue;
      // Near-normal wheels and dry toes on a constant-width reach. A special
      // winding or larger channel is an authored bridge, not this fallback.
      const nativeWidth = featureWidth(axis.line);
      if (chosen || nativeWidth < 12 || nativeWidth > 50 || hit.normal < .88 ||
          Math.min(hit.riverAt, hit.riverLength - hit.riverAt) < 41 + radius)
        return;
      chosen = { axis, chord, at: hit.roadAt };
    }
  }
  if (!chosen) return;
  const { chord, axis } = chosen;
  const a = points[chord]!, b = points[chord + 1]!, length = size(a, b);
  if (length >= stockRoadSpan.interval - .01) return;
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
  const at = (s: number, side = 0): XZ => ({
    x: a.x + dx * s - dz * side,
    z: a.z + dz * s + dx * side,
  });
  const another = water.filter(f => f !== axis.line);
  const neighbours = axes.filter(f => f.line === axis.line && f.index !== axis.index);
  for (let s = 0; s <= length + 1; s += 2) {
    const p = at(Math.min(s, length));
    // Distance is 1-Lipschitz; 1m of reserve is for the half-station step.
    // Reject a second stream, lake, saltwater and tight backtracking reaches
    // before allowing ANY exception to ordinary dry approach placement.
    if (another.some(f => waterDistance(p, f) < radius + 25) ||
        neighbours.some(f => segmentDistance(p, f.a, f.b) < featureWidth(f.line) / 2 + radius + 25))
      return;
  }
  // Avoid installing a second deck next to a signed crossing, even if its
  // actual endpoints and the one generated here happen to be disjoint.
  const middle = at(chosen.at);
  for (const way of features.filter((f): f is Line => road(f) && touches(expand(boundsOf([middle]), 140), featureBounds(f))))
    if (way.points.slice(1).some((q, i) => {
      const p = way.points[i]!, hit = crossing(p, q, axis.a, axis.b);
      return hit && size(middle, {
        x: p.x + (q.x - p.x) * hit.roadAt / size(p, q),
        z: p.z + (q.z - p.z) * hit.roadAt / size(p, q),
      }) < 120;
    })) return;

  const surveyed: Interval[] = [];
  for (const side of [0, -radius, radius]) {
    const lane = (s: number) => at(s, side);
    const banks = oneWet(lane, length, p => surface.wetDistance(p) + .001);
    const bed = oneWet(lane, length, surface.groundAt);
    if (!banks || !bed || Math.max(Math.abs(banks[0] - bed[0]), Math.abs(banks[1] - bed[1])) > .075 ||
        banks[1] - banks[0] < 10 || banks[1] - banks[0] > 56 ||
        banks[0] > chosen.at + 2 || banks[1] < chosen.at - 2)
      return;
    surveyed.push(banks);
  }
  const [left, right] = surveyed[0]!;
  const before = left - toe, after = right + toe;
  if (before < 6 || length - after < 6) return;
  if (surveyed.some(([l, r]) => l < before + 10 || r > after - 10)) return;
  for (const s of [before, after]) {
    const sign = s === before ? -1 : 1;
    for (const side of [-radius, 0, radius]) {
      let support = surface.groundAt(at(s, side));
      for (const run of [0, 2, 4, 6]) {
        const p = at(s + run * sign, side), y = surface.groundAt(p);
        if (surface.wetDistance(p) < 10 || y < APRON - .65 || y > APRON + 1.2 ||
            Math.abs(y - support) > .30)
          return;
        support = y;
      }
    }
  }
  return { chord, allowance: [before, after], bank: [at(left), at(right)],
    abutment: [at(before), at(after)] };
}
