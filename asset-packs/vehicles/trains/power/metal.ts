import type { Car, Paint, Pen, V } from "../mesh";

/** Signed ends of the transverse or longitudinal axis. */
export const signs = [-1, 1] as const;
/** @param sign - Signed X. @returns Stable occurrence label under its assembly. */
export const sideName = (sign: number) => (sign < 0 ? ".left" : ".right");
/** @param i - Zero-based fabrication station. @returns Human-readable suffix. */
export const serial = (i: number) => String(i + 1);
/** @param a - Start of stock. @param b - End of stock. @returns Midpoint in car space. */
export const middle = (a: V, b: V): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** @param t - Mutable assembly. @param id - Occurrence address. @param type - Part role.
 * @param paint - Stock finish. @param a - Start in car space. @param b - End in car space.
 * @param r - Radius in metres. @param last - Last LOD with this member.
 * Use hexagonal stock at arm's length and simple square stock at distance.
 * Open ends save half the triangles on bars buried in adjoining hardware. */
export function bar(
  t: Car,
  id: string,
  type: string,
  paint: Paint,
  a: V,
  b: V,
  r: number,
  last = 1,
) {
  t.add(
    id,
    type,
    middle(a, b),
    [paint],
    (m) => {
      m.rod(paint, a, b, r, m.level ? 4 : 6, false);
    },
    last,
  );
}

/** Axis sign gives the local positive direction. A mirrored wheel therefore
 * uses exactly the same cross section and order of machining operations. */
type Axis = "y" | "z" | "-z" | "x" | "-x";
/** Surface ending at [axial offset, radius] in metres and its material. */
type Cut = readonly [Paint, number, number];
/**
 * Sweep an ordered radial profile. On the outside advance along the axis, on
 * the inside come back. At equal offsets an inward radial cut makes an end
 * face. Starting or finishing on axis uses a triangle fan, avoiding duplicate
 * vertices in a quad. The cardinal sample at angle zero is *exactly* the
 * wheel contact below a transverse axle, regardless of sector count.
 *
 * @param m - Live geometry pass. @param at - Origin on the rotation axis.
 * @param axis - Signed axis in the local car frame. @param n - Sector count.
 * @param start - Initial [axial offset, radius]. @param cuts - Ordered segments.
 */
export function turn(
  m: Pen,
  at: V,
  axis: Axis,
  n: number,
  start: readonly [number, number],
  ...cuts: Cut[]
) {
  const sign = axis.startsWith("-") ? -1 : 1;
  const x = axis === "x" || axis === "-x";
  /** @param u - Offset on shaft. @param r - Radius. @param i - Sector boundary.
   * @returns Car-space point on the circular section. */
  function point(u: number, r: number, i: number): V {
    const a = (2 * Math.PI * i) / n,
      p = r * Math.cos(a),
      q = r * Math.sin(a);
    if (x) return [at[0] + sign * u, at[1] - p, at[2] + q];
    if (axis === "y") return [at[0] + p, at[1] + u, at[2] + q];
    return [at[0] + q, at[1] - p, at[2] + sign * u];
  }
  let [u, r] = start;
  for (const [paint, v, s] of cuts) {
    // The meridional tangent is (dv, dr). Its outward perpendicular is
    // (-dr,dv). Convert that normal back to the car axes, keeping sharp
    // breaks at each profile change and smooth shading within a cut.
    const axial = (r - s) * sign,
      radial = v - u;
    const normal = (p: V): V => {
      const dx = p[0] - at[0],
        dy = p[1] - at[1],
        dz = p[2] - at[2];
      if (!radial) return x ? [axial, 0, 0] : axis === "y" ? [0, axial, 0] : [0, 0, axial];
      const k =
        radial / (x ? Math.hypot(dy, dz) : axis === "y" ? Math.hypot(dx, dz) : Math.hypot(dx, dy));
      return x
        ? [axial, dy * k, dz * k]
        : axis === "y"
          ? [dx * k, axial, dz * k]
          : [dx * k, dy * k, axial];
    };
    let a = point(u, r, 0),
      b = point(v, s, 0);
    for (let i = 1; i <= n; i++) {
      const c = point(v, s, i),
        d = point(u, r, i);
      // A point on the axis has no radial normal. All such triangles are
      // planar end caps or shallow cones, so let the writer use flat normals.
      if (!r) m.face(paint, normal(b), a, b, c);
      else if (!s) m.face(paint, normal(a), a, b, d);
      else m.face(paint, normal(a), a, b, c, d, normal);
      a = d;
      b = c;
    }
    u = v;
    r = s;
  }
}

/** Map horizontal and vertical offsets and outward relief in metres onto a
 * plane of sheet metal. The side chart uses +Z as horizontal. */
export type Chart = (u: number, v: number, relief: number) => V;
/** @param t - Mutable car. @param id - Stable frame address. @param kind - Pane role.
 * @param chart - Centre-relative sheet map. @param normal - Outside half-space.
 * @param w - Opening width. @param h - Opening height. @param finish - Sheet colour.
 * @param round - Use a circular aperture in a square blank.
 *
 * Tile an opening with painted spandrels, a raised seal and actual glass.
 * Projecting a circular ring out to the rectangular blank along each ray
 * keeps the corners coincident at all levels. Every quarter is sampled at
 * both the axes and the diagonals, so neighbouring panels leave no gaps. */
