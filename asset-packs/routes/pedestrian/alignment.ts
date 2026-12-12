import {
  checkJoin,
  checkPath,
  cross,
  joinTolerance,
  offset,
  routeFrame,
  routePort,
  sub,
} from "../core/index";
import type { Point, RoutePath, RoutePort } from "../core/index";
import { pedestrianValues } from "./controls";
import type { PedestrianValues } from "./controls";

/** Position in the host's local, right-handed metre frame. Connection
 * witnesses are data, never a concrete road or terrain provider. */
export interface PedestrianPlacement {
  /** Explicit centre at the start of the clear passage. */
  readonly origin?: Point;
  /** Initial azimuth in degrees from +Z towards +X. */
  readonly heading?: number;
  /** If supplied, its outward frame sets omitted origin, width and heading. */
  readonly from?: RoutePort;
  /** A second exact constraint, not an instruction to warp a completed mesh. */
  readonly to?: RoutePort;
  /** Absolute Y samples at equally spaced fractions 0..1 of the LEFT toe.
   * The toe is the outside edge of a non-zero shoulder. */
  readonly leftGround?: readonly number[];
  /** Independently sampled RIGHT toe, same units. */
  readonly rightGround?: readonly number[];
}

/** Cross-section sites are physical stations, independent of triangulation. */
export interface PedestrianSection {
  /** Fraction of the entire horizontal run. */
  readonly t: number;
  /** Actual clear-width nodes, ordered from left to right in travel direction. */
  readonly deck: readonly Point[];
  /** Below both edge profiles, shared even across vertical jumps. */
  readonly underside: number;
  /** Clear width after local path-edge noise. */
  readonly width: number;
  /** Outer boundaries before and after the verge, respectively. */
  readonly left: Side;
  /** Descents keep the same right axis as ascents. */
  readonly right: Side;
}
/** One cross-section, from clear walking lane to terrain. */
export interface Side {
  /** At deck height, just outside the curb. */
  readonly foot: Point;
  /** Toe tied to the ground profile or the edge itself without a shoulder. */
  readonly toe: Point;
}
/** Smallest sweep interval with no jump in height. */
export interface Course {
  /** Immutable geometric address; a missing paver won't shift another. */
  readonly index: number;
  /** Every course in a long landing belongs to that same surface. */
  readonly part: string;
  /** Beginning of this interval. */
  readonly a: PedestrianSection;
  /** End at the same level, or following the continuous ramp curve. */
  readonly b: PedestrianSection;
  /** Zero on a continuous path, otherwise number of risers behind us. */
  readonly level: number;
}

/** @param seed - Variation address. @param index - Construction occurrence.
 * @param stream - Independent detail channel. @returns Repeatable [0,1).
 * An integer avalanche allows omitting any LOD layer without changing the
 * later units. Constants are the 32-bit MurmurHash3 fmix finalizer. */
