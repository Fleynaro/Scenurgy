import type { TowerPlan } from "./controls";
import { Frame, type Stock, up, down } from "./stock";

/** @param s - Batched writer. @param f - Wall plane, normal pointing out.
 * @param key - Opening owner. @param x - Horizontal centre in metres.
 * @param from - Lower sill. @param to - Crown. @param width - Width at the sill.
 * @param taper - Fraction of width given back to the upper arch spandrels.
 * Every glass course actually ends on its curved jamb, not behind a decal. */
function windowPane(
  s: Stock,
  f: Frame,
  key: string,
  x: number,
  from: number,
  to: number,
  width: number,
  taper: number,
) {
  const h = to - from,
    v = width / 2;
  const n = s.lod === 0 ? 14 : s.lod === 1 ? 8 : 4;
  const p = (k: number, side: number, extra = 0, depth = 0) => {
    const t = k / n;
    // The lambda term rounds both corners of a tapered reveal without
    // pulling the surrounding lintel below the requested pane height.
    const m = Math.min(t, 1 - t),
      round = 0.14 * Math.max(0, 1 - m / 0.19) ** 2;
    return f.point(
      x + side * (v * (0.94 - taper * (t * t * (3 - 2 * t)) - round) + extra),
      from + h * t,
      depth,
    );
  };
  const inside = f.dir(0, 0, -1),
    edge = Math.min(0.047, v * 0.036);
  s.name(key, "glass", f.point(x, (from + to) / 2, 0));
  for (let k = 0; k < n; k++) {
    s.skin(key, "glass", "glass", inside, [p(k, -1), p(k, 1), p(k + 1, 1), p(k + 1, -1)]);
    for (const side of [-1, 1]) {
      const a = p(k, side),
        b = p(k + 1, side),
        c = p(k + 1, side, edge, -0.045),
        d = p(k, side, edge, -0.045);
      const outer = (j: number) => f.point(x + side * v, from + (h * j) / n, -0.045);
      const name = key + (side < 0 ? ".left" : ".right");
      s.skin(name, "frame", "rim", inside, [a, b, c, d]);
      s.skin(name + ".wing", "mullion", "shade", inside, [d, c, outer(k + 1), outer(k)]);
    }
  }
}

/** @param s - Resident. @param f - Tangent plane of a single window.
 * @param k - Bay address. @param p - Geometry solved before drawing.
 * Keep the physical wind wall a fixed collider through both tiers; glass
 * optical response is transmissive rather than a hole in the pressure shell. */
function glazing(s: Stock, f: Frame, k: string, p: TowerPlan) {
  const { c, half } = p,
    h = c.height,
    cap = h * (1 - c.crown),
    bottom = c.sill,
    span = half * 2;
  s.name(k, "bay", f.origin);
  s.skin(
    k,
    "bay",
    "glass",
    f.dir(0, 0, -1),
    [f.point(-half, 0, 0), f.point(half, 0, 0), f.point(half, h, 0), f.point(-half, h, 0)],
    "contact",
  );
  s.box(k + ".sill", "sill", "stone", f.shift(0, bottom / 2, -0.055), span, bottom, 0.18);
  s.box(k + ".cap", "header", "ceiling", f.shift(0, (h + cap) / 2, -0.05), span, h - cap, 0.17);
  for (const [label, y] of [
    ["sill", bottom],
    ["cap", cap],
  ] as const)
    s.box(k + "." + label + ".lip", "trim", "rim", f.shift(0, y, -0.105), span, 0.065, 0.16);
  if (c.clerestory) {
    const rail = bottom + (cap - bottom) * c.rail,
      thick = Math.min(0.25, 0.08 * (cap - bottom));
    windowPane(s, f, k + ".lower", 0, bottom, rail - thick / 2, span, 0);
    s.box(k + ".rail", "rail", "shade", f.shift(0, rail, -0.1), span, thick, 0.23);
    if (!s.lod)
      s.box(
        k + ".rail.trim",
        "trim",
        "steel",
        f.shift(0, rail - thick * 0.19, -0.22),
        span,
        0.026,
        0.028,
      );
    for (const sign of [-1, 1])
      windowPane(
        s,
        f,
        k + (sign > 0 ? ".east" : ".west"),
        (sign * half) / 2,
        rail + thick / 2,
        cap,
        half,
        c.taper,
      );
  } else windowPane(s, f, k + ".lower", 0, bottom, cap, span, 0);
}

/** @param s - Current writer. @param f - Datum at the polygon vertex.
 * @param key - Stable pier address. Exposed drum flutes, dark structural
 * shoulders and the clasp around the shaft are separate optical targets.
 * Contact uses one box spanning the true shaft projection at every level. */
