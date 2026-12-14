import { section, type Socket } from "@scenurgy/levels-pack";
import { need, type Coating } from "../identity";
import { Plane, fore, up, type Foundry, type UV } from "../metal";
import type { BayPlan } from "../plan";
/** @param g - Longitudinal wall chart. @param id - Receiving bay.
 * @param s - Finished room frame. @param centre - Offset along that wall.
 * @param half - Half the bay pitch. @param band - Lower wall's upper limit.
 * Every segment of the shared Levels aperture is used unchanged. The flange
 * grows OUTSIDE that boundary rather than shrinking the clear opening. */
function openCrew(g: Plane, id: string, s: Socket, centre: number, half: number, band: number) {
  const { reveal } = g.f.p.c;
  const ring = section(s),
    n = ring.length / 2;
  for (const side of [-1, 1]) {
    const name = id + (side < 0 ? ".left" : ".right"),
      x = side * half;
    const at = (i: number): UV => {
      const [u, y] = need(ring[side < 0 ? i : ring.length - i - 1]);
      return [centre + u, y];
    };
    for (let i = 0; i < n - 1; i++) {
      const a = at(i),
        b = at(i + 1);
      g.shape(name, "jamb", "wall", [[x, a[1]], a, b, [x, b[1]]], 0, undefined, true);
      // The dark cheek between the Levels seam and the bright jamb belongs
      // to the room, not the sweep. Only the clear boundary is structural.
      const A = g.at(...a),
        B = g.at(...b);
      g.f.facet(
        name + ".seal",
        "seal",
        "cut",
        [-g.N[0], 0, -side],
        A,
        B,
        g.at(...b, reveal),
        g.at(...a, reveal),
        true,
      );
      const stripe = (k: number): readonly UV[] => [
        a,
        b,
        [b[0] + side * k, b[1]],
        [a[0] + side * k, a[1]],
      ];
      g.shape(name + ".edge", "bezel", "steel", stripe(0.34), reveal);
      if (g.f.lod !== 2) {
        g.shape(name + ".line", "seal", "jade", stripe(0.13), reveal + 0.008);
        if (i % 3 === 1)
          g.shape(name + ".lamp." + String(i), "indicator", "pilot", stripe(0.061), reveal + 0.017);
      }
    }
  }
  const roof = band - s.height;
  g.plate(
    id + ".header",
    "header",
    "wall",
    0,
    band - roof * 0.5,
    2 * half,
    roof,
    0,
    undefined,
    0,
    true,
  );
  g.plate(
    id + ".lintel",
    "header",
    "steel",
    centre,
    s.height + 0.243,
    s.width + 0.84,
    0.486,
    reveal + 0.04,
    0,
    0.11,
    true,
  );
  g.plate(
    id + ".cover",
    "seal",
    "jade",
    centre,
    s.height + 0.239,
    s.width * 0.79,
    0.49,
    reveal + 0.055,
    reveal + 0.04,
    0.04,
  );
  for (let i = 0; i < 4; i++)
    g.plate(
      id + ".entry." + String(i),
      "light",
      "warm",
      centre + (i - 1.5) * 0.245,
      s.height + 0.13,
      0.17,
      0.097,
      reveal + 0.067,
    );
}
/** The wide maintenance hatch is a closed secondary panel, not a promised
 * exit. The two scored leaves follow mirrored angles inside the lower belt.
 * A narrower cover shares the same algorithm, changing width and cut slope. */
