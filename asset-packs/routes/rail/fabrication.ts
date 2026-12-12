import { cross, offset, shift, sub } from "../core/index.js";
import type { Point, RouteFrame } from "../core/index.js";
import type { RouteSkin } from "../core/skin.js";
import { lateral } from "./plan";
import type { RailPlan, RailRun } from "./plan";

/** An exclusion strip is expressed in the through track's frame. A positive
 * batter expands it below the flat ballast shelf; this clips both toe and
 * shelf correctly, unlike an arbitrary whole-sleeper cutoff. */
interface Strip {
  /** Signed centre and half span in the transverse axis. */
  readonly x: number;
  readonly half: number;
  /** Horizontal expansion per metre below the shelf. */
  readonly batter?: number;
}
/** The same clipping routine is used by optical and collision faces. */
type Output = "solid" | "contact" | "visual";
/** @param plan - Canonical pose. @param run - Stroke being built. @returns
 * The precise forbidden strips, independent of the paint and chosen LOD. */
export function reservations(plan: RailPlan, run: RailRun) {
  const { p, d } = plan;
  const bed = run.yieldTo.map((x) => ({ x, half: d.shelf, batter: p.batter / p.bedDepth }));
  const ties = run.yieldTo.map((x) => ({ x, half: d.tieHalf + 0.002 }));
  const rails = run.yieldTo.flatMap((c) =>
    [-1, 1].map((s) => ({ x: c + s * d.railCenter, half: p.headWidth / 2 + p.flangeway })),
  );
  return { bed, ties, rails };
}
/** @param polygon - One convex oriented face. @param distance - Affine
 * inside distance. @returns The retained half, preserving winding. When
 * only one corner survives, compute both intersections on the original
 * edges; projecting the closest vertex instead would move a switch toe. */
export function clip(polygon: Point[], distance: (v: Point) => number) {
  let a = polygon.at(-1);
  if (!a) return [];
  const result: Point[] = [];
  let da = distance(a);
  for (const b of polygon) {
    const db = distance(b);
    if (da < 0 !== db < 0) result.push(shift(a, sub(b, a), da / (da - db)));
    if (db >= 0) result.push(b);
    a = b;
    da = db;
  }
  return result;
}
/** @param v - XYZ metre point. @returns The actual precision presented to
 * GPU and collision consumers, so a slit clipped to zero owns no triangle. */
const f32 = (v: Point): Point => [Math.fround(v[0]), Math.fround(v[1]), Math.fround(v[2])];
/** Sweep writer for horizontal bands. This owns only rail-specific cuts;
 * the core supplies all path fitting, part mapping, sealing and budgets. */
export class Formation {
  /** @param skin - Core batch writer. @param plan - One admitted section.
   * @param cuts - Reserved intervals for this set of surfaces. */
  constructor(
    readonly skin: RouteSkin,
    readonly plan: RailPlan,
    readonly cuts: readonly Strip[],
  ) {}
  /** @param id - Stable local name. @param paint - Palette entry.
   * @param points - One convex exterior face, CCW. @param output - Optical,
   * conservative physical proxy or both. A through rail owns the entire
   * crossing patch; a secondary head yields the specified flangeway. */
  face(id: string, paint: string, points: Point[], output: Output) {
    const { base, d } = this.plan;
    let fragments = [points];
    for (const cut of this.cuts) {
      const remaining: Point[][] = [];
      for (const fragment of fragments) {
        // The two retained half-planes are disjoint. Unlike clipping against
        // one edge, this works even when a long face crosses BOTH edges.
        for (const sign of [-1, 1]) {
          const polygon = clip(
            fragment,
            (v) =>
              sign * (lateral(base, v) - cut.x) -
              cut.half +
              (cut.batter ?? 0) * (v[1] - base.center[1] + d.height),
          );
          if (polygon.length >= 3) remaining.push(polygon);
        }
      }
      fragments = remaining;
      if (!fragments.length) return;
    }
    for (const fragment of fragments) {
      const a = fragment[0];
      if (!a) continue;
      for (let i = 2; i < fragment.length; i++) {
        const b = fragment[i - 1],
          c = fragment[i];
        if (!b || !c) continue;
        if (this.cuts.length) {
          const A = f32(a);
          if (Math.hypot(...cross(sub(f32(b), A), sub(f32(c), A))) <= 1e-12) continue;
        }
        if (output === "contact") this.skin.contactTri(a, b, c);
        else this.skin.tri(id, paint, a, b, c, output === "solid");
      }
    }
  }
  /** @param name - Persistent component address. @param paint - Visual stock.
   * @param a - Start section. @param b - End section. @param x - Centre offset.
   * @param lower - Bottom half-width and height. @param upper - Top equivalents.
   * @param output - Which stream to write. @param flags - Only close exposed
   * ends and shoulders. Adjacent bands of an I-beam share their exact edges. */
  band(
    name: string,
    paint: string,
    a: RouteFrame,
    b: RouteFrame,
    x: number,
    lower: readonly [number, number],
    upper: readonly [number, number],
    output: Output,
    flags: {
      start?: boolean;
      end?: boolean;
      floor?: boolean;
      top?: boolean;
      topOnly?: boolean;
    } = {},
  ) {
    const [lo, y] = lower,
      [hi, h] = upper;
    const A = offset(a, x - lo, y),
      B = offset(b, x - lo, y),
      C = offset(b, x + lo, y),
      D = offset(a, x + lo, y);
    const E = offset(a, x - hi, h),
      F = offset(b, x - hi, h),
      G = offset(b, x + hi, h),
      H = offset(a, x + hi, h);
    if (flags.top) this.face(name, paint, [E, F, G, H], output);
    if (flags.topOnly) return;
    if (flags.floor) this.face(name, paint, [A, D, C, B], output);
    this.face(name, paint, [A, B, F, E], output);
    this.face(name, paint, [D, H, G, C], output);
    if (flags.start) this.face(name, paint, [A, E, H, D], output);
    if (flags.end) this.face(name, paint, [B, C, G, F], output);
  }
}
