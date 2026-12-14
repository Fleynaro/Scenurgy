import { applyPose, rotateVector, type GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Section, V } from "./section";

type Profile = Extract<GalleryGeometryQuality, "high" | "ultra">;
type Emit = (point: V, normal: V) => number;
const circle = 2 * Math.PI;

/** @param s - One original shop section. @param role - Why it was installed.
 * @param tier - Accepted close inspection profile.
 * @returns One shared cutting schedule for the meter and the solid cutter.
 * A buried end of a rail cannot usefully expose a rounded shoulder; a rim,
 * machined collar, plinth or seat can. Water must meet the entire liner. */
function tooling(s: Section, role: string, tier: Profile) {
  const fine = tier === "ultra";
  const gauge = Math.min(s.rx, s.rz) * Math.min(1, s.taper);
  const round = s.round;
  const sides = round
    ? s.rx >= 0.15
      ? fine
        ? 96
        : 64
      : s.rx >= 0.021
        ? fine
          ? 28
          : 20
        : fine
          ? 16
          : 12
    : fine
      ? 24
      : 16;
  const plain =
    role === "pool" ||
    role === "strand" ||
    role === "cable" ||
    role === "marking" ||
    role === "tick" ||
    role === "inlay" ||
    (round && (role === "rung" || role === "brace" || role === "support"));
  // Limit both sides of a thin annulus together so the cap retains a
  // positive-width landing. For milled stock leave a convex corner radius.
  const reach = role === "hoop" ? 0.49 : role === "rim" ? 0.38 : 0.23;
  const depth = Math.min((1 - s.bore) * gauge * (round ? reach : 0.125), s.length * reach, 0.026);
  const steps = plain || depth < 0.0004 ? 0 : fine ? (s.bore || gauge > 0.05 ? 3 : 2) : 1;
  return { sides, steps, depth };
}

/** @param v - Nonzero direction. @returns A unit direction. */
function unit(v: V): V {
  const length = Math.hypot(...v);
  if (!(length > 1e-10)) throw Error("Invalid fixture tangent");
  return [v[0] / length, v[1] / length, v[2] / length];
}
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const delta = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const sum = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const times = (a: V, w: number): V => [a[0] * w, a[1] * w, a[2] * w];

/** @param length - Authored centreline station count. @param role - Liquid
 * arcs use extra stations; the sharp turns and knots of a net do not move.
 * @param tier - Accepted detail. */
function strandCut(length: number, role: string, tier: Profile) {
  const refine = tier === "ultra" && role === "stream" && length > 2;
  return { sides: tier === "ultra" ? 18 : 14, refine, count: refine ? 2 * length - 1 : length };
}
/** @param s - Stock or first of the old overlapping chords.
 * @param role - Section function. @param path - Unmodified centre line.
 * @param tier - Candidate inspection budget. @returns Exact submitted triangles. */
export function profileCost(
  s: Section,
  role: string,
  path: readonly V[] | undefined,
  tier: Profile,
) {
  if (path) {
    const { count, sides } = strandCut(path.length, role, tier);
    return count * 2 * sides;
  }
  const { steps, sides } = tooling(s, role, tier);
  return 4 * (steps + 1) * sides * (s.bore ? 2 : 1);
}

/** Join increasing-angle rings along the axis. Inner surfaces face into the
 * opening. Never put a centre fan across the throat of a hoop. */
function strip(out: number[], a: number, b: number, n: number, reverse = false) {
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (reverse) out.push(a + i, b + j, b + i, a + i, a + j, b + j);
    else out.push(a + i, b + i, b + j, a + i, b + j, a + j);
  }
}
function cap(out: number[], centre: number, first: number, n: number, top: boolean) {
  for (let i = 0; i < n; i++) {
    const a = first + i,
      b = first + ((i + 1) % n);
    out.push(centre, top ? b : a, top ? a : b);
  }
}

/** Interpolate the jet halfway between solved stations. Use the second
 * difference of a quadratic, bounded by the surveyed apex so a new sample
 * cannot expand the conservative frame. All outlet/landing points survive. */