function pier(s: Stock, f: Frame, key: string) {
  const { height: h, pier: w, flutes } = s.c;
  s.name(key, "pier", f.origin);
  const shell = f.shift(0, h / 2, -0.23 * w);
  s.box(key, "pier", "shade", shell, w * 2, h, w * 1.12);
  s.box(key, "pier", "stone", f.shift(0, h / 2, -0.44 * w), 2 * w, h, 1.64 * w, "contact");
  const n = s.lod === 0 ? 32 : s.lod === 1 ? 18 : 10;
  const radius = 0.64 * w,
    axis = f.shift(0, 0, -w * 0.69);
  const normal = (a: number) => f.dir(Math.sin(a), 0, -Math.cos(a));
  // The cylinder emerges from the wall only over its inner half; side
  // returns carry across the tangent plane to close the base of the shaft.
  const point = (a: number, y: number, r = radius) =>
    axis.point(r * Math.sin(a), y, -r * Math.cos(a));
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i / n - 0.5),
      b = Math.PI * ((i + 1) / n - 0.5);
    s.skin(
      key + ".shaft",
      "shaft",
      "steel",
      normal((a + b) / 2),
      [point(a, 0), point(b, 0), point(b, h), point(a, h)],
      "visual",
      (v) => [v[0] - axis.origin[0], 0, v[2] - axis.origin[2]],
    );
    if (s.lod !== 2)
      for (const sign of [-1, 1]) {
        const base = sign > 0 ? h : 0,
          level = (t: number) => base - sign * (0.008 + Math.pow(Math.cos(t), 0.56) * 0.107) * h;
        s.skin(key + (sign > 0 ? ".crown" : ".foot"), "trim", "rim", normal((a + b) / 2), [
          point(a, base, radius + 0.01),
          point(b, base, radius + 0.01),
          point(b, level(b), radius + 0.01),
          point(a, level(a), radius + 0.01),
        ]);
      }
  }
  if (s.lod !== 2)
    for (let i = 0; i < flutes; i++) {
      const centre = Math.PI * ((i + 0.5) / flutes - 0.5),
        a = centre - (0.17 * Math.PI) / flutes,
        b = centre + (0.17 * Math.PI) / flutes;
      const y = h * 0.118;
      s.skin(key + ".flute." + String(i), "flute", "rim", normal(centre), [
        point(a, y, radius + 0.012),
        point(b, y, radius + 0.012),
        point(b, h - y, radius + 0.012),
        point(a, h - y, radius + 0.012),
      ]);
    }
  // The pale inset flanking each shaft is a pair of pointed-on-both-ends
  // spandrels. Unlike an annular ring, this motif still reads at low detail.
  for (const side of [-1, 1]) {
    const face = (x: number, y: number) => f.point(side * x * w, y * h, -0.806 * w);
    const suffix = key + (side > 0 ? ".right" : ".left");
    s.skin(suffix, "trim", "stone", f.dir(0, 0, -1), [
      face(0.68, 0.18),
      face(0.91, 0.05),
      face(0.91, 0.95),
      face(0.68, 0.82),
    ]);
  }
}

/** @param s - Writer. @param f - Chamber-side threshold plane. @param p - Drum.
 * The visible arch reaches above the rectangular public clearance envelope,
 * then returns to the precise square Levels socket at the outer frame. */
