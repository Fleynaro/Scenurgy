import { curveSamples } from "../fabrication/curves";
import type { PanelWriter, V } from "../fabrication/panels";
import type { Paint } from "./materials";
export type Pen = PanelWriter<Paint>;
export type { V, Paint };

/** @param a - Start point. @param b - End point. @param t - Fraction from a.
 * @returns An affine combination in metres. Used for collars, not unit normals. */
export const mix = (a: V, b: V, t = 0.5): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** @param a - Unit-space datum. @param x - Lateral shift. @param y - Rise.
 * @param z - Forward shift. @returns Another unscaled mounting datum. */
export const move = (a: V, x = 0, y = 0, z = 0): V => [a[0] + x, a[1] + y, a[2] + z];
/** @param m - Active level writer. @param a - Near count. @param b - Middle count.
 * @param c - Far count. @returns Only the tessellation requested by this job. */
export const cuts = (m: Pen, a = 16, b = 10, c = 6) => (m.level === 0 ? a : m.level === 1 ? b : c);
/** Names never depend on whether the opposite member happens to exist. */
export const sides = [-1, 1] as const;
/** @param side - Signed lateral direction. @returns A stable path segment. */
export const hand = (side: number) => (side < 0 ? "left" : "right");
export const turn = 2 * Math.PI;

/** One transverse former: longitudinal station, centre height, half width,
 * half height, optional lateral offset. Nonzero ends keep closing fans valid. */
export type Ring = readonly [z: number, y: number, w: number, h: number, x?: number];
/** @param m - Requested LOD. @param paint - One uninterrupted pressed panel.
 * @param rings - Increasing stations, positive half extents.
 * @param exponent - 1 for ellipse, less than 1 for a squarer superellipse.
 * @param sharp - Deliberate facets for folded metal; retain corner azimuths.
 * @returns Nothing. Bridge corresponding azimuths of neighbouring formers.
 * Straight generators keep the original silhouette stations at every LOD.
 * Unlike a scaled ellipsoid this can turn up into a tail or sink into a seat. */
export function loft(m: Pen, paint: Paint, rings: readonly Ring[], exponent = 0.72, sharp = false) {
  const n = sharp ? 8 : curveSamples(m, [20, 28, 40, 48], [12, 16, 20, 24], 8);
  // sin(pi) is not exactly zero. Fractional powers magnify that residue
  // into visible creases; snap only mathematical axis intercepts.
  const signs = (v: number, k: number) =>
    Math.abs(v) < 1e-12 ? 0 : Math.sign(v) * Math.abs(v) ** k;
  const point = ([z, y, w, h, x = 0]: Ring, i: number): V => [
    x + w * signs(Math.cos((i * turn) / n), exponent),
    y + h * signs(Math.sin((i * turn) / n), exponent),
    z,
  ];
  for (let j = 1; j < rings.length; j++) {
    const a = rings[j - 1],
      b = rings[j];
    if (!a || !b || b[0] <= a[0]) throw Error("Unordered motorcycle former");
    const centre = (r: Ring): V => [r[4] ?? 0, r[1], r[0]];
    let p = point(a, 0),
      q = point(b, 0);
    for (let i = 1; i <= n; i++) {
      const r = point(a, i),
        s = point(b, i);
      const outside: V = [Math.cos(((i - 0.5) * turn) / n), Math.sin(((i - 0.5) * turn) / n), 0];
      // The gradient of |x/w|^(2/k)+|y/h|^(2/k)=1 is proportional
      // to signed cos^(2-k)/w and sin^(2-k)/h. Solve N · (q-p)=0
      // for Nz so the highlight follows a rising or tapering shell.
      const normal = (v: V): V => {
        const end = v === r || v === s,
          ring = v === p || v === r ? a : b;
        const angle = ((end ? i : i - 1) * turn) / n;
        const nx = signs(Math.cos(angle), 2 - exponent) / ring[2],
          ny = signs(Math.sin(angle), 2 - exponent) / ring[3];
        const lo = end ? r : p,
          hi = end ? s : q;
        return [nx, ny, -(nx * (hi[0] - lo[0]) + ny * (hi[1] - lo[1])) / (b[0] - a[0])];
      };
      m.face(paint, outside, p, q, s, r, sharp ? undefined : normal);
      if (j === 1) m.face(paint, [0, 0, -1], centre(a), p, r);
      if (j === rings.length - 1) m.face(paint, [0, 0, 1], centre(b), q, s);
      p = r;
      q = s;
    }
  }
}