function hatch(g: Plane, id: string, w: number, h: number, span: number) {
  const { lod } = g.f,
    wide = w > span * 0.4;
  const t = wide ? 0.35 : 0.18;
  g.plate(id, "hatch", "cut", 0, h / 2, w + 0.4, h, 0.105, 0, 0.08);
  for (const side of [-1, 1]) {
    const k = id + (side < 0 ? ".left" : ".right");
    const at = (x: number, y: number): UV => [side * (0.018 + x * w * 0.5), h * y];
    const points = [at(0, 0.004), at(1 - t, 0.004), at(1, 0.89), at(0.34, 0.977), at(0, 0.977)];
    g.shape(k, "leaf", "steel", points, 0.142, 0.105);
    if (lod < 2) {
      const stroke = (name: string, points: UV[], width: number, d: number, paint: Coating) => {
        for (let j = 1; j < points.length; j++)
          g.line(k + "." + name, "seal", paint, need(points[j - 1]), need(points[j]), width, d);
      };
      const upper = [
        at(0.05, 0.84),
        at(0.05, 0.58),
        at(0.24, 0.725),
        at(0.58, 0.68),
        at(0.71, 0.87),
      ];
      const lower = [
        at(0.06, 0.07),
        at(0.06, 0.48),
        at(0.225, 0.63),
        at(0.38, 0.55),
        at(0.37, 0.39),
        at(0.62, 0.068),
      ];
      for (const [j, branch] of [upper, lower].entries()) {
        stroke("groove." + String(j), branch, 0.091, 0.146, "cut");
        stroke("liner." + String(j), branch, 0.048, 0.15, "wall");
      }
      g.line(k + ".track", "rail", "jade", at(0.57, 0.27), at(0.87, 0.83), 0.096, 0.15);
    }
    for (const [j, x] of [0.11, 0.26].entries())
      g.plate(
        k + ".lamp." + String(j),
        "lens",
        "warm",
        side * x * w * 0.5,
        h * 0.882,
        0.123,
        0.156,
        0.171,
      );
  }
  // A bent brow and paired angled feet project clear of the sealed leaves.
  for (const side of [-1, 1]) {
    const k = id + (side < 0 ? ".left" : ".right");
    const u = w * 0.5;
    g.shape(
      k + ".foot",
      "brace",
      "wall",
      [
        [side * (u + 0.23), 0],
        [side * (u + 0.59), 0],
        [side * (u + 0.385), h],
        [side * (u + 0.09), h],
      ],
      0.72,
      0,
      true,
    );
    g.line(
      k + ".brow",
      "header",
      "white",
      [0, h + 0.135],
      [side * (u + 0.42), h - 0.127],
      0.275,
      0.51,
      0.16,
    );
    g.plate(k + ".plate", "trim", "jade", side * (u + 0.31), h * 0.52, 0.16, h * 0.41, 0.73);
    if (!lod)
      for (let j = 0; j < 3; j++)
        g.plate(
          k + ".sensor." + String(j),
          "indicator",
          "pilot",
          side * (u + 0.31),
          h * (0.39 + 0.12 * j),
          0.066,
          h * 0.068,
          0.74,
        );
  }
}
/** A recessed shield tray with two visible couplers and U-pipes. It is a
 * shallow optical cartridge; only the surrounding wall is a walk barrier. */
function well(g: Plane, key: string, x: number, y: number, w: number, h: number) {
  const { lod } = g.f;
  const tray = (t: number, d: number, paint: Coating) => {
    const at = (u: number, v: number): UV => [x + u * w * t, y + v * h * t];
    g.shape(
      key,
      "well",
      paint,
      [
        at(-0.5, 0.49),
        at(0.5, 0.49),
        at(0.5, 0.03),
        at(0.22, -0.49),
        at(-0.22, -0.49),
        at(-0.5, 0.03),
      ],
      d,
    );
  };
  tray(1, 0.065, "steel");
  tray(0.89, 0.073, "ink");
  if (lod === 2) return;
  for (const [j, v] of [-0.23, 0.23].entries()) {
    const k = key + ".coil." + String(j),
      p = x + w * v;
    g.plate(k, "hose", j ? "rim" : "brass", p, y + 0.116 * h, 0.082 * w, 0.48 * h, 0.108, 0.078);
    g.plate(k + ".collar", "latch", "steel", p, y + 0.192 * h, 0.138 * w, 0.077 * h, 0.134);
    if (!lod) {
      g.line(k + ".elbow", "hose", "rim", [p, y - 0.073 * h], [x, y - 0.272 * h], w * 0.045, 0.121);
      g.plate(k + ".pin", "indicator", "pilot", p, y + 0.28 * h, w * 0.041, h * 0.027, 0.143);
    }
  }
  g.plate(key + ".foot", "socket", "rim", x, y - h * 0.327, 0.25 * w, 0.167 * h, 0.15, 0.083);
}
/** @param g - Side stock. @param id - Upper wall bay. @param span -
 * Available horizontal extent. @param base - End of lower belt. @param cap -
 * Soffit underside. @param tank - Leave a plain physical mounting surface
 * for an independent pair of tanks. No attempt to model a tank here. */
