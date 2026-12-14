import { section, type Aperture } from "@scenurgy/levels-pack";
import type { Vec2 } from "@scenurgy/contracts";
import { at, bevel, deck, oval, type LiftStock, type Plane, type Loop } from "./stock";
import type { Paint } from "./identity";

/** The INTERNAL retracting hatch is wider at the crown than an arch.
 * Only the short throat between hood and cabin uses it: every route-facing
 * opening still uses the unmodified profile supplied by Levels. A common
 * contour drives the two leaves, their continuous threshold and both walls. */
export interface LiftAperture extends Aperture {
  readonly corner?: number;
}
function contour(a: LiftAperture) {
  if (a.corner === undefined) return section(a);
  const r = a.width * a.corner,
    x = -a.width / 2;
  const jamb: Vec2[] = [0, 0.15, 0.36, 0.57].map((f) => [x, f * a.height]);
  // Preserve the fold landmarks above. The largest radius remains below
  // 43% of any admissible height, hence no inverted shoulder segment.
  for (let i = 0; i <= 6; i++) {
    const theta = (i * Math.PI) / 12;
    jamb.push([x + r * (1 - Math.cos(theta)), a.height - r * (1 - Math.sin(theta))]);
  }
  return [
    ...jamb,
    ...jamb
      .slice()
      .reverse()
      .map(([u, v]): Vec2 => [-u, v]),
  ];
}
/** The inner contour comes straight from Levels, including its sill chord.
 * Both wall halves fill *up to* the void, face by face, with the very same
 * triangles used for contact. Only the outer trim expands: a socket that
 * looks usable but has a reduced crown or blocked sill is not a match.
 * @param p - Wall centre on the finished floor, normal facing the room.
 * @param half - Distance from aperture centre to its bounding wall edge. */
export function surround(
  m: LiftStock,
  p: Plane,
  id: string,
  a: LiftAperture,
  half: number,
  h: number,
  trim: number,
) {
  const c = contour(a),
    n = c.length / 2;
  const owner = id + ".opening";
  m.ownerPart(owner, "entry");
  for (const sign of [-1, 1]) {
    for (let i = 0; i < n - 1; i++) {
      const [x, y] = at(c, i),
        [u, v] = at(c, i + 1);
      m.skin(
        owner,
        "entry",
        "plate",
        p.n,
        p.p(-sign * x, y),
        p.p(sign * half, y),
        p.p(sign * half, v),
        p.p(-sign * u, v),
        "both",
      );
    }
  }
  if (h > a.height)
    m.rect(p, owner, "entry", "plate", 0, (h + a.height) / 2, 2 * half, h - a.height, 0, "both");
  // A projected, rounded collar is a surface feature, not a narrower collision
  // frame. Successive open contours never run a raised sill across the floor.
  const edge = (r: number): Loop =>
    c.map(([x, y]): Vec2 => [x * (1 + (2 * r) / a.width), y * (1 + r / a.height)]);
  const band = (r: number, s: number, d: number, e: number, paint: Paint) => {
    const l = edge(r),
      q = edge(s);
    for (let i = 0; i < c.length - 1; i++) {
      m.skin(
        id + ".rim",
        "frame",
        paint,
        p.n,
        p.p(...at(l, i), d),
        p.p(...at(l, i + 1), d),
        p.p(...at(q, i + 1), e),
        p.p(...at(q, i), e),
      );
    }
  };
  band(0, trim * 0.22, 0.01, 0.085, "seam");
  band(trim * 0.22, trim * 0.87, 0.085, 0.1, "frame");
  band(trim * 0.87, trim, 0.1, 0.007, "slate");
}

/** Along the approach each station of the hood has a corresponding
 * back edge in the car. Neither the portal nor the floor has a hidden quad.
 * This physical sill is the only floor between the bank and the car. */
export function reveal(m: LiftStock, p: Plane, id: string, a: LiftAperture, depth: number) {
  const points = contour(a),
    low = at(points, 0);
  for (let i = 0; i < points.length - 1; i++) {
    const A = at(points, i),
      B = at(points, i + 1);
    const toward = p.p(-(A[0] + B[0]) / 2, a.height * 0.45 - (A[1] + B[1]) / 2);
    m.skin(
      id + ".throat",
      "frame",
      "frame",
      [toward[0] - p.at[0], toward[1] - p.at[1], toward[2] - p.at[2]],
      p.p(...A),
      p.p(...B),
      p.p(...B, -depth),
      p.p(...A, -depth),
      "both",
    );
  }
  const sill = deck(p.at);
  m.rect(sill, id + ".sill", "threshold", "bright", 0, depth / 2, -2 * low[0], depth, 0, "both");
  if (m.lod < 2)
    for (const v of [0.23, 0.76])
      m.rect(sill, id + ".sill", "threshold", "frame", 0, depth * v, -2 * low[0], 0.018, 0.002);
}

/** A split is only painted inside the opening. The backing contact is
 * continuous across its centre even where the zigzag seal changes direction.
 * A missing car cannot accidentally result in an open shaft. */
