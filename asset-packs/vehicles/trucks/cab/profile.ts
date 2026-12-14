import type { Paint, Pen, Truck, V } from "../mesh";

/** Local parameterisation of a panel. Both coordinates are dimensionless.
 * The returned point already includes all taper and rake in asset metres. */
export type Patch = (u: number, v: number) => V;

/** @param m - Current draw. @param near - Inspection samples.
 * @param mid - Street samples. @param far - Silhouette samples.
 * @returns Subdivision count for this request, without building other levels. */
export const detail = (m: Pen, near: number, mid: number, far: number) =>
  m.level === 0 ? near : m.level === 1 ? mid : far;

/** @param a - Start. @param b - End. @param t - Fraction.
 * @returns Affine interpolation with both endpoints included. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** @param v - Asset point. @param x - Transverse displacement.
 * @param y - Vertical displacement. @param z - Fore/aft displacement.
 * @returns A new point in asset metres. */
export const move = (v: V, x: number, y: number, z: number): V => [v[0] + x, v[1] + y, v[2] + z];

/** @param m - Draw stream. @param paint - Surface finish.
 * @param out - Reference exterior half-space, also resolves mirrored sides.
 * @param at - Continuous surface. @param left - Initial first coordinate.
 * @param right - Final first coordinate. @param bottom - Initial second coordinate.
 * @param top - Final second coordinate. @param nx - Width subdivisions.
 * @param ny - Height subdivisions. @returns Nothing. Emit a grid of quads.
 * Differentiating the parent surface keeps a continuous highlight across
 * seams. A step of one ten-thousandth of the interval is small relative to the
 * finest trim and much larger than double-precision cancellation. */
export function panel(
  m: Pen,
  paint: Paint,
  out: V,
  at: Patch,
  left: number,
  right: number,
  bottom: number,
  top: number,
  nx = 1,
  ny = 1,
): void {
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const u = mix(left, right, i / nx),
        w = mix(left, right, (i + 1) / nx),
        v = mix(bottom, top, j / ny),
        h = mix(bottom, top, (j + 1) / ny);
      const a = at(u, v),
        b = at(w, v),
        c = at(w, h),
        d = at(u, h);
      // Differentiate towards the interior of the cell. At a crease this selects
      // the intended side even when the adjacent patch follows a different law.
      const normal = (p: V): V => {
        const x = p === a || p === d ? u : w,
          y = p === a || p === b ? v : h;
        const s = at(x + (u + w - 2 * x) * 1e-4, y),
          t = at(x, y + (v + h - 2 * y) * 1e-4);
        const ax = s[0] - p[0],
          ay = s[1] - p[1],
          az = s[2] - p[2],
          bx = t[0] - p[0],
          by = t[1] - p[1],
          bz = t[2] - p[2];
        const X = ay * bz - az * by,
          Y = az * bx - ax * bz,
          Z = ax * by - ay * bx;
        return out[0] * X + out[1] * Y + out[2] * Z >= 0 ? [X, Y, Z] : [-X, -Y, -Z];
      };
      m.face(paint, out, a, b, c, d, normal);
    }
}

/** Style families set six independent geometric starting points, never
 * equipment. Columns give rake as a fraction of cab height, sill and header
 * heights above deck, side corner roundness, bonnet slope and bonnet width.
 * A tall forward control leaves space for a signboard above its windows.
 * A delivery van and an aero tractor devote that space to glass instead. */
const profiles = {
  cabover: [0.085, 0.45, 0.84, 0.9, 0, 1],
  conventional: [0.12, 0.48, 0.89, 0.65, 0.52, 0.63],
  snub: [0.24, 0.405, 0.92, 1.07, 1.32, 0.88],
  streamlined: [0.32, 0.382, 0.9, 1.25, 1.45, 0.85],
  vintage: [0.072, 0.476, 0.885, 1.36, 0.73, 0.71],
  forward: [0.275, 0.365, 0.865, 1.23, 0, 1],
} as const;

/** @param t - One admitted powered unit.
 * @returns Shared surface equations. A section height h=-1 is the deck,
 * 0 the sill, 1 the top of the glass and 2 the horizontal roof perimeter.
 * Keeping the roof roll separate prevents the sill slider from moving the
 * roof fittings. All scalar dimensions below are unscaled metres. */
