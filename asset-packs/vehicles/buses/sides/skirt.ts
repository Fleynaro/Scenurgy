import type { Bus, Paint, Pen, V } from "../mesh";

/** Vertical section through the lower body. Distances in metres. */
interface Knot {
  /** Increasing from aft towards the nose. */ readonly z: number;
  /** Bottom edge of the sheet, limited by the wheel opening. */ readonly y: number;
}
/** @param b - Unit. @param centre - Axle station. @param level - Requested detail.
 * @returns Shared aperture/profile knots. For a skirt above the hub the arc
 * starts at asin((skirt - hub)/R) instead of the horizontal radius. Otherwise
 * retain the pair of vertical straight returns below the spring points. */
function arch(b: Bus, centre: number, level: number): Knot[] {
  const { radius, arch: r, clearance } = b.d;
  const start = Math.asin(Math.max(0, clearance - radius) / r);
  // At most a 22.5 degree sector even at distance: sagitta R*(1-cos(π/16))
  // stays well below the 80 mm radial clearance to the tyre.
  const n = level === 0 ? 28 : level === 1 ? 14 : 8;
  const arc = Array.from({ length: n + 1 }, (_, i) => {
    const t = start + ((Math.PI - 2 * start) * i) / n;
    return { z: centre - r * Math.cos(t), y: radius + r * Math.sin(t) };
  });
  // Heights snap independently. Ignore arithmetic dust below the 10 µm
  // stock tolerance rather than emitting a zero-height spring return.
  if (clearance + 1e-5 < radius) arc.unshift({ z: centre - r, y: clearance });
  if (clearance + 1e-5 < radius) arc.push({ z: centre + r, y: clearance });
  return arc;
}

/** @param b - Section. @param id - Axle-specific path. @param s - Side sign.
 * @param centre - Axle station. @returns Nothing. Two concentric boundaries
 * of a flared rolled lip follow the cut. The centreline of the tread remains
 * below the aperture, including the least detailed chord approximation. */
function wheelOpening(b: Bus, id: string, s: number, centre: number): void {
  const { p, d } = b,
    half = d.width / 2;
  const at: V = [half * s, d.radius + d.arch, centre];
  const finish = p.archTrim === "paint" ? "body" : p.archTrim;
  const depth = 0.009 + 0.00036 * p.wheelFlare;
  b.add(id, "WheelWell", at, ["black"], (m) => {
    let prev: Knot | undefined;
    for (const a of arch(b, centre, m.level)) {
      // The wall returns inwards 80 mm. Its visible normal points into the
      // opening. A Z normal also handles the two vertical tails of the cut.
      if (prev)
        m.face(
          "black",
          [0, prev.z - a.z, a.y - prev.y],
          [s * (half - 0.08), prev.y, prev.z],
          [s * (half + depth), prev.y, prev.z],
          [s * (half + depth), a.y, a.z],
          [s * (half - 0.08), a.y, a.z],
        );
      prev = a;
    }
  });
  b.add(id + ".lip", "ArchTrim", at, [finish], (m) => {
    const wide = 0.022 + 0.00027 * p.wheelFlare;
    // The lower straight return has no vertical component. On the crown
    // radial dilation scales both coordinates by 1 + lip width / radius.
    const ring = (a: Knot, outer: boolean, dx: number): V => {
      const k = outer ? wide / d.arch : 0;
      return [s * (half + dx), a.y + Math.max(0, a.y - d.radius) * k, a.z + (a.z - centre) * k];
    };
    let prev: Knot | undefined;
    for (const a of arch(b, centre, m.level)) {
      if (prev)
        m.face(
          finish,
          [s, 0, 0],
          ring(prev, false, depth),
          ring(a, false, depth),
          ring(a, true, 0.001),
          ring(prev, true, 0.001),
        );
      prev = a;
    }
  });
}

/** @param m - Section writer. @param paint - Surface role. @param x - Signed
 * exterior plane. @param a - Rear lower limit. @param b - Front lower limit.
 * @param lo - Rear strip bottom. @param hi - Front strip bottom.
 * @param thickness - Full stripe height in metres.
 * @returns Nothing. Clip a trapezoid against the local wheel chord. Both
 * heights are affine over this interval so the difference has at most one
 * zero per boundary. Vertex coalescing avoids zero-area triangles at tangency. */
function strip(
  m: Pen,
  paint: Paint,
  x: number,
  a: Knot,
  b: Knot,
  lo: number,
  hi: number,
  thickness: number,
): void {
  const dz = b.z - a.z;
  if (dz < 1e-5) return;
  const offset = lo - a.y,
    change = hi - b.y - offset;
  const t = [0, 1];
  if (Math.abs(change) > 1e-7)
    for (const h of [0, thickness]) {
      const cut = -(offset + h) / change;
      if (cut > 0 && cut < 1) t.push(cut);
    }
  t.sort((u, v) => u - v);
  // Reject fragments narrower than 10 microns; the geometry then remains
  // representable in float32 after translation to an articulated frame.
  const corner = (u: number, upper: boolean): V => [
    x,
    lo + (hi - lo) * u + (upper ? thickness : Math.max(0, -offset - change * u)),
    a.z + dz * u,
  ];
  let left = 0;
  for (const right of t) {
    if ((right - left) * dz >= 1e-5) {
      const rear = thickness + offset + change * left,
        front = thickness + offset + change * right;
      const out: V = [x, 0, 0];
      if (rear > 1e-5 && front > 1e-5)
        m.face(
          paint,
          out,
          corner(left, false),
          corner(right, false),
          corner(right, true),
          corner(left, true),
        );
      else if (rear > 1e-5)
        m.face(paint, out, corner(left, false), corner(right, true), corner(left, true));
      else if (front > 1e-5)
        m.face(paint, out, corner(left, true), corner(right, false), corner(right, true));
    }
    left = right;
  }
}

