import type { Bus, Paint, Pen, V } from "../mesh";

/** @param a - Local minimum. @param b - Local maximum.
 * @param t - Unit interpolation coordinate. @returns Affine point on [a,b]. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** @param m - Requested representation. @param n - Near segments.
 * @param k - Middle segments. @param j - Distant segments.
 * @returns Positive segment count without instantiating finer levels. */
export const detail = (m: Pen, n: number, k: number, j: number) =>
  m.level === 0 ? n : m.level === 1 ? k : j;
/** @param b - Admitted rigid section. @param e - Outward Z sign.
 * @returns End chart in unscaled metres. Use Y above grade, signed transverse
 * coordinate u and outward offset h. The central parabola spans [-1,1].
 * Each of the two remaining units of u sweeps a quarter ellipse to the side
 * seam. This avoids a vertical tangent in z(x) at the outside of the corner. */
export function profile({ d, p }: Bus, e: 1 | -1) {
  const front = e === 1,
    seam = front ? d.front : d.back,
    depth = front ? d.nose : d.tail;
  const deck = d.decks[0];
  if (!deck || !depth) throw Error("An end requires a deck and an exposed seam");
  // Keep the sheet above the dashboard but below seated eye level. A bonnet
  // also needs the full steering arch plus a 120 mm crown under its cowl.
  const hood = front ? d.hood : 0;
  const sill = front
    ? Math.max(deck.floor + 0.63 + 0.003 * p.screenSill, hood ? d.radius + d.arch + 0.12 : 0)
    : deck.sill;
  const half = d.width / 2,
    radius = 0.125 + 0.0019 * p.cornerRadius,
    core = half - radius;
  // At most 38% of the longitudinal bay is spent on rake, and 16% on
  // bow. Even at depth 200 mm this leaves 92 mm for the roof roll.
  const roof = d.height - 0.09,
    rake = (depth * 0.0038 * (front ? p.screenRake : p.rearRake)) / (roof - sill);
  const bow = depth * 0.0016 * p.glassBow;
  const sign = p.destination !== "none" && (front || p.rearSign);
  // A lower-deck service box occupies 335 mm under the eaves or upper
  // slab. Even the shortest admitted cabin retains a view above eye level.
  const header = deck.ceiling - (sign || p.flashers ? 0.335 : 0.14);
  const out: V = [0, 0, e];
  /** @param u - Contour coordinate. @param y - Elevation. @param h - Signed
   * radial growth, negative for the roof return. @returns Point in unit space.
   * Both axes grow on the ellipse, keeping its last vertex on the side seam. */
  function at(u: number, y: number, h = 0): V {
    const run = depth - rake * Math.max(0, y - sill) + h;
    if (Math.abs(u) <= 1) return [u * core, y, seam + e * (run - bow * u * u)];
    const a = ((Math.abs(u) - 1) * Math.PI) / 2;
    return [
      Math.sign(u) * (core + (radius + h) * Math.sin(a)),
      y,
      seam + e * (run - bow) * Math.cos(a),
    ];
  }
  // All horizontal stock uses the same cuts as the glass, across decks
  // and even on the floor. Re-sampling the parabola at unrelated stations
  // would produce hairline openings between different inscribed polygons.
  const count = front
    ? { single: 1, split: 2, triple: 3 }[p.windscreen]
    : { single: 1, split: 2, none: 0 }[p.rearGlass];
  const outer = 1 - (0.035 + 0.001 * p.screenPost) / core,
    post = 0.025 / core,
    gasket = 0.018 / core;
  const panes = Array.from({ length: count }, (_, i) => {
    const pitch = (2 * outer) / count,
      u = -outer + i * pitch;
    const l = u + (i ? post : 0),
      r = u + pitch - (i + 1 < count ? post : 0);
    return { l, r, start: l + gasket, stop: r - gasket };
  });
  /** @param m - Requested detail. @returns Samples across a single pane.
   * A solid rear uses the same angular density as a single sheet. */
  const steps = (m: Pen) =>
    detail(m, Math.ceil(22 / Math.max(1, count)) + 4, Math.ceil(10 / Math.max(1, count)) + 2, 4);
  /** @param m - Requested detail. @param visit - Consumer of each adjacent
   * pair of coordinates. @param corners - Include quarter-ellipse returns.
   * @returns Nothing. Keep the 18 mm seals and 50 mm mullions distinct even
   * in the far silhouette. A blank wall does not need those extra cuts. */
  function spans(m: Pen, visit: (left: number, right: number) => void, corners = true) {
    const range = (left: number, right: number, n: number) => {
      for (let i = 0; i < n; i++) visit(mix(left, right, i / n), mix(left, right, (i + 1) / n));
    };
    const side = detail(m, 10, 5, 2);
    if (corners) range(-2, -1, side);
    let end = -1;
    for (const { l, r, start, stop } of panes) {
      visit(end, l);
      visit(l, start);
      range(start, stop, steps(m));
      visit(stop, r);
      end = r;
    }
    range(end, 1, count ? 1 : steps(m));
    if (corners) range(1, 2, side);
  }
  return {
    front,
    e,
    id: front ? "front" : "rear",
    seam,
    depth,
    deck,
    hood,
    sill,
    half,
    core,
    radius,
    roof,
    rake,
    bow,
    sign,
    header,
    out,
    at,
    panes,
    outer,
    post,
    steps,
    spans,
  };
}
/** Chart closed over immutable assembly dimensions. */
export type End = ReturnType<typeof profile>;
/** @param m - Geometry pen. @param paint - Part slot. @param a - End chart.
 * @param l - First contour station. @param r - Last station.
 * @param n - Chord count. @param base - Lower edge elevation or profile.
 * @param top - Upper edge elevation or profile. @param h - Radial relief (m).
 * @returns Nothing. Build one ruled strip. The crown normal comes from
 * differentiating z(u). In the corners the ellipse gradient is proportional
 * to (longitudinal radius × sin, transverse radius × cos). */