export function hatch(m: LiftStock, p: Plane, id: string, a: LiftAperture, depth: number) {
  const r = contour(a),
    w = a.width,
    h = a.height,
    s = p.move(0, 0, -depth * 0.52);
  const fold = (y: number) => w * (Math.max(0, Math.min(1, (y / h - 0.36) / 0.21)) - 0.5) * -0.32;
  for (let i = 0; i < r.length / 2 - 1; i++) {
    const [x, y] = at(r, i),
      [u, v] = at(r, i + 1),
      l = fold(y),
      q = fold(v);
    for (const k of [-1, 1]) {
      const leaf = id + (k < 0 ? ".left" : ".right");
      m.skin(
        leaf,
        "leaf",
        k < 0 ? "frame" : "slate",
        s.n,
        s.p(-k * x, y),
        s.p(l, y),
        s.p(q, v),
        s.p(-k * u, v),
        "both",
      );
    }
    // Do not overlap two door leaves: this narrow dark seal bridges the
    // optical split as a positive-width, individually selectable strip.
    m.skin(
      id + ".lock",
      "latch",
      "seam",
      s.n,
      s.p(l - 0.018, y, 0.004),
      s.p(l + 0.018, y, 0.004),
      s.p(q + 0.018, v, 0.004),
      s.p(q - 0.018, v, 0.004),
    );
  }
  for (const sign of [-1, 1]) {
    const leaf = id + (sign < 0 ? ".left" : ".right");
    const tab = s.move(w * sign * 0.286, h * (sign < 0 ? 0.27 : 0.72), 0.006);
    m.pad(
      tab,
      leaf + ".plate",
      "lining",
      sign < 0 ? "slate" : "plate",
      w * 0.25,
      h * 0.36,
      0.027,
      0.045,
    );
    const latch = s.move(w * sign * 0.29, h * (sign < 0 ? 0.77 : 0.23), 0.007);
    m.pad(latch, leaf + ".latch", "latch", "seam", w * 0.143, h * 0.233, 0.018, 0.025);
    if (m.lod !== 2) {
      m.rect(latch, leaf + ".latch", "latch", "frame", 0, 0, w * 0.105, h * 0.21, 0.021);
      for (const d of [-1, 1])
        m.rect(tab, leaf + ".plate", "lining", "bright", d * w * 0.1, 0, 0.012, h * 0.285, 0.032);
    }
  }
}

/** The cyan bar, raised arrows and round terminal lamps are visually
 * independent from the two tall filter housings. These are static status
 * markings, not a promise that a simulation is running. */
export function header(m: LiftStock, p: Plane, id: string, door: Aperture, h: number) {
  const slot = h - door.height - 0.39,
    unit = slot * 0.79;
  const W = Math.min(door.width * 0.96, slot * 1.23);
  const s = p.move(0, door.height + 0.32 + slot * 0.5, 0.008);
  m.pad(s, id + ".hood", "shade", "frame", W * 1.08, unit * 1.13, 0.082, 0.24, 2);
  m.pad(s.move(0, 0, 0.083), id + ".hood", "shade", "slate", W, unit * 1.084, 0.026, 0.23, 2);
  for (const k of [-1, 1]) {
    const key = id + (k < 0 ? ".port" : ".starboard"),
      x = k * W * 0.312;
    const vent = s.move(x, unit * 0.072, 0.11),
      vw = W * 0.219,
      vh = unit * 0.748;
    m.pad(vent, key + ".filter", "vent", "frame", vw, vh, 0.054, vw * 0.39, m.lod === 0 ? 4 : 1);
    m.pad(
      vent.move(0, 0, 0.055),
      key + ".filter",
      "vent",
      "seam",
      vw * 0.79,
      vh * 0.91,
      0.009,
      vw * 0.32,
      2,
    );
    const count = m.lod === 2 ? 3 : m.lod === 1 ? Math.min(5, m.c.grilleCount) : m.c.grilleCount;
    for (let i = 0; i < count; i++) {
      m.rect(
        vent,
        key + ".filter",
        "vent",
        "slate",
        0,
        (-0.314 + ((i + 0.5) * 0.555) / count) * vh,
        vw * 0.69,
        (vh * 0.34) / count,
        0.068,
      );
    }
    if (m.lod !== 2)
      for (let i = -1; i <= 1; i++) {
        const x = i * vw * 0.205;
        m.rect(
          vent,
          key + ".contacts",
          "collar",
          "brass",
          x,
          vh * 0.339,
          vw * 0.077,
          vh * 0.117,
          0.072,
        );
        m.rect(
          vent,
          key + ".contacts",
          "collar",
          "bright",
          x,
          vh * 0.373,
          vw * 0.097,
          vh * 0.034,
          0.076,
        );
      }
    const bulb = s.move(0, k * unit * 0.412, 0.113),
      radius = Math.min(W, unit) * 0.063;
    m.fill(
      bulb,
      key + ".tip",
      "gauge",
      "frame",
      oval(radius * 1.42, radius * 1.42, m.sides),
      0.018,
    );
    m.fill(bulb, key + ".tip", "gauge", "warm", oval(radius, radius, m.sides), 0.023);
  }
  const bar = s.move(0, 0, 0.112),
    bw = W * 0.115;
  m.pad(bar, id + ".arrow", "gauge", "seam", bw * 1.6, unit * 0.666, 0.017, bw * 0.36);
  m.fill(bar, id + ".arrow", "gauge", "cyan", bevel(bw, unit * 0.62, bw * 0.26), 0.023);
  for (let i = 0; i < m.c.arrows; i++) {
    const step = (unit * 0.52) / m.c.arrows,
      y = (i - (m.c.arrows - 1) / 2) * step;
    for (const k of [-1, 1]) {
      const dx = k * bw * 0.445;
      m.skin(
        id + ".arrow",
        "gauge",
        "frame",
        bar.n,
        bar.p(0, y + 0.16 * step, 0.027),
        bar.p(dx, y - 0.21 * step, 0.027),
        bar.p(dx, y - 0.33 * step, 0.027),
        bar.p(0, y + 0.04 * step, 0.027),
      );
    }
  }
}
