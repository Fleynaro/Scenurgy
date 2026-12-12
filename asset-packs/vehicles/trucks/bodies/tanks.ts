import type { Pen, Paint, V } from "../mesh";
import { flank, ladder, samples, sides } from "./frame";
import type { Bed } from "./frame";

/** @param b - Horizontal bed. A tank is a swept ellipse with two elliptical
 * end caps. The analytic gradient of the scaled sphere gives the exact
 * surface normal, including the poles. Collar positions and all accessories
 * are driven by that same ellipse, never by a sampled polygon. */
export function tanker(b: Bed) {
  const { X, L, H, p } = b;
  const aspect = p.tankProfile === "circle" ? 1 : p.tankProfile === "oval" ? 0.78 : 0.57;
  const a = Math.min(X - 0.073, (H - 0.12) / (2 * aspect)),
    r = a * aspect,
    y = r + 0.12;
  const depth = (Math.min(L * 0.18, r * 0.44) * p.tankDome) / 100,
    end = depth + 0.024,
    span = L - 2 * end;
  const paint: Paint =
    p.tankFinish === "polished" ? "chrome" : p.tankFinish === "brushed" ? "steel" : "body";
  /** @param z - Centre plane. @param t - Azimuth from +X.
   * @param u - Relative radius. @returns One point on a section ellipse. */
  const v = (z: number, t: number, u = 1) =>
    b.point([u * a * Math.cos(t), y + u * r * Math.sin(t), z]);
  /** @param point - Unit-local position. @returns Outward gradient before
   * normalization. Axial slope vanishes continuously at the barrel seams. */
  const normal = ([x, q, z]: V): V => {
    const h = z + b.d.length;
    return [
      x / (a * a),
      (q - b.d.deck - 0.14 - y) / (r * r),
      (h - Math.max(end, Math.min(h, L - end))) / (depth * depth),
    ];
  };
  /** @param m - Requested quality. @returns Shared number of longitudes.
   * The barrel, both domes and the thin hoops must sample the same angular
   * grid. Unrelated grids let coarse chords run inside the tank wall. */
  const divisions = (m: Pen) => (m.level === 0 ? 48 : m.level === 1 ? 24 : 12);
  /** @param i - Angular station. @param n - Longitude count, divisible by four.
   * @returns Azimuth. Reserve a constant eight-degree arc on each side
   * of the equator for the paint band at every level. Distribute remaining
   * longitudes uniformly between its edges and the crown. */
  function azimuth(i: number, n: number) {
    const quarter = n / 4,
      sector = Math.floor(i / quarter),
      k = i % quarter;
    const first = 0.14;
    const offset = sector % 2 ? quarter - k : k;
    const t = offset === 0 ? 0 : first + ((Math.PI / 2 - first) * (offset - 1)) / (quarter - 1);
    return sector % 2 ? ((sector + 1) * Math.PI) / 2 - t : (sector * Math.PI) / 2 + t;
  }
  b.add("tank", "Tank", [0, y, L / 2], p.tankStripe ? [paint, "accent"] : [paint], (m) => {
    const n = divisions(m);
    for (let i = 0; i < n; i++) {
      const u = azimuth(i, n),
        w = azimuth(i + 1, n);
      const out: V = [Math.cos((u + w) / 2), Math.sin((u + w) / 2), 0];
      // A band assigned directly to the shell has no floating decal or
      // coplanar second surface. Keep at least one panel on each side at far.
      const band = p.tankStripe && Math.abs(out[1]) < 0.14;
      m.face(
        band ? "accent" : paint,
        out,
        v(end, u),
        v(end, w),
        v(L - end, w),
        v(L - end, u),
        normal,
      );
    }
  });
  for (const e of sides) {
    const base = e < 0 ? end : L - end,
      id = e < 0 ? "rear" : "front";
    b.add("tank." + id, "Panel", [0, y, base], [paint], (m) => {
      const n = divisions(m),
        rings = m.level === 0 ? 9 : m.level === 1 ? 5 : 3;
      /** @param i - Meridional station. @param j - Longitude index.
       * @returns Ellipsoid position, shrinking to a single pole. */
      const knot = (i: number, j: number) =>
        v(
          base + e * depth * Math.sin((i * Math.PI) / (2 * rings)),
          azimuth(j, n),
          Math.cos((i * Math.PI) / (2 * rings)),
        );
      const pole = b.point([0, y, base + e * depth]);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < rings - 1; i++)
          m.face(
            paint,
            [0, 0, e],
            knot(i, j),
            knot(i, j + 1),
            knot(i + 1, j + 1),
            knot(i + 1, j),
            normal,
          );
        m.face(
          paint,
          [0, 0, e],
          knot(rings - 1, j),
          knot(rings - 1, j + 1),
          pole,
          undefined,
          normal,
        );
      }
    });
  }
  /** @param m - Active writer. @param z - Centre plane. @param width - Strap width.
   * @param finish - Seam or hoop metal. Form a raised strap with return edges. */
  function hoop(m: Pen, z: number, width: number, finish: Paint) {
    const n = divisions(m),
      u = 1 + (finish === "steel" ? 0.006 : 0.015) / a;
    for (let i = 0; i < n; i++) {
      const t = azimuth(i, n),
        k = azimuth(i + 1, n);
      m.face(
        finish,
        [Math.cos(t), Math.sin(t), 0],
        v(z - width / 2, t, u),
        v(z - width / 2, k, u),
        v(z + width / 2, k, u),
        v(z + width / 2, t, u),
        normal,
      );
      if (m.level === 0)
        for (const e of sides) {
          const q = z + (e * width) / 2;
          m.face(finish, [0, 0, e], v(q, t, u), v(q, k, u), v(q, k), v(q, t));
        }
    }
  }
  for (let i = 0; i < p.tankBands; i++) {
    const z = end + (span * (i + 0.5)) / p.tankBands,
      id = "tank.hoop" + String(i);
    b.add(id, "Hoop", [0, y, z], ["gunmetal"], (m) => {
      hoop(m, z, Math.min(0.086, (span / p.tankBands) * 0.44), "gunmetal");
    });
    b.box(id + ".saddle", "Saddle", "gear", [0, 0.098, z], [a * 1.14, 0.196, 0.129]);
    for (const e of sides)
      b.beam(
        id + "." + flank(e),
        "Brace",
        "gear",
        [e * a * 0.43, 0.053, z],
        [e * a * 0.79, y - r * 0.54, z],
        0.092,
        0.095,
        1,
      );
  }
  const top = y + r,
    step = span / p.tankSections;
  if (p.tankWalkway) {
    // Grating is offset to the left so that hatches remain accessible.
    b.box("walk", "Walkway", "steel", [-a * 0.49, top + 0.031, L / 2], [a * 0.49, 0.056, L - 0.11]);
    for (const e of sides)
      b.rod(
        "walk." + flank(e),
        "Rail",
        "chrome",
        [-a * 0.723, top + 0.21, L / 2 + e * (L / 2 - 0.079)],
        [-a * 0.723, top + 0.21, L / 2],
        0.017,
        1,
      );
    for (let j = 0; j <= p.tankBands; j++) {
      const z = end + (span * j) / p.tankBands;
      b.rod(
        "walk.post" + String(j),
        "Support",
        "gear",
        [-a * 0.723, top - 0.34 * r, z],
        [-a * 0.723, top + 0.212, z],
        0.021,
        1,
      );
    }
  }
  if (p.tankValves)
    b.rod("main", "Pipe", "steel", [X - 0.114, 0.16, 0.046], [X - 0.114, 0.16, L - 0.045], 0.062);
  for (let i = 0; i < p.tankSections; i++) {
    const z = end + (i + 0.5) * step,
      id = "tank.hatch" + String(i),
      radius = Math.min(0.217, a * 0.23, step * 0.37);
    b.rod(id, "Manhole", "gear", [0, top - 0.049, z], [0, top + 0.098, z], radius, 2, 28);
    b.rod(
      id + ".lid",
      "Panel",
      "steel",
      [0, top + 0.098, z],
      [0, top + 0.13, z],
      radius * 1.11,
      1,
      24,
    );
    b.box(id + ".handle", "Handle", "chrome", [0, top + 0.143, z], [radius, 0.031, 0.037], 0);
    if (i)
      b.add(
        "tank.seam" + String(i),
        "Rib",
        [0, y, z - step / 2],
        ["steel"],
        (m) => {
          hoop(m, z - step / 2, 0.018, "steel");
        },
        1,
      );
    if (p.tankValves) {
      const key = "main.tap" + String(i);
      b.rod(key, "Valve", "gear", [0, 0.163, z], [X - 0.018, 0.163, z], 0.046);
      b.rod(
        key + ".coupler",
        "Casting",
        "chrome",
        [X - 0.062, 0.163, z],
        [X + 0.021, 0.163, z],
        0.065,
        1,
      );
      b.box(key + ".lever", "Handle", "red", [X - 0.139, 0.234, z], [0.043, 0.117, 0.046], 0);
    }
  }
  if (p.tankLadder) ladder(b, -a * 0.49, top + 0.072, 0.048);
}

