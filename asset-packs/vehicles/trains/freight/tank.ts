import type { Car, Pen, V } from "../mesh";
import { beam, endName, flank, sides } from "./stock";

/** @param m - Requested draw. @returns Longitude count, a multiple of four.
 * Twelve samples still hit both horizontal and both vertical extrema. */
const around = (m: Pen) => (m.level === 0 ? 40 : m.level === 1 ? 24 : 12);

/** @param i - Longitude station including the duplicate seam.
 * @param n - Longitude count. @returns Radians above the transverse axis.
 * The horizontal stripe covers the first 0.104 radian (~6°) of each
 * quadrant. Mirror the division in odd quadrants so stripe borders match
 * at every tessellation. The remaining chords approach the crown uniformly. */
function azimuth(i: number, n: number) {
  const quadrant = Math.floor((4 * i) / n),
    slots = n / 4;
  const j = quadrant % 2 ? slots - (i % slots) : i % slots;
  const fraction = j ? 0.104 + ((Math.PI / 2 - 0.104) * (j - 1)) / (slots - 1) : 0;
  return quadrant % 2
    ? ((quadrant + 1) * Math.PI) / 2 - fraction
    : (quadrant * Math.PI) / 2 + fraction;
}

/** @param t - Tanker. @param y - Highest point on the shell.
 * @param a - Horizontal semiaxis. @param end - Half-length of the cylindrical run.
 * A single fenced platform covers every manway, with a left-side access gap.
 * Supports extend down into the curved shell. The walkway height is independent
 * of hatch count so the ladder top and safety rails cannot lose contact. */
function fittings(t: Car, y: number, a: number, end: number) {
  const { p, d } = t,
    n = p.tankHatches,
    pitch = Math.min((2 * end) / (n + 1), 2.18);
  const span = (n - 1) * pitch + 1.66,
    x = a * 0.783,
    // Keep at least 20 mm clear of the hatch neck on narrow stock.
    w = Math.min(0.314, x - Math.min(a * 0.395, 0.308, pitch * 0.244) - 0.02),
    top = y + 0.074;
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5 - n / 2) * pitch,
      id = "body.tank.hatch" + String(i);
    const r = Math.min(a * 0.395, 0.308, pitch * 0.244);
    t.add(id, "Manhole", [0, y + 0.099, z], ["gear", "steel"], (m) => {
      const k = m.level === 0 ? 24 : m.level === 1 ? 12 : 8;
      m.rod("gear", [0, y - 0.078, z], [0, y + 0.204, z], r, k);
      m.rod("steel", [0, y + 0.204, z], [0, y + 0.255, z], r * 1.091, k);
    });
    t.box(id + ".latch", "Latch", "gunmetal", [0, y + 0.273, z], [2 * r + 0.1, 0.046, 0.076], 1);
    for (const s of sides)
      t.box(id + "." + flank(s), "Hinge", "steel", [s * r, y + 0.203, z], [0.066, 0.139, 0.106], 0);
  }
  if (!p.tankCatwalk) return;
  for (const s of sides) {
    const id = "body.tank." + flank(s);
    const xMid = s * (x - w / 2);
    t.add(id, "Walkway", [xMid, top, 0], ["steel", "gear"], (m) => {
      m.box("gear", [xMid, top - 0.029, 0], [w, 0.058, span]);
      if (!m.level)
        for (let j = -2; j <= 2; j++)
          m.box("steel", [xMid + j * 0.187 * w, top, 0], [0.031, 0.011, span]);
    });
    for (const e of sides)
      beam(
        t,
        id + "." + endName(e),
        "Support",
        "gear",
        [s * a * 0.31, y - 0.123, e * (span / 2 - 0.083)],
        [xMid, top - 0.031, e * (span / 2 - 0.083)],
        0.084,
        0.052,
        2,
      );
    if (!p.tankRailings) continue;
    const guardX = s * (x - 0.018),
      high = top + 0.393;
    for (const e of sides) {
      const start = s < 0 && p.tankLadder ? 0.288 : 0;
      // Keep the mid-platform access gap clear. Intermediate posts follow
      // the rail span on multi-manway vessels.
      const stop = span / 2 - 0.032,
        posts = Math.ceil((stop - start) / 1.51);
      for (let i = 0; i <= posts; i++) {
        if (i === 0 && start === 0 && e < 0) continue;
        const z = e * (start + ((stop - start) * i) / posts);
        t.box(
          id + "." + endName(e) + "Post" + String(i),
          "Post",
          "steel",
          [guardX, (top + high) / 2, z],
          [0.032, high - top, 0.032],
          1,
        );
      }
      const rail = id + "." + endName(e) + "Rail";
      t.box(
        rail,
        "Rail",
        "steel",
        [guardX, high, (e * (start + stop)) / 2],
        [0.038, 0.037, stop - start],
        1,
      );
      t.box(
        rail + ".mid",
        "Rail",
        "steel",
        [guardX, top + 0.184, (e * (start + stop)) / 2],
        [0.023, 0.023, stop - start],
        0,
      );
    }
  }
  for (const e of sides) {
    const z = e * (span / 2 - 0.144),
      id = "body.tank.bridge" + endName(e);
    t.box(id, "Walkway", "gear", [0, top - 0.029, z], [2 * (x - w), 0.058, 0.288]);
    if (p.tankRailings)
      t.box(
        id + ".rail",
        "Rail",
        "steel",
        [0, top + 0.393, e * (span / 2 - 0.032)],
        [2 * x, 0.036, 0.036],
        1,
      );
  }
  if (p.tankLadder) {
    const bottom = d.deck + 0.08,
      mid = (bottom + top) / 2,
      out = a + 0.076;
    t.add(
      "body.tank.ladder",
      "Ladder",
      [-out, mid, 0],
      ["gear", "steel"],
      (m) => {
        for (const e of sides) {
          m.box("gear", [-out, mid, e * 0.236], [0.041, top - bottom, 0.042]);
          m.box("steel", [-(out + x) / 2, top - 0.021, e * 0.236], [out - x, 0.037, 0.043]);
        }
        m.box("gear", [-(out + x) / 2, top - 0.026, 0], [out - x, 0.034, 0.437]);
      },
      1,
    );
    const rows = Math.ceil((top - bottom) / 0.277);
    for (let i = 0; i < rows; i++)
      t.box(
        "body.tank.ladder.rung" + String(i),
        "Rung",
        "steel",
        [-out, bottom + ((i + 0.5) * (top - bottom)) / rows, 0],
        [0.034, 0.031, 0.47],
        1,
      );
  }
}