function stations(path: readonly V[]) {
  const points: V[] = [];
  for (const [i, a] of path.entries()) {
    points.push(a);
    const b = path[i + 1],
      c = path[i - 1] ?? path[i + 2];
    if (!b || !c) continue;
    // Do not change either of the surveyed end normals.
    if (i === 0 || i === path.length - 2) {
      points.push(times(sum(a, b), 0.5));
      continue;
    }
    const ay = a[1],
      by = b[1];
    const height = (ay + by) / 2 - (c[1] - 2 * ay + by) / 8;
    points.push([(a[0] + b[0]) / 2, Math.min(height, Math.max(ay, by)), (a[2] + b[2]) / 2]);
  }
  return points;
}
/** One continuous tube, two end caps. Parallel transport avoids the
 * inside-out stripe when a jet passes through a vertical tangent. The
 * input path is explicit: never weld coincident but distinct net cords. */
function sweep(
  path: readonly V[],
  role: string,
  r: number,
  tier: Profile,
  vertex: Emit,
  out: number[],
) {
  const { sides, refine } = strandCut(path.length, role, tier);
  const points = refine ? stations(path) : path;
  // At a bend, a ring perpendicular to the bisector projects r sin(φ/2)
  // down the adjoining chords. Bound it by both the authored overlap and
  // the shorter spacing. An unusually thick, tall jet over a tiny basin
  // otherwise folds over itself at the apex. Use ONE width along a cord
  // so a sharply changing local radius cannot invert its neighbouring faces.
  const overlap = 0.5 * r;
  for (const [i, p] of points.entries()) {
    const a = points[i - 1],
      b = points[i + 1];
    if (!a || !b) continue;
    const u = delta(p, a),
      v = delta(b, p);
    const sinHalf = Math.sqrt(Math.max(0, 0.5 * (1 - dot(unit(u), unit(v)))));
    if (sinHalf > 0)
      r = Math.min(
        r,
        Math.min(overlap, 0.21 * Math.hypot(...u), 0.21 * Math.hypot(...v)) / sinHalf,
      );
  }
  let last: V | undefined,
    side: V = [1, 0, 0],
    previous = 0;
  for (const [i, p] of points.entries()) {
    const a = points[i - 1],
      b = points[i + 1];
    const incoming = a && unit(delta(p, a)),
      outgoing = b && unit(delta(b, p));
    const axis = incoming && outgoing ? unit(sum(incoming, outgoing)) : (incoming ?? outgoing);
    if (!axis) throw Error("Missing strand tangent");
    if (last) {
      // Shortest rotation from previous tangent to this tangent on a
      // vector perpendicular to the first (no frame-dependent twist).
      side = unit(delta(side, times(sum(last, axis), dot(side, axis) / (1 + dot(last, axis)))));
    } else side = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const around = cross(side, axis);
    const end = !a || !b;
    const pole = end ? vertex(p, b ? times(axis, -1) : axis) : 0;
    let first = 0;
    const angle = (j: number) => (circle * j) / sides;
    for (let j = 0; j < sides; j++) {
      const v = sum(times(side, Math.cos(angle(j))), times(around, Math.sin(angle(j))));
      const id = vertex(sum(p, times(v, r)), v);
      if (j === 0) first = id;
    }
    if (last) strip(out, previous, first, sides);
    if (end) {
      const normal = b ? times(axis, -1) : axis;
      for (let j = 0; j < sides; j++) {
        const v = sum(times(side, Math.cos(angle(j))), times(around, Math.sin(angle(j))));
        vertex(sum(p, times(v, r)), normal);
      }
      cap(out, pole, first + sides, sides, !b);
    }
    previous = first;
    last = axis;
  }
}

/** @param s - Original measured stock frame, radii, taper and bore.
 * @param role - Installed use. @param path - Optional exact cord stations.
 * @param tier - Measured close-up profile. @param vertex - Batch-local writer.
 * @param out - Same stock index stream, within the original optical range.
 * Only mill inwards. Preserve the flat bearing face and normal seams even
 * on tapered stock. Opposite ends share dimensions, not world orientation. */