function upper(g: Plane, id: string, span: number, base: number, cap: number, tank: boolean) {
  const {
    lod,
    p: { c },
  } = g.f;
  const h = cap - base,
    y = base + h * 0.5;
  g.plate(id, "fascia", "wall", 0, y, span, h, 0, undefined, 0, true);
  g.plate(id + ".stripe", "band", "jade", 0, base + 0.051 * h, span, 0.102 * h, 0.013);
  for (const side of [-1, 1]) {
    const x = side * span * 0.36,
      w = span * 0.079,
      k = id + (side < 0 ? ".left" : ".right");
    g.plate(k, "housing", "steel", x, base + 0.34 * h, w, h * 0.51, 0.112, 0.01, 0.018);
    g.plate(
      k + ".tip",
      "bezel",
      "white",
      x,
      base + 0.49 * h,
      w * 0.71,
      h * 0.165,
      0.26,
      0.112,
      0.06,
    );
    g.plate(k + ".mark", "band", "jade", x, base + 0.487 * h, w * 0.72, h * 0.077, 0.273);
    if (lod !== 2)
      for (const [j, t] of [-1, 1].entries()) {
        const hatch = k + ".intake." + String(j);
        g.plate(
          hatch,
          "duct",
          "ink",
          x + t * w * 0.191,
          base + 0.255 * h,
          w * 0.291,
          h * 0.231,
          0.135,
        );
        if (lod === 0)
          for (let i = 0; i < 2; i++)
            g.plate(
              hatch + ".blade." + String(i),
              "slat",
              "cut",
              x + t * w * 0.191 + (i - 0.5) * w * 0.114,
              base + 0.255 * h,
              0.012,
              h * 0.226,
              0.152,
            );
      }
    if (tank) continue;
    const vx = side * span * 0.133,
      vy = base + 0.411 * h,
      vw = span * 0.12,
      vh = h * 0.345;
    const point = (a: number, b: number): UV => [vx + vw * a, vy + vh * b];
    g.shape(
      k + ".exhaust",
      "vent",
      "ink",
      [
        point(-0.31, -0.5),
        point(0.31, -0.5),
        point(0.5, 0.245),
        point(0.31, 0.5),
        point(-0.31, 0.5),
        point(-0.5, 0.245),
      ],
      0.124,
      0.008,
    );
    const n = lod === 2 ? 2 : lod === 1 ? Math.ceil(c.ventRows * 0.61) : c.ventRows;
    for (let j = 0; j < n; j++) {
      // Decimate actual blade indices. The middle five of an eight-blade
      // bank would slide if the reduced count were used to recalculate pitch.
      const blade = Math.round((j * (c.ventRows - 1)) / (n - 1)),
        v = (blade + 0.5) / c.ventRows;
      g.plate(
        k + ".blade." + String(blade),
        "slat",
        "cut",
        vx,
        vy + vh * (v - 0.5),
        vw * (0.52 + 0.3 * Math.sin(Math.PI * v)),
        (vh * 0.36) / c.ventRows,
        0.17,
        lod ? undefined : 0.124,
      );
    }
  }
  // The room's ceiling turns under the upper wall. A slanted gusset
  // bridges the gap between the last vent and its transverse return. The
  // contact backing stays vertical; these shallow cassettes never touch the
  // tank reservation or reduce the walkable floor. Stock is bounded to 1.5 m.
  const lo = Math.max(base + 0.592 * h, tank ? base + 0.102 * h + 3.94 : base);
  const dy = g.f.p.top + 0.23 - lo;
  if (dy > 0.19) {
    const depth = Math.min(1.36, dy * 1.18),
      length = Math.hypot(depth, dy),
      tx = (g.N[0] * depth) / length;
    const slope = new Plane(
      g.f,
      g.at(0, lo, 0.018),
      fore,
      [tx, dy / length, 0],
      [(g.N[0] * dy) / length, -depth / length, 0],
    );
    slope.plate(id + ".haunch", "soffit", "rim", 0, length * 0.5, span, length, 0);
    for (let i = 0; i < c.outriggers; i++) {
      const u = ((i + 0.5) / c.outriggers - 0.5) * span;
      const k = id + ".brace." + String(i),
        w = Math.min(0.826, (span / c.outriggers) * 0.416);
      slope.plate(k, "band", "ink", u, length * 0.5, w, length, 0.022);
      slope.plate(k + ".band", "trim", "brass", u, length * 0.5, 0.18 * w, length, 0.024);
      for (const a of [-1, 1]) {
        const side = k + ".guide." + String(a + 1);
        slope.plate(
          side,
          "light",
          "warm",
          u + a * w * 0.291,
          length * 0.244,
          w * 0.22,
          length * 0.131,
          0.036,
        );
        if (lod !== 2)
          slope.plate(
            side + ".high",
            "light",
            "warm",
            u + a * w * 0.291,
            length * 0.766,
            w * 0.22,
            length * 0.131,
            0.036,
          );
      }
    }
  }
  // Dark upper haunch framing with thin warm pairs at the shoulder.
  const e = h * 0.215;
  g.plate(id + ".header", "header", "rail", 0, cap - e / 2, span, e, 0.42, 0, 0, true);
  for (let j = 0; j < c.outriggers; j++) {
    const x = span * ((j + 0.5) / c.outriggers - 0.5),
      k = id + ".strap." + String(j);
    g.plate(k, "band", "cut", x, cap - e * 0.5, 0.48, e, 0.443);
    if (lod < 2)
      for (let i = 0; i < 2; i++)
        g.plate(
          k + ".guide." + String(i),
          "light",
          "warm",
          x,
          cap - e * (0.33 + 0.38 * i),
          0.158,
          0.095,
          0.46,
        );
  }
}
/** @param f - Shared writer. @param bay - Actual receiving plate. All
 * structural openings, ribs, decorative grooves and carriers belong to this
 * one panel. No cutaway or LOD choice can fill the pedestrian hole. */