export function strip(
  m: Pen,
  paint: Paint,
  a: End,
  l: number,
  r: number,
  n: number,
  base: number | ((u: number) => number),
  top: number | ((u: number) => number),
  h = 0,
) {
  const point = (u: number, y: typeof base) => a.at(u, typeof y === "number" ? y : y(u), h);
  for (let i = 0; i < n; i++) {
    const u = mix(l, r, i / n),
      v = mix(l, r, (i + 1) / n);
    const p = point(u, base),
      q = point(v, base),
      s = point(v, top),
      t = point(u, top);
    const corner = Math.abs((u + v) / 2) > 1;
    m.face(paint, a.out, p, q, s, t, ([x, y]) => {
      const slope = y > a.sill ? a.rake : 0;
      if (!corner) return [(2 * a.bow * x) / (a.core * a.core), slope, a.e];
      const angle =
        Math.abs(Math.abs(x) - a.core) < 1e-8
          ? 0
          : Math.asin(Math.min(1, (Math.abs(x) - a.core) / (a.radius + h)));
      const c = Math.cos(angle),
        rz = a.depth - a.bow - a.rake * Math.max(0, y - a.sill) + h;
      return [(Math.sign(x) * rz * Math.sin(angle)) / (a.radius + h), slope * c * c, a.e * c];
    });
  }
}
/** @param m - Geometry pen. @param paint - Surface slot. @param e - Z facing.
 * @param at - Centre of the exposed face. @param w - Full width in metres.
 * @param h - Full height. @param depth - Thickness behind the face.
 * @param round - Fraction of elliptical rounding, one for an oval.
 * @param sweep - Edge-to-centre rise per horizontal metre.
 * @returns Nothing. A convex perimeter with a narrow bevel. A superellipse
 * interpolates between a rounded rectangle and an oval. Unlike four arc
 * corners this has no zero-length straight edge at maximum radius. */
export function pad(
  m: Pen,
  paint: Paint,
  e: number,
  at: V,
  w: number,
  h: number,
  depth: number,
  round = 0.26,
  sweep = 0,
) {
  const n = detail(m, round > 0.7 ? 24 : 16, 12, 8);
  const power = (t: number) => Math.sign(t) * Math.abs(t) ** round;
  const point = (i: number, back: boolean): V => {
    const q = ((i % n) * Math.PI * 2) / n;
    // Snap cardinal samples exactly. Fractional exponents otherwise amplify
    // sin(π) roundoff into millimetre-scale asymmetric corners.
    const x = i % (n / 2) === n / 4 ? 0 : (power(Math.cos(q)) * w) / 2;
    const y = i % (n / 2) === 0 ? 0 : (power(Math.sin(q)) * h) / 2;
    const k = back ? 1 : 0.94;
    return [at[0] + k * x, at[1] + k * (y + x * sweep), at[2] - (back ? e * depth : 0)];
  };
  const back: V = [at[0], at[1], at[2] - e * depth];
  for (let i = 0; i < n; i++) {
    const p = point(i, false),
      q = point(i + 1, false),
      r = point(i + 1, true),
      s = point(i, true);
    m.face(paint, [0, 0, e], at, p, q);
    m.face(paint, [q[1] - p[1], p[0] - q[0], 0], p, q, r, s);
    m.face(paint, [0, 0, -e], back, s, r);
  }
}