/** @param b - Mixer carrier. Azimuthal stripes follow a helical phase in
 * longitudinal parameter space. Slope is limited so even a short, low drum
 * has clearance above its roller cradles. */
export function mixer(b: Bed) {
  const { L, H, X, p } = b;
  const rear = L * 0.132,
    len = L * 0.773;
  const rise = Math.min(H * 0.48, len * Math.tan((p.mixerAngle * Math.PI) / 180));
  // Piecewise conical sections approximate the rolled shell. End sections
  // narrow for the discharge throat and the hydraulic drive bearing.
  const profile = [
    [0, p.mixerThroat / 100],
    [0.06, 0.56],
    [0.32, 0.95],
    [0.43, 1],
    [0.68, 1],
    [0.81, 0.894],
    [0.94, 0.61],
    [1, 0.29],
  ] as const;
  // Fitting a tilted cylinder wastes height at both *tapered* ends.
  // For each possible upper station u and lower station v, the required
  // height is (v-u)*rise + r*(upperRadius+lowerRadius). Bound the radius
  // by all pairs. Linear interpolation puts both extrema at the knots.
  // Leave 134 mm underneath for the gear cradle and 7% at each flank.
  let r = Math.min(X * 0.93, len * 0.4);
  for (const [u, upper] of profile)
    for (const [v, lower] of profile)
      r = Math.min(r, (H - 0.134 - (v - u) * rise) / (upper + lower));
  const base = 0.134 + Math.max(...profile.map(([u, ratio]) => r * ratio - (1 - u) * rise));
  /** @param u - Fraction from discharge mouth to drive. @returns Axis height. */
  const level = (u: number) => base + rise * (1 - u);
  /** @param u - Fraction towards drive. @param radius - Local section factor.
   * @param angle - Azimuth. @returns Drum station in carrier coordinates. */
  const ring = (u: number, radius: number, angle: number) =>
    b.point([
      r * radius * Math.cos(angle),
      level(u) + r * radius * Math.sin(angle),
      rear + len * u,
    ]);
  b.add(
    "drum",
    "Mixer",
    [0, level(0.5), L / 2],
    p.mixerStripes ? ["body", "accent"] : ["body"],
    (m) => {
      const n = samples(m, 40);
      for (let j = 1; j < profile.length; j++) {
        const a = profile[j - 1],
          c = profile[j];
        if (!a || !c) continue;
        // Subdivide each conical span at the helix pitch so a colour seam
        // travels continuously from one plate to the next without warping it.
        const rows = Math.ceil((m.level === 0 ? 24 : m.level === 1 ? 14 : 8) * (c[0] - a[0]));
        // Twisting the tessellation moves the stripes but must not twist
        // the reflected highlight. Differentiate the true conical surface
        // x² + (y-level(u))² = radius(u)², where du/dz = 1/len. Preserve
        // the weld creases by evaluating the slope on this span only.
        const origin = b.point([0, 0, rear]);
        const slope = (r * (c[1] - a[1])) / (c[0] - a[0]);
        /** @param point - Unit-space vertex. @returns Outward surface gradient. */
        const normal = ([x, y, z]: V): V => {
          const u = (z - origin[2]) / len;
          const dy = y - origin[1] - level(u);
          return [x, dy, (dy * rise - Math.hypot(x, dy) * slope) / len];
        };
        for (let k = 0; k < rows; k++) {
          /** @param i - Azimuthal station. @param h - Axial subdivision.
           * @returns A point on a constant-phase ribbon. */
          const v = (i: number, h: number) => {
            const u = a[0] + ((c[0] - a[0]) * h) / rows;
            return ring(u, a[1] + ((c[1] - a[1]) * h) / rows, 2 * Math.PI * (i / n + u * 0.56));
          };
          for (let i = 0; i < n; i++) {
            const t =
              2 * Math.PI * ((i + 0.5) / n + (a[0] + ((c[0] - a[0]) * (k + 0.5)) / rows) * 0.56);
            const out: V = [Math.cos(t), Math.sin(t), 0];
            const colour =
              p.mixerStripes && (i * p.mixerStripes) % n < 0.31 * n ? "accent" : "body";
            m.face(colour, out, v(i, k), v(i + 1, k), v(i + 1, k + 1), v(i, k + 1), normal);
          }
        }
      }
      for (const u of [0, 1])
        for (let j = 0; j < n; j++) {
          const rad = u === 0 ? p.mixerThroat / 100 : 0.29;
          m.face(
            "body",
            [0, 0, 2 * u - 1],
            ring(u, 0, 0),
            ring(u, rad, (j * 2 * Math.PI) / n),
            ring(u, rad, ((j + 1) * 2 * Math.PI) / n),
          );
        }
    },
  );
  b.rod(
    "drum.opening",
    "Hopper",
    "void",
    [0, level(0), rear - 0.015],
    [0, level(0), rear],
    r * p.mixerThroat * 0.009,
    2,
    26,
  );
  b.rod(
    "drive",
    "Motor",
    "gear",
    [0, level(1), rear + len - 0.003],
    [0, level(1), L - 0.037],
    r * 0.277,
    2,
    28,
  );
  b.box(
    "drive.base",
    "Support",
    "frame",
    [0, level(1) / 2, L - 0.054],
    [X * 0.77, level(1), 0.093],
  );
  for (const e of sides) {
    const k = flank(e);
    // The rear hopper is stationary. A separate pair of braced standards
    // transfers its weight to the bed on either side of the discharge chute.
    const upright = e * X * 0.26;
    b.box(
      k + "Pillar",
      "Support",
      "frame",
      [upright, level(0) / 2, rear * 0.35],
      [0.093, level(0), 0.097],
    );
    b.beam(
      k + "Stay",
      "Brace",
      "gear",
      [e * X * 0.73, 0, rear * 0.86],
      [upright, level(0) * 0.72, rear * 0.35],
      0.082,
      0.09,
    );
    b.beam(
      k + "Arm",
      "Support",
      "body",
      [e * X * 0.75, 0, rear + len * 0.48],
      [e * r * 0.796, level(0.48) - r * 0.796, rear + len * 0.48],
      0.119,
      0.136,
    );
    b.rod(
      k + "Wheel",
      "Wheel",
      "gunmetal",
      [e * r * 0.796, level(0.435) - r * 0.796, rear + len * 0.435],
      [e * r * 0.796, level(0.525) - r * 0.796, rear + len * 0.525],
      0.127 * r,
    );
  }
  const y = level(0),
    q = rear * 0.53;
  b.box("outlet", "Hopper", "gear", [0, y, q], [X * 0.61, r * 0.46, rear * 0.91]);
  for (const e of sides)
    b.beam(
      "outlet." + flank(e),
      "Panel",
      "body",
      [e * X * 0.21, y, q],
      [e * X * 0.38, y + r * 0.76, q],
      0.088,
      rear * 0.87,
    );
  if (p.mixerChute) {
    const z = rear - 0.036;
    b.beam("chute", "Chute", "steel", [0, y - r * 0.17, z], [0.72 * X, 0.19, -0.203], 0.327, 0.092);
    for (const e of sides)
      b.beam(
        "chute." + flank(e),
        "Rail",
        "gear",
        [e * 0.116, y - r * 0.17, z],
        [0.72 * X + e * 0.116, 0.24, -0.203],
        0.038,
        0.126,
        1,
      );
  }
  ladder(b, -X * 0.66, y + 0.17, 0.046);
}