export function random(seed: number, index: number, stream: number): number {
  let h = seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(stream + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** @param a - First value. @param b - Last value. @param t - Unit fraction.
 * @returns Affine interpolation, preserving both supplied endpoints exactly. */
export const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;
/** @param p - Sample on the path. @param y - Absolute height in metres.
 * @returns Plumb projection: a riser must not shift horizontally with grade. */
export const atY = (p: Point, y: number): Point => [p[0], y, p[2]];

/** @param v - Admitted recipe. @returns Absolute stationary intervals in
 * horizontal metres. Count risers, NOT treads: two aprons bookend N−1
 * internal spaces. Any passage surplus goes into both aprons for one step. */
function flights(v: PedestrianValues) {
  const { length, steps, flight, landing, apron, rise } = v;
  if (!steps) return [{ start: 0, end: length, level: 0, part: "pavement" }];
  const height = Math.abs(rise / steps);
  if (height < 0.04 - 1e-9 || height > 0.28 + 1e-9)
    throw new RangeError("Use a riser height of 0.04–0.28 m");
  if (v.bank || v.endBank)
    throw new RangeError("Fit a crossfall transition before level stair treads");
  if (v.crown || v.rut || v.relief || v.wander)
    throw new RangeError("Use level, regular treads: zero crown, ruts, relief and wander");
  const rests = Math.floor((steps - 1) / flight),
    ordinary = steps - 1 - rests;
  const free = length - rests * landing - 2 * apron;
  if (free < -1e-9 || (ordinary > 0 && free <= 0))
    throw new RangeError("Aprons and landings exceed the stair run");
  const going = ordinary ? free / ordinary : 0;
  let end = ordinary ? apron : length / 2;
  const runs = [{ start: 0, end, level: 0, part: "landing.0" }];
  for (let level = 1; level < steps; level++) {
    const start = end,
      rest = level % flight === 0;
    end += rest ? landing : going;
    runs.push({ start, end, level, part: (rest ? "landing." : "tread.") + String(level) });
  }
  runs.push({ start: end, end: length, level: steps, part: "landing." + String(steps) });
  return runs;
}

/** @param y - Absolute toe samples. @param width - Shoulder width.
 * @returns After strict input checking; isolated ground cannot pull on a curb. */
function checkGround(y: readonly number[] | undefined, width: number) {
  if (
    y !== undefined &&
    (!width ||
      !Array.isArray(y) ||
      y.length < 2 ||
      y.length > 129 ||
      Array.from(y).some((h) => typeof h !== "number" || !Number.isFinite(h) || Math.abs(h) > 500))
  )
    throw new RangeError("Ground needs a shoulder and 2–129 finite local heights");
}
/** @param samples - Absolute outer heights. @param t - Arc fraction.
 * @param fallback - Relative tie already added to this deck.
 * @returns The same toe height on either side of a riser if surveyed. */
function ground(samples: readonly number[] | undefined, t: number, fallback: number) {
  if (!samples) return fallback;
  const u = t * (samples.length - 1),
    i = Math.min(samples.length - 2, Math.floor(u));
  return mix(samples[i] ?? NaN, samples[i + 1] ?? NaN, u - i);
}
/** @param v - Fully resolved dimensions. @param p - Optional placement.
 * @param path - Shared analytic centreline. @param t - Global arc fraction.
 * @param level - Count of completed steps. @param index - Course joint address.
 * @returns A watertight profile in absolute local metres. */
function section(
  v: PedestrianValues,
  p: PedestrianPlacement,
  path: RoutePath,
  t: number,
  level: number,
  index: number,
): PedestrianSection {
  // A cubic blend has zero width derivative at either socket. The control
  // envelope decays over one metre, forcing millimetric wear and rut profiles
  // back to a straight line even when a path enters an unrelated sidewalk.
  const smooth = t * t * (3 - 2 * t);
  // The shared road frame rolls about the true pitched tangent. Raising
  // Y alone would miss both physical sidewalk corners on a pitched curve.
  const frame = routeFrame({ ...path, bank: mix(v.bank, v.endBank, smooth) }, t);
  const fade = Math.min(1, v.length * t, v.length * (1 - t));
  const y = v.steps ? (path.origin?.[1] ?? 0) + v.rise * (level / v.steps) : frame.center[1];
  const width = mix(v.width, v.endWidth, smooth);
  const edge = (sign: -1 | 1) =>
    sign * width * (0.5 + v.wander * fade * (random(v.seed, index, sign + 2) - 0.5));
  const left = edge(-1),
    right = edge(1);
  const slices = v.rut || v.relief ? 8 : v.crown ? 4 : 2;
  const deck = Array.from({ length: slices + 1 }, (_, j) => {
    const f = j / slices,
      x = 2 * f - 1;
    // A centred parabola and two compact triangular channels. At x=±1/2
    // the channel reaches full depth, but at the sides it is exactly zero.
    const mm =
      v.crown * (1 - x * x) -
      v.rut * Math.max(0, 1 - 4 * Math.abs(Math.abs(x) - 0.5)) +
      v.relief * (random(v.seed, index, 10 + j) * 2 - 1);
    const lateral = mix(left, right, f);
    return atY(offset(frame, lateral), y + lateral * frame.right[1] + (fade * mm) / 1000);
  });
  const side = (sign: -1 | 1): Side => {
    const west = sign < 0,
      lane = west ? left : right;
    const x = lane + sign * (west ? v.leftCurb : v.rightCurb);
    const shoulder = west ? v.leftShoulder : v.rightShoulder;
    const edgeY = (west ? deck[0] : deck.at(-1))?.[1] ?? NaN;
    const foot = atY(offset(frame, x), edgeY + (x - lane) * frame.right[1]);
    const elevation = ground(
      west ? p.leftGround : p.rightGround,
      t,
      edgeY + (west ? v.leftTie : v.rightTie),
    );
    if (shoulder && Math.abs(elevation - edgeY) > 3)
      throw new RangeError("Terrain exceeds 3 m toe tie, use a retaining span");
    return { foot, toe: shoulder ? atY(offset(frame, x + sign * shoulder), elevation) : foot };
  };
  const l = side(-1),
    r = side(1);
  return {
    t,
    width: right - left,
    deck,
    left: l,
    right: r,
    underside:
      Math.min(l.toe[1], r.toe[1], l.foot[1], r.foot[1], ...deck.map((q) => q[1])) - v.depth,
  };
}

/**
 * @param a - Leading transverse nodes. @param b - Trailing transverse nodes.
 * @param v - Width of optional edge bands.
 * @returns After both sides of every actual Float32 diagonal pass the
 * projection test. A rapid roll reversal can turn one outer lane into a
 * vertical face even with zero centreline grade. Check unit rise/run using
 * the normal to the two support triangles, not merely an average bank.
 */
function verifyCrossfall(a: PedestrianSection, b: PedestrianSection, v: PedestrianValues) {
  const line = (s: PedestrianSection) => {
    const pts = [...s.deck];
    if (v.leftCurb) pts.unshift(s.left.foot);
    if (v.leftShoulder) pts.unshift(s.left.toe);
    if (v.rightCurb) pts.push(s.right.foot);
    if (v.rightShoulder) pts.push(s.right.toe);
    return pts.map((p): Point => [Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])]);
  };
  const front = line(a),
    back = line(b);
  const start = Number(v.leftCurb !== 0) + Number(v.leftShoulder !== 0);
  for (let j = 0; j < front.length - 1; j++) {
    const p = front[j],
      q = back[j],
      r = back[j + 1],
      s = front[j + 1];
    if (!p || !q || !r || !s) throw new Error("Missing crossfall section");
    for (const normal of [cross(sub(q, p), sub(r, p)), cross(sub(r, p), sub(s, p))]) {
      if (!(normal[1] > 0)) throw new RangeError("Folded crossfall: lengthen the adapter");
      // A verge may descend steeply to the ground outside the walking
      // clearance. The 60% limit concerns the clear strip only.
      if (
        j >= start &&
        j < start + a.deck.length - 1 &&
        Math.hypot(normal[0], normal[2]) > 0.6 * normal[1]
      )
        throw new RangeError("Crossfall pushes a walking face beyond 60% grade");
    }
  }
}

