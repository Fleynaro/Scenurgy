import type { Vec3 } from "@scenurgy/contracts";

/** A solid is a stack of matching closed sections. Profiles are fractions of
 * the bounding dimensions, and never depend on the room in which they appear. */
export interface Profile {
  readonly rows: readonly (readonly Vec3[])[];
  /** Circular rows can drop intermediate meridians but must keep the axes. */
  readonly round?: boolean;
  /** A curved path can drop intermediate stations, never its two ends. */
  readonly bend?: boolean;
  /** Keep two fixed bottom corners ahead of a circular arch. */ readonly crown?: boolean;
}
export type Point = readonly [number, number];
/** @param n - Count. @param callback - At a closed interval fraction, including both ends.
 * @returns n + 1 samples for a nonperiodic curve. */
export function curve<T>(n: number, callback: (t: number) => T) {
  return Array.from({ length: n + 1 }, (_, i) => callback(i / n));
}
/** Extrude an XY convex profile into depth. Keeping the frame, fabric and
 * welting distinct makes the padded insert pickable on both faces. */
export function slab(points: readonly Point[], back: number, front: number): Profile {
  return { rows: [back, front].map((z) => points.map(([x, y]): Vec3 => [x, y, z])) };
}
/** Rectangular stock at centre xyz. Width, height, depth are full spans.
 * A chamfer removes a fraction of the smaller plan dimension at each corner. */
export function block(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  chamfer = 0,
): Profile {
  const a = w / 2,
    b = d / 2,
    c = chamfer * Math.min(a, b);
  const rim: Point[] =
    c > 0
      ? [
          [-a + c, -b],
          [a - c, -b],
          [a, -b + c],
          [a, b - c],
          [a - c, b],
          [-a + c, b],
          [-a, b - c],
          [-a, -b + c],
        ]
      : [
          [-a, -b],
          [a, -b],
          [a, b],
          [-a, b],
        ];
  return {
    rows: [y - h / 2, y + h / 2].map((hh) => rim.map(([u, v]): Vec3 => [x + u, hh, z + v])),
  };
}
/** y, half-width, half-depth, centre x, centre z. Non-concentric stations
 * allow a swept sleeve or robe without a separate character or rig. */
export type Station = readonly [number, number, number, number?, number?];
/** Revolve an elliptical profile around Y. Using multiples of four retains
 * cardinal points even on the coarse ring, including ground contact centres. */
export function turned(stations: readonly Station[], n = 24): Profile {
  return {
    round: true,
    rows: stations.map(([y, a, b, x = 0, z = 0]) =>
      Array.from({ length: n }, (_, i): Vec3 => {
        const t = (2 * Math.PI * i) / n;
        return [x + a * Math.cos(t), y, z + b * Math.sin(t)];
      }),
    ),
  };
}
/** Carry a rectangular section around an elliptical arc. mode = front for
 * XY throne ribs, plan for XZ tables, end for YZ chair scrolls. The angular
 * endpoints are authored in radians; the two fractional radii preserve the
 * opening rather than closing it with a chord. */
export function arc(
  mode: "front" | "plan" | "end",
  origin: Point,
  radii: Point,
  span: Point,
  inner: number,
  lo: number,
  hi: number,
  n = 24,
): Profile {
  return {
    bend: true,
    rows: curve(n, (t) => {
      const angle = span[0] + (span[1] - span[0]) * t;
      const project = (r: number, h: number): Vec3 => {
        const u = origin[0] + radii[0] * r * Math.cos(angle),
          v = origin[1] + radii[1] * r * Math.sin(angle);
        return mode === "front" ? [u, v, h] : mode === "plan" ? [u, h, v] : [h, v, u];
      };
      return [project(inner, lo), project(1, lo), project(1, hi), project(inner, hi)];
    }),
  };
}
/** Map a design from one local frame to another before measuring stock. */
export function mapProfile(p: Profile, f: (v: Vec3) => Vec3): Profile {
  return { ...p, rows: p.rows.map((row) => row.map(f)) };
}
/** A front-facing circular disk, extruded from z0 to z1. */
export function medallion(
  x: number,
  y: number,
  rx: number,
  ry: number,
  z0: number,
  z1: number,
  segments = 24,
): Profile {
  return mapProfile(
    turned(
      [
        [z0, rx, ry],
        [z1, rx, ry],
      ],
      segments,
    ),
    ([a, b, c]) => [a + x, c + y, b],
  );
}