/** @param at - Centre. @param size - Full xyz extents. @param bevel - Fraction
 * of each half-length used at each end. @returns Four rounded case formers;
 * the 72% end scale avoids a box-like right angle where highlights gather. */
export function casework([x, y, z]: V, [width, height, length]: V, bevel = 0.15): Ring[] {
  const hw = width / 2,
    hh = height / 2,
    hz = length / 2;
  return [
    [z - hz, y, hw * 0.72, hh * 0.72, x],
    [z - hz * (1 - bevel), y, hw, hh, x],
    [z + hz * (1 - bevel), y, hw, hh, x],
    [z + hz, y, hw * 0.72, hh * 0.72, x],
  ];
}

/** @param at - Axle centre. @param x - Signed displacement along axle.
 * @param r - Radius. @param a - Radians from +Y towards +Z.
 * @returns A point in the common wheel, rotor and fender polar frame. */
export function polar(at: V, x: number, r: number, a = 0): V {
  return move(at, x, r * Math.cos(a), r * Math.sin(a));
}
/** @param m - Current writer. @param paint - Uniform stock. @param at - Ring
 * centre. @param ri - Positive bore radius. @param ro - Outer radius.
 * @param half - Axial half depth. @param n - Resolution divisible by four.
 * @returns Nothing. Unlike a cylinder, a brake disc must leave an open bore
 * through which the viewer can still see the spokes behind the carrier. */
export function annulus(
  m: Pen,
  paint: Paint,
  at: V,
  ri: number,
  ro: number,
  half: number,
  n = cuts(m, 48, 28, 16),
) {
  for (let i = 0; i < n; i++) {
    const a = (i * turn) / n,
      b = ((i + 1) * turn) / n;
    for (const s of sides) {
      const p = s * half,
        r = s === 1 ? ro : ri;
      m.face(
        paint,
        [s, 0, 0],
        polar(at, p, ri, a),
        polar(at, p, ri, b),
        polar(at, p, ro, b),
        polar(at, p, ro, a),
      );
      m.face(
        paint,
        [0, s * Math.cos((a + b) / 2), s * Math.sin((a + b) / 2)],
        polar(at, -half, r, a),
        polar(at, half, r, a),
        polar(at, half, r, b),
        polar(at, -half, r, b),
      );
    }
  }
}

/** @param m - Requested representation. @param paint - Spring enamel.
 * @param a - Bottom eye. @param b - Top eye, in the same lateral plane.
 * @param radius - Coil centreline radius. @param count - Number of full turns.
 * @returns Nothing. The helix rotates about the shock, not World Y. Dx
 * and the normalised in-plane perpendicular form its two transverse axes.
 * At distance use the enclosing sleeve instead of subpixel wire segments. */
export function spring(m: Pen, paint: Paint, a: V, b: V, radius: number, count: number) {
  if (m.level === 2) {
    m.rod(paint, a, b, radius, 6);
    return;
  }
  const dy = b[1] - a[1],
    dz = b[2] - a[2],
    length = Math.hypot(dy, dz);
  const n = cuts(m, 10, 6, 4) * count;
  const point = (i: number): V => {
    const t = i / n,
      phase = turn * t * count,
      s = (radius * Math.sin(phase)) / length;
    return move(mix(a, b, t), radius * Math.cos(phase), s * dz, -s * dy);
  };
  let last = point(0);
  for (let i = 1; i <= n; i++) {
    const v = point(i);
    m.rod(paint, last, v, Math.min(radius * 0.22, length / (count * 2.4)), cuts(m, 6, 4, 3), false);
    last = v;
  }
}
