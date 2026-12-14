import { curveSamples } from "../../fabrication/curves";
import type { Aircraft, Paint, Pen, V } from "../mesh";
import { stations } from "./profile";

/** The side opening belt spans -27° below horizontal to 48.6° above.
 * This leaves continuous lands for belly graphics and the roof on both
 * one- and two-storey barrels. Units are quarter turns about local Z. */
export const sill = -0.3,
  crown = 0.54;
export type Side = -1 | 1;
/** @param start - Lower endpoint. @param end - Upper endpoint.
 * @param u - Fraction along the interval. @returns Interpolated scalar. */
export const mix = (start: number, end: number, u: number) => start + (end - start) * u;
/** @param m - Requested mesh. @param near - Near subdivisions.
 * @param medium - Medium subdivisions. @param far - Distant subdivisions.
 * @returns The active count, without generating a finer mesh first. */
export const lod = (m: Pen, near: number, medium: number, far: number) =>
  m.level === 0 ? near : m.level === 1 ? medium : far;
/** @param a - Current layout. @param side - Mirrored half.
 * @param t - Station along the centreline. @param q - Quarter turns.
 * @param lift - Fractional radial offset for raised trim or recessed glass.
 * @returns Metres on the Lamé section. Divide a circular ray by its
 * L^n norm, yielding |x/rx|^n+|y/ry|^n=1. n=2 is an exact ellipse.
 * The upper value of 5 straightens the flanks but keeps a rounded chine. */
export function point(a: Aircraft, side: Side, t: number, q: number, lift = 0): V {
  const d = a.d.section(t),
    angle = (q * Math.PI) / 2,
    c = Math.cos(angle),
    s = Math.sin(angle),
    n = 2 + 0.03 * a.p.bodySquareness;
  const r = (1 + lift) / (Math.abs(c) ** n + Math.abs(s) ** n) ** (1 / n);
  return [side * d.rx * r * c, d.y + d.ry * r * s, a.d.z(t)];
}
/** @param a - Current layout. @param side - Mirrored half.
 * @param t - Station fraction. @param q - Quarter turns from horizontal.
 * @returns Unnormalised external normal perpendicular to the station tangent.
 * Start with the 2D gradient of the Lamé equation. Since dz/dt=-length,
 * solve nx*x'+ny*y'-nz*length=0. Central differences sample a hundredth
 * of one percent of the run. Use one-sided differences at the tip discs. */
function normal(a: Aircraft, side: Side, t: number, q: number): V {
  const d = a.d.section(t),
    n = 1 + 0.03 * a.p.bodySquareness,
    angle = (Math.PI / 2) * q;
  const x = (side * Math.abs(Math.cos(angle)) ** n) / d.rx,
    y = (Math.sign(q) * Math.abs(Math.sin(angle)) ** n) / d.ry;
  const l = point(a, side, Math.max(t - 0.0001, 0), q),
    r = point(a, side, Math.min(1, t + 0.0001), q);
  return [x, y, (x * (r[0] - l[0]) + y * (r[1] - l[1])) / (l[2] - r[2])];
}
/** One parameter pair per vertex. */
export type UV = readonly [t: number, q: number];
/** @param a - Current layout. @param m - Active representation.
 * @param side - Mirrored half. @param paint - One optical finish.
 * @param nx - Steps along u. @param ny - Steps along v.
 * @param uv - Map unit rectangle to station / quarter-turn pairs.
 * Per-corner analytic normals remain identical across semantic boundaries,
 * including a coarse door against densely tessellated rounded surrounds. */