export function inspectSection(
  s: Section,
  role: string,
  path: readonly V[] | undefined,
  tier: Profile,
  vertex: Emit,
  out: number[],
) {
  if (path) {
    sweep(path, role, s.rx, tier, vertex, out);
    return;
  }
  const { rx, rz, round, taper, length, bore, frame } = s;
  const { sides: n, steps, depth } = tooling(s, role, tier);
  const corner = 0.15 * Math.min(rx, rz);
  // A rail corner uses a circular return tangent to the two flat faces.
  // Store each normal once per station; no visible hard bands on the arc.
  const profile = Array.from({ length: n }, (_, i) => {
    const k = Math.floor(i / (n / 4));
    const phi = round ? (circle * i) / n : (circle * (k + (i % (n / 4)) / (n / 4 - 1))) / 4;
    const nx = Math.cos(phi),
      nz = Math.sin(phi);
    const x = round ? rx * nx : (k === 0 || k === 3 ? 1 : -1) * (rx - corner) + nx * corner;
    const z = round ? rz * nz : (k < 2 ? 1 : -1) * (rz - corner) + nz * corner;
    return { nx, nz, x, z };
  });
  // In a section normal to a rim the tangent points lie equal distances
  // along the two meeting faces. Use their ACTUAL included angle: a
  // shallow flared dish can have an almost horizontal side. Pretending
  // that corner is square can turn the top lip inside out.
  function ring(top: boolean, inside: boolean, t: number, flat = false) {
    const end = top ? 1 : -1,
      sense = inside ? -1 : 1;
    const capHeight = end * length * 0.5;
    const base = inside ? bore : 1;
    const slope = ((taper - 1) * base) / length;
    let first = 0;
    for (const [i, { x, z, nx, nz }] of profile.entries()) {
      const growth = sense * slope * (nx * x + nz * z);
      const wall = -Math.atan(growth);
      const arc = end * Math.PI * 0.5 - wall;
      const theta = wall + arc * t;
      const radius = steps ? depth / Math.tan(Math.abs(arc) * 0.5) : 0;
      const c = Math.cos(theta),
        sn = Math.sin(theta);
      const dy = radius * (sn - end);
      const inset = steps ? sense * (growth * dy + depth - radius * c) : 0;
      const size = base * (top ? taper : 1) + slope * dy;
      const p = applyPose([x * size - inset * nx, capHeight + dy, z * size - inset * nz], frame);
      const normal: V = flat ? [0, end, 0] : [sense * c * nx, sn, sense * c * nz];
      const index = vertex(p, rotateVector(normal, frame.rotation));
      if (!i) first = index;
    }
    return first;
  }
  function skin(inside: boolean) {
    let first = 0,
      prev = 0;
    for (const top of [false, true]) {
      for (let i = 0; i <= steps; i++) {
        const a = steps ? (top ? i : steps - i) / steps : 0;
        const id = ring(top, inside, a);
        if (!i && !top) first = id;
        else strip(out, prev, id, n, inside);
        prev = id;
      }
    }
    return [first, prev] as const;
  }
  const outer = skin(false);
  const inner = bore ? skin(true) : undefined;
  for (const top of [false, true]) {
    const end = top ? 1 : 0;
    // A sharp edge needs a separate normal on the cap. Rounded returns
    // are tangent to the cap and share the complete ring, including normals.
    const a = steps ? outer[end] : ring(top, false, 0, true);
    if (inner) {
      const b = steps ? inner[end] : ring(top, true, 0, true);
      strip(out, a, b, n, !top);
    } else {
      const sign = top ? 1 : -1;
      cap(
        out,
        vertex(
          applyPose([0, sign * 0.5 * length, 0], frame),
          rotateVector([0, sign, 0], frame.rotation),
        ),
        a,
        n,
        top,
      );
    }
  }
}