/** @param b - Section. @param z - Longitudinal station in metres.
 * @returns Normalised position of the bottom edge of the painted belt in
 * its free vertical travel. Curves are evaluated in the whole section
 * domain; adjacent spans separated by a door do not restart the motif. */
function sweep(b: Bus, z: number): number {
  const { p, d } = b,
    t = (d.front - z) / (d.front - d.back),
    f = p.stripePosition / 100;
  const rise = p.stripeRise / 100;
  // Ramp width is a fraction of the unit run. The cubic has zero slope
  // at both ends so the diagonal dissolves into the waist line smoothly.
  const ramp = (start: number, width: number) => Math.max(0, Math.min(1, (t - start) / width));
  const u = ramp(0.49, 0.34);
  switch (p.livery) {
    case "wave":
      return f * (1 - rise) + rise * (0.5 - 0.5 * Math.cos(2 * Math.PI * t));
    case "sweep":
      return f * (1 - rise) + rise * u * u * (3 - 2 * u);
    case "lightning":
      return f * (1 - rise) + rise * (ramp(0.25, 0.25) - ramp(0.5, 0.05) + ramp(0.55, 0.26));
    case "sash":
      return ramp(0.5 - 0.33 * rise, 0.1 + 0.46 * rise);
    default:
      return f;
  }
}

/** @param b - Section. @param id - Ground run address. @param s - Side sign.
 * @param start - Rear jamb. @param end - Front jamb. @param sill - Belt height.
 * @returns Wheel-free intervals for luggage hatches and vents. Doors are
 * already excluded by the caller. No lower wall exists under the arch. */
export function skirt(
  b: Bus,
  id: string,
  s: number,
  start: number,
  end: number,
  sill: number,
): readonly (readonly [number, number])[] {
  const { p, d } = b,
    half = d.width / 2,
    x = s * half,
    c = d.clearance,
    h = sill - c,
    centre = (start + end) / 2;
  const wheels = d.axles.filter((z) => z > start && z < end).sort((a, b) => a - b);
  const low = p.skirtFinish === "paint" ? "body" : p.skirtFinish;
  // A hidden height must not shift the belt when the skirt is unpainted.
  const skirtY = c + h * (low === "body" ? 0.175 : 0.07 + 0.0033 * p.skirtHeight);
  const free = sill - skirtY;
  const at: V = [x, sill, centre];
  const service: [number, number][] = [];
  let from = start;
  for (const [i, z] of wheels.entries()) {
    service.push([from, z - d.arch - 0.055]);
    from = z + d.arch + 0.055;
    wheelOpening(b, id + ".arch" + String(i), s, z);
  }
  service.push([from, end]);
  // Axle gaps are positive by construction. A line under each crown must
  // not connect across its two spring points. Walk the knots directly.
  const knots = (m: Pen) => [
    { z: start, y: c },
    ...wheels.flatMap((z) => arch(b, z, m.level)),
    { z: end, y: c },
  ];
  b.add(id + ".lower", "WaistPanel", at, ["body", low], (m) => {
    let prev: Knot | undefined;
    for (const a of knots(m)) {
      if (prev) {
        if (low === "body") strip(m, "body", x, prev, a, c, c, h);
        else {
          strip(m, low, x, prev, a, c, c, skirtY - c);
          strip(m, "body", x, prev, a, skirtY, skirtY, free);
        }
      }
      prev = a;
    }
  });
  if (p.livery !== "plain") {
    // Keep a small gap above the skirt and below the chrome waist. The
    // secondary hairline uses fifteen percent of a full-height band.
    const wide = (0.078 + 0.0036 * p.stripeWidth) * free;
    // Two-tone belts split the width into a main band, a clear gap and a
    // second 42 percent band. Count both when limiting vertical travel.
    const twin = p.livery === "twin";
    const primary = twin ? 0.54 * wide : wide;
    const narrow = p.livery === "waist" ? 0 : (twin ? 0.42 : 0.15) * wide;
    const gap = narrow ? 0.15 * wide : 0;
    const y = (z: number) =>
      skirtY + 0.04 * free + (0.9 * free - primary - gap - narrow) * sweep(b, z);
    b.add(id + ".belt", "Pinstripe", at, narrow ? ["accent", "stripe"] : ["accent"], (m) => {
      const xPaint = x + s * 0.0025;
      let prev: Knot | undefined;
      for (const a of knots(m)) {
        if (prev) {
          // Subdivide long flat stock to follow the motif. Wheel arcs already
          // supply short chords. A constant belt needs just the two end knots.
          const straight = p.livery === "waist" || p.livery === "twin";
          const samples = straight
            ? 1
            : Math.max(
                1,
                Math.ceil((a.z - prev.z) / (m.level === 0 ? 0.34 : m.level === 1 ? 0.76 : 1.65)),
              );
          const first = prev;
          for (let i = 1; i <= samples; i++) {
            const u = i / samples,
              k = { z: first.z + (a.z - first.z) * u, y: first.y + (a.y - first.y) * u };
            const left = y(prev.z),
              right = y(k.z);
            strip(m, "accent", xPaint, prev, k, left, right, primary);
            if (narrow)
              strip(
                m,
                "stripe",
                xPaint,
                prev,
                k,
                left + primary + gap,
                right + primary + gap,
                narrow,
              );
            prev = k;
          }
        }
        prev = a;
      }
    });
  }
  if (p.waistBead)
    b.box(
      id + ".waist",
      "RubRail",
      "chrome",
      [x + s * 0.007, sill - 0.012, centre],
      [0.018, 0.021, end - start],
      1,
    );
  return service;
}