export function wallBay(f: Foundry, bay: BayPlan) {
  const { p, lod } = f,
    { c, pitch, band, h } = p,
    side = bay.side;
  const g = new Plane(f, [p.x * side, 0, bay.centre], fore, up, [-side, 0, 0]);
  const id = "main." + bay.name;
  f.partAt(id, "bay", g.origin);
  const U = pitch / 2,
    mid = band - 0.59;
  const wide = bay.i % c.hatchEvery === 0;
  const width =
    bay.door?.socket.width ?? Math.min(pitch * (wide ? 0.56 : 0.226), wide ? 6.7 : 2.39);
  const height = bay.door?.socket.height ?? Math.min(mid * 0.72, wide ? 4.05 : 3.28);
  const centre = bay.door ? bay.door.socket.at[2] - bay.centre : 0;
  if (bay.door) openCrew(g, id + ".portal", bay.door.socket, centre, U, mid);
  else {
    g.plate(id + ".lower", "panel", "wall", 0, mid * 0.5, pitch, mid, 0, undefined, 0, true);
    hatch(g, id + ".hatch", width, height, pitch);
  }
  g.plate(id + ".belt", "band", "rim", 0, mid + 0.295, pitch, 0.59, 0.08, 0, 0, true);
  if (lod !== 2) {
    // Fine panel lines separate replaceable lower plates and highlight the
    // transition to the deeper fascia. None becomes an orphan collision edge.
    g.plate(id + ".lip", "trim", "steel", 0, mid + 0.11, pitch, 0.076, 0.088);
    for (let i = 0; i < 8; i++)
      g.plate(
        id + ".bolt." + String(i),
        "fastener",
        "cut",
        pitch * ((i + 0.5) / 8 - 0.5),
        mid + 0.039,
        0.094,
        0.038,
        0.093,
      );
  }
  const upperEdge = height + 0.63,
    v = mid - upperEdge;
  if (v > 0.16) {
    g.plate(id + ".return", "grille", "cut", centre, mid - v * 0.39, width + 0.57, v * 0.53, 0.096);
    const n = lod === 2 ? 0 : lod ? 7 : 17;
    for (let i = 0; i < n; i++) {
      const slat = Math.round((16 * i) / (n - 1));
      g.plate(
        id + ".return." + String(slat),
        "slat",
        "rim",
        centre + ((slat - 8) * width) / 17,
        mid - v * 0.39,
        0.037,
        v * 0.48,
        0.119,
      );
    }
  }
  for (const side of [-1, 1]) {
    const end = centre + side * (width / 2 + 0.68);
    const available = U - (side < 0 ? Math.max(0.56, c.jamb + 0.07) : 0.51) - side * end;
    const n = Math.ceil(c.covers / 2) - (c.covers % 2 === 1 && side > 0 ? 1 : 0);
    if (available > 0.51)
      for (let j = 0; j < n; j++)
        well(
          g,
          id + ".shield." + String(side + 1) + "." + String(j),
          end + (side * (j + 0.5) * available) / n,
          height * 0.615,
          (0.89 * available) / n,
          Math.min(height * 0.692, 2.8),
        );
  }
  // One shoe at each division, wholly within its own bay. The stepped
  // outline and the small face plates are separate from the portal trim.
  const x = -U + c.jamb * 0.5 + 0.035;
  const k = id + ".column";
  g.plate(k, "post", "steel", x, band * 0.506, c.jamb, band * 1.012, c.foot, 0, 0.061, true);
  g.plate(
    k + ".gutter",
    "well",
    "cut",
    x,
    band * 0.51,
    c.jamb * 0.37,
    band * 0.984,
    c.foot + 0.017,
  );
  if (lod !== 2)
    for (let j = 0; j < 5; j++) {
      const y = (0.135 + j * 0.18) * band;
      g.plate(
        k + ".pin." + String(j),
        "fastener",
        "white",
        x,
        y,
        c.jamb * 0.233,
        0.181,
        c.foot + 0.026,
        undefined,
        0.053,
      );
    }
  upper(g, id + ".upper", pitch, band, h, bay.tank);
}
