import type { Feature, Paint } from "../identity";
import { type DeckStock, type Loop, type Point, at, required, up } from "../stock";

/** One modest entrance per station. 1.10 m clears both sides of the prop's
 * 1.02 m minimum opening. X limits are independent of pad radius, so the
 * end treads cut through the real faceted well instead of narrowing into it. */
export const halfEntry = 0.55;

/** Intersect an edge with a jamb at a known X. Do not evaluate a circle:
 * the manufactured shell is a sequence of chords. */
function cross(a: Point, b: Point, x: number): Point {
  return [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
}
/** Return the surviving part of an annular polygon or vertical edge.
 * An edge is clipped as an open chain; a horizontal plate is closed. */
function outside(points: Loop, side: number, x: number): Loop {
  const out: Point[] = [];
  const inside = (p: Point) => side * (p[0] - x) >= halfEntry;
  for (let i = 0; i < points.length; i++) {
    const a = required(points[i]);
    if (inside(a)) out.push(a);
    if (points.length === 2 && i === 1) break;
    const b = required(points[(i + 1) % points.length]);
    if (inside(a) !== inside(b)) out.push(cross(a, b, x + side * halfEntry));
  }
  return out;
}
/** Omit only stock in the aft opening. The lower well floor, illuminated
 * skirt and upper body all share the same jamb. Nothing remains below the
 * new contact other than the empty structural volume of the two steps. */
export class NotchedStation {
  constructor(
    private readonly k: DeckStock,
    private readonly x: number,
    private readonly z: number,
  ) {}
  private slices(points: Loop, emit: (s: Loop) => void) {
    if (!points.some((p) => p[1] < this.z - 1e-6)) {
      emit(points);
      return;
    }
    for (const side of [-1, 1]) {
      const span = outside(points, side, this.x);
      if (span.length >= 2) emit(span);
    }
  }
  ring(
    id: string,
    role: Feature,
    paint: Paint | ((i: number) => Paint),
    outer: Loop,
    inner: Loop,
    y: number,
  ) {
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length;
      this.slices(
        [required(outer[i]), required(outer[j]), required(inner[j]), required(inner[i])],
        (p) => {
          this.k.flat(id, role, typeof paint === "string" ? paint : paint(i), p, y, "both");
        },
      );
    }
  }
  wall(id: string, role: Feature, paint: Paint, loop: Loop, y0: number, y1: number) {
    const sign = Math.sign(y1 - y0);
    for (let i = 0; i < loop.length; i++) {
      this.slices([required(loop[i]), required(loop[(i + 1) % loop.length])], (p) => {
        const a = required(p[0]),
          b = required(p[1]);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) return;
        this.k.skin(
          id,
          role,
          paint,
          [sign * (b[1] - a[1]), 0, sign * (a[0] - b[0])],
          at(a, y0),
          at(b, y0),
          at(b, y1),
          at(a, y1),
          "both",
        );
      });
    }
  }
}
/** Intersect a vertical line with the aft edge of a convex capsule. */
function aft(loop: Loop, x: number) {
  let z = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const a = required(loop[i]),
      b = required(loop[(i + 1) % loop.length]);
    if (x < a[0] !== x < b[0]) z = Math.min(z, cross(a, b, x)[1]);
  }
  if (!Number.isFinite(z)) throw RangeError("Entry exceeds platform width");
  return z;
}
/** Form an integral two-tread tongue. The leading and trailing contours
 * coincide exactly with the step cut, even on a narrow pad or at a jamb.
 * Roles, supports and collision stay present at all three visual LODs. */
export function appendEntry(
  k: DeckStock,
  id: string,
  x: number,
  outer: Loop,
  skirt: Loop,
  inner: Loop,
  ledge: number,
) {
  const h = k.p.c.padLift,
    low = -k.p.c.wellDepth;
  const edge = (u: number) => {
    const a = aft(outer, u),
      b = aft(inner, u);
    return [a, (a + b) / 2, b] as const;
  };
  // Every original chord change is a construction event, never a fitted
  // spline. Merge floating-point duplicates from the two vertical axes.
  const cuts = [
    x - halfEntry,
    x + halfEntry,
    ...[...outer, ...inner].map((p) => p[0]).filter((v) => Math.abs(v - x) < halfEntry - 1e-6),
  ].sort((a, b) => a - b);
  const centre = edge(x);
  const step = (i: 0 | 1) => id + ".access." + String(i);
  for (const i of [0, 1] as const) {
    const bearing = [x, ((i + 1) * h) / 2, (centre[i] + centre[i === 0 ? 1 : 2]) / 2] as const;
    k.datum(step(i), "tread", bearing);
    k.support(step(i), bearing, 2300);
  }
  for (let j = 1; j < cuts.length; j++) {
    const a = required(cuts[j - 1]),
      b = required(cuts[j]);
    if (b - a < 1e-6) continue;
    const p = edge(a),
      q = edge(b);
    for (const i of [0, 1] as const) {
      const next = i === 0 ? 1 : 2,
        y = (next * h) / 2,
        base = (i * h) / 2,
        name = step(i);
      k.skin(
        name,
        "tread",
        "inset",
        up,
        [a, y, p[i]],
        [b, y, q[i]],
        [b, y, q[next]],
        [a, y, p[next]],
        "both",
      );
      // A pale strip is inset vertically in the riser, never laid over the
      // walking surface. Each part of the physical riser is mapped once.
      const paint = (bottom: number, top: number, lit: boolean) =>
        { k.skin(
          name + (lit ? ".guide" : ".nose"),
          lit ? "ribbon" : "riser",
          lit ? "marker" : "frame",
          [0, 0, -1],
          [a, bottom, p[i]],
          [b, bottom, q[i]],
          [b, top, q[i]],
          [a, top, p[i]],
          "both",
        ); };
      paint(base, y - 0.033, false);
      paint(y - 0.033, y - 0.016, true);
      paint(y - 0.016, y, false);
    }
  }
  // Close each cheek from the old trough profile to the new walking top.
  // The pad ledge starts before the final riser, but after the middle one.
  for (const side of [-1, 1]) {
    const u = x + side * halfEntry,
      [a, mid, b] = edge(u),
      s = aft(skirt, u);
    if (!(a < mid && mid < s && s < b)) throw RangeError("Entry too short for two treads");
    const panel = (from: number, to: number, floor: number, top: number) =>
      { k.skin(
        id + (side < 0 ? ".access.L" : ".access.R"),
        "stringer",
        "frame",
        [side, 0, 0],
        [u, floor, from],
        [u, top, from],
        [u, top, to],
        [u, floor, to],
        "both",
      ); };
    panel(a, mid, low, h / 2);
    panel(mid, s, low, h);
    panel(s, b, ledge, h);
  }
}