export function glazing(
  t: Car,
  id: string,
  kind: string,
  chart: Chart,
  normal: V,
  w: number,
  h: number,
  finish: Paint,
  round = false,
) {
  const trim = t.p.locoTrim;
  const center = chart(0, 0, 0);
  const rim = kind === "Windshield" ? "WindshieldFrame" : "WindowSeal";
  // Normalised superellipses interpolate between p=2 circles and p=10
  // rectangular pressed corners. Using a section radius avoids nearly
  // collinear corner triangles in a strongly foreshortened windshield.
  function ring(m: Pen, i: number, k: number, lift: number, blank = false): V {
    const n = m.level === 0 ? 24 : m.level === 1 ? 16 : 8;
    const angle = (2 * Math.PI * i) / n,
      x = Math.cos(angle),
      y = Math.sin(angle);
    const r = blank
      ? Math.max(Math.abs(x), Math.abs(y))
      : round
        ? 1
        : Math.pow(x ** 10 + y ** 10, 0.1);
    // A paired windshield shares a slim central mullion. Contracting
    // the horizontal seal allowance preserves the driver's sight line.
    const xScale = kind === "Windshield" && !round ? 1 - (1 - k) * 0.54 : k;
    return chart((x * w * 0.5 * xScale) / r, (y * h * 0.5 * k) / r, lift);
  }
  t.add(id, rim, center, [finish, trim, "black"], (m) => {
    const n = m.level === 0 ? 24 : m.level === 1 ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const a = ring(m, i, 1, 0, true),
        b = ring(m, i + 1, 1, 0, true);
      const c = ring(m, i, 0.9, 0.012),
        d = ring(m, i + 1, 0.9, 0.012);
      const e = ring(m, i, 0.81, 0),
        f = ring(m, i + 1, 0.81, 0);
      m.face(finish, normal, a, b, d, c);
      if (m.level === 0) {
        const g = ring(m, i, 0.84, 0.025),
          j = ring(m, i + 1, 0.84, 0.025);
        m.face(trim, normal, c, d, j, g);
        m.face("black", normal, g, j, f, e);
      } else m.face(trim, normal, c, d, f, e);
    }
  });
  t.add(id + ".pane", kind, center, ["glass"], (m) => {
    const n = m.level === 0 ? 24 : m.level === 1 ? 16 : 8;
    for (let i = 0; i < n; i++)
      m.face("glass", normal, center, ring(m, i, 0.81, 0), ring(m, i + 1, 0.81, 0));
  });
}

/** @param t - Mutable car. @param id - Address beneath the housing.
 * @param at - Lamp base in car space. @param end - Signed Z.
 * @param radius - Outer radius. @param red - Use a tail optic.
 * The high and low beams share a flared bezel and recessed reflector. */
export function optic(t: Car, id: string, at: V, end: number, radius: number, red = false) {
  const light = red ? "red" : "head",
    trim = t.p.locoLampTrim;
  t.add(id, red ? "TailLamp" : "Projector", at, ["black", trim, "steel", light], (m) => {
    const axis = end > 0 ? "z" : "-z",
      r = radius;
    if (m.level === 2) turn(m, at, axis, 8, [0, r], [light, 0.021, 0]);
    else if (m.level === 1) turn(m, at, axis, 10, [0, r], [trim, 0.03, r * 0.8], [light, 0.035, 0]);
    else
      turn(
        m,
        at,
        axis,
        20,
        [0, r],
        ["black", 0.018, r],
        [trim, 0.035, r * 0.9],
        [trim, 0.035, r * 0.79],
        ["steel", 0.02, r * 0.72],
        [light, 0.036, r * 0.53],
        [light, 0.042, 0],
      );
  });
}

/** @param t - Mutable car. @param height - Available body height above deck.
 * @returns Shared lower colour and stripe sections on the cab and machine
 * room. A stripe can occupy at most 16% of a short hood, leaving clearance
 * between even the highest band and the first cooling cell. The span of the
 * elevation slider is normalized over the admitted 12–78% editor interval. */
export function bands(t: Car, height: number) {
  const { d, p } = t;
  // Preserve a fixed fabrication seam for the hatch supports even when
  // stripe controls are dormant on an unbroken enamel finish.
  const plain = p.livery === "solid";
  const thickness = plain ? height * 0.061 : Math.min(height * 0.16, p.stripeWidth);
  const base =
    d.deck +
    height * 0.086 +
    (height * 0.282 - thickness) * (plain ? 0.39 : (p.stripeHeight - 12) / 66);
  const lower: Paint =
    p.livery === "solid" || p.livery === "belt" || p.livery === "racing"
      ? "body"
      : p.livery === "twoTone"
        ? "roof"
        : "secondary";
  const layers: readonly (readonly [Paint, number, number])[] =
    p.livery === "racing"
      ? [
          ["accent", base, base + thickness * 0.514],
          ["body", base + thickness * 0.514, base + thickness * 0.724],
          ["secondary", base + thickness * 0.724, base + thickness],
        ]
      : [[p.livery === "solid" ? "body" : "accent", base, base + thickness]];
  return { lower, base, layers, upper: base + thickness };
}