/** @param t - Assigned tank wagon. @param floor - Top of floor in car metres.
 * The shell joins two half ellipsoids along their equators. Each longitude
 * on a strap, a head and the main barrel is shared analytically, preserving
 * contact even on the twelve-sided far representation. */
export function vessel(t: Car, floor: number) {
  const { d, p } = t,
    aspect = p.tankSection === "round" ? 1 : 0.782;
  // Reserve 160 mm below the shell for the valve and 470 mm above the
  // crown for railings. The 110 mm side margin covers the ladder stiles.
  const a = (Math.min(d.width / 2 - 0.11, (d.height - 0.73) / (2 * aspect)) * p.tankDiameter) / 100;
  const b = a * aspect,
    y = floor + 0.16 + b,
    depth = (a * 0.61 * p.tankHeadDepth) / 100,
    end = d.length / 2 - 0.169 - depth;
  const paint = p.tankSkin,
    band = p.tankBand;
  /** @param angle - Longitude. @param z - Axial station.
   * @param u - Relative ring radius. @returns A point in the car frame. */
  const v = (angle: number, z: number, u = 1): V => [
    a * u * Math.cos(angle),
    y + b * u * Math.sin(angle),
    z,
  ];
  /** @param point - Section position. @returns Outward implicit gradient.
   * The squared cross-section coordinates add to one, with a third squared
   * axial term only outside the straight run. Its derivative vanishes at
   * both joins and the gradient remains finite at the end poles. */
  const normal = ([x, h, z]: V): V => [
    x / (a * a),
    (h - y) / (b * b),
    (z - Math.max(-end, Math.min(z, end))) / (depth * depth),
  ];
  t.add("body.tank", "Tank", [0, y, 0], band === "none" ? [paint] : [paint, band], (m) => {
    const n = around(m);
    for (let i = 0; i < n; i++) {
      const u = azimuth(i, n),
        w = azimuth(i + 1, n),
        mid = (u + w) / 2;
      const finish = band !== "none" && Math.abs(Math.sin(mid)) < 0.104 ? band : paint;
      m.face(
        finish,
        [Math.cos(mid), Math.sin(mid), 0],
        v(u, -end),
        v(w, -end),
        v(w, end),
        v(u, end),
        normal,
      );
    }
  });
  t.proxy("body.tank", [0, y, 0], [2 * a, 2 * b, 2 * (end + depth)]);
  for (const e of sides) {
    t.add("body.tank." + endName(e), "Panel", [0, y, e * end], [paint], (m) => {
      const n = around(m),
        rings = m.level === 0 ? 7 : m.level === 1 ? 4 : 2;
      /** @param angle - Longitude. @param j - Meridian step.
       * @returns Head sample. A separate pole triangle avoids a zero-width quad. */
      function knot(angle: number, j: number) {
        const t = (j * Math.PI) / (2 * rings);
        return v(angle, e * (end + depth * Math.sin(t)), Math.cos(t));
      }
      const pole: V = [0, y, e * (end + depth)];
      for (let i = 0; i < n; i++) {
        const u = azimuth(i, n),
          w = azimuth(i + 1, n);
        for (let j = 0; j < rings - 1; j++)
          m.face(paint, [0, 0, e], knot(u, j), knot(w, j), knot(w, j + 1), knot(u, j + 1), normal);
        m.face(paint, [0, 0, e], knot(u, rings - 1), knot(w, rings - 1), pole, undefined, normal);
      }
    });
  }
  for (let j = 0; j < p.tankHoops; j++) {
    // Spread evenly between the two end saddles. The raised band uses
    // radial scaling, preserving the parent ellipse's normal directions.
    const z = 1.82 * end * (j / (p.tankHoops - 1) - 0.5),
      id = "body.tank.band" + String(j),
      k = 1 + 0.019 / a;
    t.add(
      id,
      "Hoop",
      [0, y, z],
      ["gear"],
      (m) => {
        const n = around(m);
        for (let i = 0; i < n; i++) {
          const u = azimuth(i, n),
            w = azimuth(i + 1, n),
            mid = (u + w) / 2;
          m.face(
            "gear",
            [Math.cos(mid), Math.sin(mid), 0],
            v(u, z - 0.053, k),
            v(w, z - 0.053, k),
            v(w, z + 0.053, k),
            v(u, z + 0.053, k),
            normal,
          );
          if (!m.level)
            for (const e of sides) {
              const q = z + e * 0.053;
              m.face("gear", [0, 0, e], v(u, q), v(w, q), v(w, q, k), v(u, q, k));
            }
        }
      },
      1,
    );
    t.box(id + ".saddle", "Saddle", "gear", [0, floor + 0.096, z], [1.43 * a, 0.192, 0.173]);
    for (const s of sides)
      beam(
        t,
        id + ".saddle." + flank(s),
        "Brace",
        "frame",
        [s * a * 0.516, floor + 0.087, z],
        [s * a * 0.741, y - b * 0.643, z],
        0.143,
        0.122,
        2,
      );
  }
  fittings(t, y + b, a, end);
  if (p.tankOutlet) {
    const z = -end * 0.354,
      x = d.width / 2 - 0.074;
    t.add(
      "body.tank.outlet",
      "Pipe",
      [0, floor + 0.09, z],
      ["steel"],
      (m) => {
        m.rod("steel", [-x, floor + 0.09, z], [x, floor + 0.09, z], 0.047, m.level === 0 ? 12 : 6);
        m.rod("steel", [0, floor + 0.09, z], [0, floor + 0.22, z], 0.075, 8);
      },
      1,
    );
    for (const s of sides) {
      const id = "body.tank.outlet." + flank(s);
      t.add(
        id,
        "Valve",
        [s * x, floor + 0.09, z],
        ["brass"],
        (m) => {
          m.rod(
            "brass",
            [s * (x - 0.135), floor + 0.09, z],
            [s * (x + 0.031), floor + 0.09, z],
            0.078,
            10,
          );
        },
        1,
      );
      t.box(
        id + ".handle",
        "Handle",
        "accent",
        [s * (x - 0.053), floor + 0.181, z + 0.099],
        [0.052, 0.061, 0.241],
        0,
      );
    }
  }
}