export function sheet(
  a: Aircraft,
  m: Pen,
  side: Side,
  paint: Paint,
  nx: number,
  ny: number,
  uv: (u: number, v: number) => UV,
) {
  /** @param i - Column. @param j - Row. @returns Shared point and normal. */
  function sample(i: number, j: number) {
    const [t, q] = uv(i / nx, j / ny);
    return { p: point(a, side, t, q), n: normal(a, side, t, q) };
  }
  let last = Array.from({ length: ny + 1 }, (_, j) => sample(0, j));
  for (let i = 1; i <= nx; i++) {
    const next = Array.from({ length: ny + 1 }, (_, j) => sample(i, j));
    for (let j = 0; j < ny; j++) {
      const b = last[j],
        c = last[j + 1],
        d = next[j + 1],
        e = next[j];
      if (!b || !c || !d || !e) throw Error("Incomplete pressure panel");
      m.face(paint, b.n, b.p, c.p, d.p, e.p, (v) =>
        v === b.p ? b.n : v === c.p ? c.n : v === d.p ? d.n : e.n,
      );
    }
    last = next;
  }
}
/** @param m - Active mesh. @returns Common knots for frames, glazing and
 * pressure shell. Counts must be even for the two halves of the aft pillar. */
export const pressureRows = (m: Pen) => curveSamples(m, [4, 6, 8, 10], [2, 4, 4, 6], 2);
/** @param a - Layout. @param m - Active level. @param u - Fraction along
 * the exterior from lower sill to roof. @returns The angular row at
 * this fraction. Use the same number of vertical steps around
 * each side of a window and use the same knots on its neighbours. */
export function pressure(a: Aircraft, m: Pen, u: number) {
  const n = pressureRows(m) * a.p.decks,
    roof = pressureRows(m);
  const row = u * (n + roof);
  return row <= n ? mix(sill, crown, row / n) : mix(crown, 1, (row - n) / roof);
}
/** @param a - Layout. @param m - Active level. @returns Number of
 * pressure rows, including the matching roof arcs. */
export const arcs = (a: Aircraft, m: Pen) => pressureRows(m) * (a.p.decks + 1);

/** @param a - Assembly. @param side - Half of the aircraft.
 * @param m - Current representation. @param from - First station.
 * @param to - Last station. @param n - Longitudinal chord count.
 * @param cap - Use nose paint over the complete first band.
 * @param omitBottom - Suppress the trapdoor interval for an openable ramp.
 * Graphics partition the shell itself. Exponential-looking aft sweep comes
 * from a cubic ease with horizontal tangents where the barrel ends. */
export function belly(
  a: Aircraft,
  side: Side,
  m: Pen,
  from: number,
  to: number,
  n: number,
  cap = false,
  omitBottom = false,
) {
  const p = a.p,
    aft = stations(p).tail;
  // The belly occupies the lower 22–38% of a quadrant. Reserve at least
  // .04 turns under the exit sill so a wide band never inverts a panel.
  const split = -0.78 + 0.0016 * p.bellyLine;
  const width = 0.038 + p.stripeWidth * 0.00148;
  const line = split + 0.05;
  const style = p.livery;
  /** @param t - Longitudinal station. @param q - Unbent angle.
   * @returns Swept angle, pinned at the sill and at the lower keel. */
  function bend(t: number, q: number) {
    const x = Math.max(0, (t - aft) / (1 - aft));
    if (style !== "swoop" && style !== "fade") return q;
    const w = (q + 1) / (1 + sill);
    return q + 0.009 * p.stripeRise * (sill - q) * w * x * x * (3 - 2 * x);
  }
  /** @param low - Lower angle. @param high - Upper angle.
   * @param paint - Nominal colour. @param count - Arc density. */
  function band(low: number, high: number, paint: Paint, count = 1) {
    sheet(a, m, side, cap ? p.noseCap : paint, n, count, (u, v) => {
      const t = mix(from, to, u);
      return [t, bend(t, mix(low, high, v))];
    });
  }
  if (!omitBottom) band(-1, split, "belly", lod(m, 5, 3, 2));
  band(split, line, style === "belt" ? "accent" : "skin");
  const fills: readonly Paint[] =
    style === "solid"
      ? ["skin"]
      : style === "fade"
        ? ["fade1", "fade2", "fade3", "accent"]
        : style === "racing"
          ? ["accent", "skin", "accent"]
          : style === "twin"
            ? ["accent", "accent", "skin", "stripe"]
            : ["accent"];
  fills.forEach((paint, i) => {
    band(line + (width * i) / fills.length, line + (width * (i + 1)) / fills.length, paint);
  });
  band(line + width, sill, "skin", lod(m, 3, 2, 1));
}