/** @param path - Shared axis. @param half - Maximum clear half width.
 * @param run - Horizontal arc length of one step.
 * @returns Chord of the inside stringer. A centreline-only bound is unsafe
 * on a winding flight. sin(x)/x also tends to 1 for straight approaches. */
function shortGoing(path: RoutePath, half: number, run: number): number {
  const rate = (Math.abs(path.bend ?? 0) * Math.PI) / (180 * path.length);
  const theta = rate * run;
  return rate === 0 ? run : 2 * (1 / rate - half) * Math.sin(theta / 2);
}
/** @param from - Adjacent outward socket. @param current - Our outward socket.
 * @returns Throws on the first mismatched physical requirement. */
function requireMate(from: RoutePort | undefined, current: RoutePort) {
  if (from) {
    const verdict = checkJoin(from, current);
    if (!verdict.ok) throw new RangeError("Footpath socket: " + verdict.reason);
  }
}
/** @param s - A finished open end. @param port - Outward walking socket.
 * @returns After comparing every actual single-precision deck knot, not
 * only the centreline and nominal dimensions, to its mating plane. */
function verifyEnd(s: PedestrianSection, port: RoutePort) {
  for (const [i, q] of s.deck.entries()) {
    const x = (i / (s.deck.length - 1) - 0.5) * port.width * (s.t === 0 ? -1 : 1);
    const packed: Point = [Math.fround(q[0]), Math.fround(q[1]), Math.fround(q[2])];
    if (!(Math.hypot(...sub(packed, offset(port, x))) <= joinTolerance))
      throw new RangeError("Rebase the footpath: packed walk edge outside socket tolerance");
  }
}

/**
 * @param input - Independent design controls; omitted dimensions resolve from sockets first.
 * @param placement - Optional adjacent witnesses and toe survey in the same local frame.
 * @returns Layout and ordered physical course intervals. All refusal paths are
 * explicit, before allocating masonry or touching any caller-owned state.
 */