export function drawing({ d, p }: Truck) {
  const [sweep, sill, lintel, round, slope, width] = profiles[p.cabStyle];
  const half = d.cabWidth / 2,
    base = d.deck,
    H = d.cabHeight,
    length = d.cabLength - d.hood;
  const belt = base + H * (sill + 0.0015 * (p.beltLine - 50)),
    header = base + H * lintel,
    roof = base + H;
  // Preserve a continuous straight run for the doors even under full rake.
  // On very short cabs the rail first consumes the available space above
  // 840 mm, then limits the rake rather than folding a quarter-light back.
  const radius = Math.min(half * 0.23, length * 0.115, 0.038 + round * p.cornerRadius * 0.00133);
  const bow = Math.min(0.11, 0.052 * length) * (p.glassBow / 100);
  const sideLength = length - 2 * radius - bow;
  const rake = Math.min(
    sideLength * 0.47,
    Math.max(0.02, sideLength - 0.84),
    sweep * H * (0.42 + p.windscreen * 0.0116),
  );
  const inset = half * (0.012 + 0.00118 * p.roofTaper);
  const roll = Math.min(0.13, 0.63 * (roof - header)) * (0.36 + 0.0064 * p.roofDome);
  const rise = roof - header;
  const pillar = 0.044 + p.pillarWidth * 0.0009;
  // The rear room has a nominal 720 mm mattress. A narrower reserve on a
  // short sleeper leaves room for two equal access bays in a crew cab.
  const room = p.sleeper
    ? Math.min(0.72, sideLength * (p.doors === "four" ? 0.25 : 0.33)) / sideLength
    : 0;
  const split =
    p.doors === "four"
      ? room + (1 - room) * (0.51 - 0.0011 * p.doorWidth)
      : room +
        (1 - room) * Math.max(0.04, 1 - (1.04 + p.doorWidth * 0.007) / (sideLength * (1 - room)));
  // A three-stage header extrudes up, then rolls through a quarter circle
  // toward a flat top. The fixed lower and upper stations are exact joins.
  function section(h: number) {
    const g = Math.max(0, Math.min(h, 1)),
      k = Math.max(0, h - 1),
      q = (k * Math.PI) / 2;
    const y =
      h < 0
        ? mix(base, belt, h + 1)
        : belt + (header - belt) * g + (rise - roll) * k + roll * Math.sin(q);
    const lip = roll * (1 - Math.cos(q));
    const x = half - inset * g - lip;
    const back = -d.cabLength + lip;
    const front = -d.hood - rake * g - lip;
    return { x, y, back, front };
  }
  /** @param sign - +1 front, -1 rear. @returns End patch evaluated in
   * signed half-width and height. Bow is constant in Y so seals meet metal. */
  function end(sign: number): Patch {
    return (u, h) => {
      const { x, y, front, back } = section(h);
      return [u * (x - radius), y, sign > 0 ? front - bow * u * u : back];
    };
  }
  /** @param sign - Signed transverse side. @returns A side surface. The
   * door split stays plumb until the rake consumes half of the front bay.
   * Beyond that the post inclines just enough to retain a full aperture. */
  function side(sign: number): Patch {
    return (u, h) => {
      const { x, y, front, back } = section(h),
        low = back + radius,
        high = front - radius - bow;
      // Select the upper post once, then interpolate linearly. Clamping
      // a point independently at each row would kink the post and could
      // reverse a 6 mm seal triangle near the change of active limit.
      const topSplit = Math.min((split * sideLength) / (sideLength - rake), 1 - (1 - split) * 0.63);
      const pivot =
        h > 1
          ? mix(low, high, topSplit)
          : low + mix(split * sideLength, topSplit * (sideLength - rake), Math.max(h, 0));
      return [
        sign * x,
        y,
        u < split ? mix(low, pivot, u / split) : mix(pivot, high, (u - split) / (1 - split)),
      ];
    };
  }
  /** @param s - Side sign. @param e - End sign.
   * @returns Rounded corner, turning from the end toward the flank. */
  function corner(s: number, e: number): Patch {
    return (u, h) => {
      const { x, y, back, front } = section(h),
        a = (u * Math.PI) / 2;
      const z = e > 0 ? front - bow : back;
      return [s * (x - radius + radius * Math.sin(a)), y, z - e * radius * (1 - Math.cos(a))];
    };
  }
  // The nose slopes away from the belt. Reserve a printable 280 mm front
  // face above deck on compact snub-nose models. A straight cab has no lid.
  const noseY = d.hood
    ? Math.max(base + 0.28, belt - H * (0.038 + 0.0012 * p.hoodSlope) * slope)
    : belt;
  const noseX = d.hood ? half * Math.min(0.96, width * (0.79 + p.hoodWidth * 0.0042)) : half;
  const trim: Paint = p.windowTrim === "paint" ? "cab" : p.windowTrim;
  const roofPaint: Paint =
    p.livery === "blackout"
      ? "black"
      : p.livery === "roof" || p.livery === "contrast"
        ? "accent"
        : "cab";
  const lower: Paint = p.livery === "lower" || p.livery === "contrast" ? "accent" : "cab";
  return {
    half,
    base,
    H,
    length,
    belt,
    header,
    roof,
    radius,
    bow,
    rake,
    inset,
    pillar,
    room,
    split,
    sideLength,
    section,
    end,
    side,
    corner,
    noseY,
    noseX,
    trim,
    roofPaint,
    lower,
  };
}

/** One immutable cab drawing shared by the details in the same job. */
export type Drawing = ReturnType<typeof drawing>;