function passage(s: Stock, f: Frame, p: TowerPlan) {
  const { c, half } = p,
    w = c.doorWidth / 2,
    h = c.doorHeight,
    l = c.throat,
    k = "tower.entry";
  const head = h + 0.35;
  s.name(k, "entry", f.origin);
  for (const sign of [-1, 1]) {
    const j = k + (sign > 0 ? ".east" : ".west");
    s.box(
      j,
      "jamb",
      "stone",
      f.shift((sign * (half + w)) / 2, c.height / 2, l / 2),
      half - w,
      c.height,
      l,
      "both",
    );
    const x = sign * (w + 0.155);
    s.box(j + ".trim", "trim", "rim", f.shift(x, h / 2, -0.06), 0.26, h, 0.12);
    const lamp = f.shift(x, h * 0.51, -0.13);
    s.box(j + ".case", "lamp", "onyx", lamp, 0.205, 0.47, 0.13);
    for (const i of [-1, 1])
      s.box(
        j + (i > 0 ? ".litA" : ".litB"),
        "diffuser",
        "light",
        lamp.shift(i * 0.039, 0, -0.071),
        0.05,
        0.268,
        0.02,
      );
    if (!s.lod)
      for (const i of [-1, 1]) {
        const lip = lamp.shift(0, i * 0.209, -0.074);
        s.box(j + (i > 0 ? ".top" : ".bottom"), "trim", "gold", lip, 0.189, 0.023, 0.024);
      }
  }
  // The throat's floor top is the actual navigation reference, with no
  // gap or height shim between the polygon floor and the sweep's first face.
  s.box(k + ".sill", "floor", "tile", f.shift(0, -0.09, l / 2), 2 * w, 0.18, l, "both");
  s.box(
    k + ".lintel",
    "header",
    "stone",
    f.shift(0, (head + c.height) / 2, l / 2),
    2 * w,
    c.height - head,
    l,
    "both",
  );
  s.box(
    k + ".cap",
    "header",
    "stone",
    f.shift(0, (head + h) / 2, l * 0.77),
    2 * w,
    head - h,
    l * 0.46,
    "both",
  );
  const n = s.lod === 0 ? 20 : s.lod === 1 ? 12 : 6;
  const arch = (a: number, z: number, d = 0) =>
    f.point((w + d) * Math.sin(a), h + (0.33 + d) * Math.cos(a), z);
  for (let i = 0; i < n; i++) {
    const a = (i / n - 0.5) * Math.PI,
      b = ((i + 1) / n - 0.5) * Math.PI;
    const fill = (t: number) => f.point(w * Math.sin(t), head, 0);
    s.skin(k + ".arch", "frame", "stone", f.dir(0, 0, -1), [
      arch(a, 0),
      arch(b, 0),
      fill(b),
      fill(a),
    ]);
    s.skin(k + ".arch", "frame", "steel", down, [
      arch(a, 0),
      arch(b, 0),
      arch(b, l * 0.54),
      arch(a, l * 0.54),
    ]);
    s.skin(k + ".arch.trim", "trim", "rim", f.dir(0, 0, -1), [
      arch(a, -0.007),
      arch(b, -0.007),
      arch(b, -0.037, 0.11),
      arch(a, -0.037, 0.11),
    ]);
  }
  if (c.shield > 0) {
    // A tiny positive shield value must still put the lower vertex below
    // the top. Keep 75 mm below the soffit and 10 cm above the arch.
    const high = c.height - 0.075,
      low = high - (high - head - 0.1) * c.shield;
    for (const sign of [-1, 1]) {
      const a = (x: number, t: number, z = -0.12) =>
        f.point(sign * x * half, low + (high - low) * t, z);
      s.skin(k + ".shield", "shield", "door", f.dir(0, 0, -1), [
        a(0, 0),
        a(0.35, 0),
        a(0.52, 0.24),
        a(0, 0.24),
      ]);
      s.skin(k + ".shield", "shield", "door", f.dir(0, 0, -1), [
        a(0, 0.24),
        a(0.52, 0.24),
        a(0.52, 1),
        a(0, 1),
      ]);
      s.skin(k + ".shield", "shield", "door", f.dir(0, 0, -1), [
        a(0.52, 0.24),
        a(0.76, 0.32),
        a(0.76, 1),
        a(0.52, 1),
      ]);
      s.skin(k + ".shield.trim", "trim", "steel", f.dir(0, 0, -1), [
        a(0.28, 0, -0.126),
        a(0.35, 0, -0.126),
        a(0.46, 0.16, -0.126),
        a(0.39, 0.16, -0.126),
      ]);
    }
  }
}

/** @param s - Batched writer. @param p - Admitted regular polygon.
 * The projection in front of the gate is a display-only cut, not a second
 * passage; visual, contact, socket and port datum all use the same chord. */
export function drum(s: Stock, p: TowerPlan) {
  const { c, centreZ, angle, half } = p;
  for (let i = 0; i < c.bays; i++) {
    const theta = i * 2 * angle,
      axis = new Frame([0, 0, centreZ], theta),
      f = axis.shift(0, 0, c.radius);
    const a = f.point(-half, 0, 0),
      b = f.point(half, 0, 0),
      key = "tower.bay." + String(i);
    s.peel = false;
    s.skin(
      "tower.floor.tile." + String(i),
      "tile",
      i % 2 ? "alternate" : "tile",
      up,
      [axis.origin, a, b],
      "both",
    );
    s.skin("tower.floor.edge", "trim", "shade", axis.dir(0, 0, 1), [
      a,
      b,
      f.point(half, -0.18, 0),
      f.point(-half, -0.18, 0),
    ]);
    s.skin("tower.floor.base", "floor", "shade", down, [
      axis.point(0, -0.18, 0),
      f.point(half, -0.18, 0),
      f.point(-half, -0.18, 0),
    ]);
    s.peel = true;
    s.skin(
      "tower.ceiling",
      "ceiling",
      "ceiling",
      down,
      [axis.point(0, c.height, 0), f.point(-half, c.height, 0), f.point(half, c.height, 0)],
      "both",
    );
    s.peel = Math.cos(theta) > 0.35;
    if (i === 0) passage(s, f, p);
    else glazing(s, f, key, p);
    s.peel = Math.cos(theta + angle) > 0.35;
    pier(s, new Frame(b, theta + angle), "tower.pier." + String(i));
  }
  s.peel = false;
}