export function planPedestrian(
  input: Partial<PedestrianValues> = {},
  placement: PedestrianPlacement = {},
) {
  const { from, to } = placement;
  const v = pedestrianValues({
    ...(from ? { width: from.width } : {}),
    ...(to ? { endWidth: to.width } : {}),
    ...input,
  });
  checkGround(placement.leftGround, v.leftShoulder);
  checkGround(placement.rightGround, v.rightShoulder);
  const origin = placement.origin ?? from?.center ?? [0, 0, 0];
  if (origin.some((n) => Math.abs(n) > 500))
    throw new RangeError("Rebase to a local pedestrian origin within 500 m");
  const heading =
    placement.heading ??
    (from ? (Math.atan2(from.forward[0], from.forward[2]) * 180) / Math.PI : 0);
  const path: RoutePath = {
    origin,
    heading,
    length: v.length,
    bend: v.bend,
    rise: v.rise,
    easing: v.steps ? 1 : v.easing,
  };
  const half = (Math.max(v.width, v.endWidth) * (1 + v.wander)) / 2;
  const margin = Math.max(v.leftCurb + v.leftShoulder, v.rightCurb + v.rightShoulder);
  const valid = checkPath(path, half + margin);
  if (!valid.ok) throw new RangeError(valid.reason);
  // The maximum derivative of cubic smoothstep is 1.5. Offsetting a curve
  // contracts travel at the inside edge by 1 − width/(2·radius).
  const factor = 1 - (half * Math.abs(v.bend) * Math.PI) / (180 * v.length);
  if (!v.steps && Math.abs(v.rise) * (1 + 0.5 * v.easing) > 0.6 * v.length * factor)
    throw new RangeError("Inside grade exceeds 60%; increase run or fit stairs");
  const ports = [
    routePort({ ...path, bank: v.bank }, "start", v.width, "walk"),
    routePort({ ...path, bank: v.endBank }, "end", v.endWidth, "walk"),
  ] as const;
  requireMate(from, ports[0]);
  requireMate(to, ports[1]);
  const rows: Course[] = [];
  for (const run of flights(v)) {
    const length = run.end - run.start;
    if (run.part.startsWith("tread.") && shortGoing(path, half, length) < v.minGoing - 1e-9)
      throw new RangeError("Inner tread below minimum going");
    // A course never spans more than four degrees. Even a very long paving
    // unit therefore cannot cut across the inside of a tight circular arc.
    const count = Math.max(
      1,
      Math.round(length / v.course),
      Math.ceil((Math.abs(v.bend) * length) / (4 * v.length)),
      Math.ceil(Math.abs(v.endBank - v.bank) / 2), // at least one station interval per two degrees of net roll
      v.steps ? 1 : 2,
    );
    for (let j = 0; j < count; j++) {
      const index = rows.length,
        prev = rows.at(-1);
      const t = (k: number) => mix(run.start, run.end, k / count) / v.length;
      let a = prev && j > 0 ? prev.b : section(v, placement, path, t(j), run.level, index);
      if (prev && j === 0) {
        // Either approach may be lower. Use the same soffit on both sides
        // to avoid transverse cracks beneath an ascending or descending step.
        const underside = Math.min(prev.b.underside, a.underside);
        a = { ...a, underside };
        rows[index - 1] = { ...prev, b: { ...prev.b, underside } };
      }
      const b = section(v, placement, path, t(j + 1), run.level, index + 1);
      if (v.bank || v.endBank) verifyCrossfall(a, b, v);
      rows.push({ index, a, b, part: run.part, level: run.level });
    }
  }
  const first = rows[0],
    last = rows.at(-1);
  if (!first || !last) throw new RangeError("Empty walking surface");
  verifyEnd(first.a, ports[0]);
  verifyEnd(last.b, ports[1]);
  // The geometric multiplicity is bounded before allocating a single brick.
  // The remainder of the 8,192 SDK records covers the lane, slots and trim.
  const units = v.tiled
    ? rows.reduce(
        (n, r) => n + 1 + Math.max(1, Math.round((r.a.width + r.b.width) / (2 * v.block))),
        0,
      )
    : 0;
  if (rows.length > 512 || units + Math.ceil(v.aggregate * v.length) > 2400)
    throw new RangeError("Pedestrian detail budget exceeded; split the span or enlarge units");
  return { values: v, path, ports, rows };
}
export type PedestrianPlan = ReturnType<typeof planPedestrian>;
