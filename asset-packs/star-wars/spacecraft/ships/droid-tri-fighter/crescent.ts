import type { Vec3 } from "@scenurgy/contracts";
import { add, front, mid, mul, radians, sub, tau } from "../../shared/sheet-metal";
import { fin, side, sides, spire, type Put, type Sample, type Sector, type Stock } from "./drawing";
import type { TriControls as P } from "./parameters";

/** A station is a ray in a stretched ellipse. Use the same angle for
 * armour, comb teeth and painted panels: sweeping the forward lip leaves
 * neither the markings nor its root behind. @param p - Edited controls.
 * @param f - One of three identical local charts. @returns Drawing chart. */
export function chart(p: P, f: Sector) {
  const gap = radians(p.opening),
    width = 0.301 * p.width;
  const yz = (theta: number, v: number, x = 0): Vec3 => {
    const z = (theta < 0 ? 1 : p.reach / 100) * (182 + 102 * v) * Math.sin(theta),
      r = (1 + (p.radial / 100 - 1) * Math.cos(theta) ** 2) * (169 + 83 * v) * Math.cos(theta);
    return f.at(x, r, z);
  };
  return { gap, width, yz };
}
type Point = ReturnType<typeof chart>["yz"];
/** @param s - Active owner. @param f - Sector orientation. @param at -
 * Parametric chart. @param t0 - First station (radians). @param t1 - Last.
 * @param a - Inside fraction. @param b - Outside fraction. @param x - Half
 * thickness. @param count - Number of curved strips. The two broad cheeks,
 * inward and outward rolls and both end returns form closed solid stock. */
function sweep(
  s: Stock,
  f: Sector,
  at: Point,
  t0: number,
  t1: number,
  a: number,
  b: number,
  x: number,
  count: number,
) {
  const station = (i: number) => t0 + ((t1 - t0) * i) / count;
  const normal = (t: number) => {
    // Differentiating the actual path captures the flattening at its
    // outside end. The outward unit-length normalization happens in Facets.
    const d = sub(at(t + 0.0001, b), at(t - 0.0001, b));
    return add(mul(f.radial, d[2]), mul(front, -(d[0] * f.radial[0] + d[1] * f.radial[1])));
  };
  for (let i = 0; i < count; i++) {
    const t = station(i),
      u = station(i + 1);
    for (const sign of sides) {
      const k = sign * x;
      s.sheet(mul(f.tangent, sign), at(t, a, k), at(t, b, k), at(u, b, k), at(u, a, k));
      const v = sign > 0 ? b : a,
        A = at(t, v, -x),
        B = at(t, v, x);
      s.sheet(mul(normal(t), sign), A, B, at(u, v, x), at(u, v, -x), (corner) =>
        mul(normal(corner === A || corner === B ? t : u), sign),
      );
    }
  }
  for (const sign of sides) {
    const t = sign < 0 ? t0 : t1;
    s.sheet(
      sub(at(t, 0.5), at(t - sign * 0.01, 0.5)),
      at(t, a, -x),
      at(t, b, -x),
      at(t, b, x),
      at(t, a, x),
    );
  }
}
/** @param s - Current decal. @param f - Sector frame. @param at - Ellipse.
 * @param dir - Side of the plate. @param x - Separation in drawing units.
 * @param start - Angular start. @param end - Angular stop. @param a - Inner
 * inset. @param b - Outer extent. @param steps - Sample count. Markings
 * never carry structural load, so only their outward face is emitted. */
function stripe(
  s: Stock,
  f: Sector,
  at: Point,
  dir: number,
  x: number,
  start: number,
  end: number,
  a: number,
  b: number,
  steps: number,
) {
  const station = (i: number) => start + ((end - start) * i) / steps;
  for (let i = 0; i < steps; i++) {
    const t = station(i),
      u = station(i + 1),
      d = dir * x;
    s.sheet(mul(f.tangent, dir), at(t, a, d), at(t, b, d), at(u, b, d), at(u, a, d));
  }
}
/** @param p - Independent paint and marking choices. @param put - Recorder.
 * @param f - Sector. @param n - Tessellation. @param bow - Front or back.
 * @param dir - Local cheek. Keep a broad bare-metal edge like the reference,
 * then a single compact row of alternating triangles rather than tiled noise. */
function mark(p: P, put: Put, f: Sector, n: Sample, bow: boolean, dir: number) {
  const { width: x, yz: at, gap } = chart(p, f),
    sign = bow ? 1 : -1;
  const root = f.id + (bow ? ".fore" : ".aft"),
    name = root + "." + side(dir);
  const start = sign * (gap + 0.015),
    end = sign * radians(bow ? 69 : 59),
    t = (u: number) => start + (end - start) * u;
  const r = mul(f.tangent, dir);
  const centre = at(t(0.5), 0.5, dir * x);
  put(
    name + ".key",
    "cut",
    root,
    centre,
    "joint",
    (s) => { stripe(s, f, at, dir, x + 0.25, start, end, 0.02, 0.974, n(s, 14, 9, 5)); },
    1,
  );
  put(
    name,
    "panel",
    root,
    centre,
    bow ? "armour" : "fascia",
    (s) => { stripe(s, f, at, dir, x + 0.53, t(0.012), t(0.986), 0.043, 0.946, n(s, 14, 9, 5)); },
    1,
  );
  const top = 0.95 - (0.13 * p.band) / 100;
  put(name + ".trim", "lip", root, at(t(0.5), 0.88, dir * x), bow ? "rim" : "armour", (s) =>
    { stripe(s, f, at, dir, x + 0.8, t(0.01), t(0.98), bow ? top : 0.62, 0.956, n(s, 14, 9, 5)); },
  );
  put(
    name + ".hem",
    "lip",
    root,
    at(t(0.5), 0.12, dir * x),
    "armour",
    (s) => { stripe(s, f, at, dir, x + 0.8, t(0.017), t(0.93), 0.045, 0.13, n(s, 14, 9, 5)); },
    1,
  );
  if (!bow) {
    // Two cutbacks in the coloured shoulder leave a neutral, swept wedge.
    put(
      name + ".notch",
      "panel",
      root,
      at(t(0.6), 0.8, dir * x),
      "fascia",
      (s) =>
        { s.sheet(
          r,
          at(t(0.52), 0.58, dir * (x + 1)),
          at(t(0.576), 0.58, dir * (x + 1)),
          at(t(0.658), 0.951, dir * (x + 1)),
          at(t(0.637), 0.951, dir * (x + 1)),
        ); },
      1,
    );
    if (p.roundels) {
      const c = at(t(0.37), 0.625, dir * (x + 1.14));
      put(
        name + ".star",
        "crest",
        root,
        c,
        "pale",
        (s) => {
          const u = f.radial,
            v = mul(front, dir);
          s.ring(c, u, v, 7.6, 0, 6);
          for (let i = 0; i < 6; i++)
            s.ring(c, u, v, 14.5, 8.9, 1, ((i + 0.06) * tau) / 6, (0.88 * tau) / 6);
        },
        1,
      );
    }
  }
  if (p.teeth) {
    const base = bow ? 0.57 : 0.04,
      total = bow ? 0.39 : 0.35,
      h = (0.22 * p.band) / 100;
    for (let i = 0; i < p.teeth; i++) {
      const a = t(base + ((i + 0.04) * total) / p.teeth),
        b = t(base + ((i + 0.96) * total) / p.teeth);
      const y = bow ? top - 0.011 : 0.155,
        d = dir * (x + 1.1);
      put(
        name + ".tooth" + String(i),
        "chevron",
        root,
        at((a + b) / 2, y, d),
        "pale",
        (s) => {
          s.sheet(r, at(a, y, d), at(b, y, d), at((a + b) / 2, y - sign * h, d));
        },
        1,
      );
    }
  }
  // Sparse patina is a finish property. Only a small set of independently
  // pickable, deterministic replacement fasteners alters actual geometry.
  for (let i = 0; i < 5; i++) {
    const c = at(t(0.12 + i * 0.165), 0.23, dir * (x + 0.75));
    // Mix each repair address independently. Advancing the pattern must
    // not simply shift the same row along all three armour plates.
    const slot = ((f.id.length * 2 + Number(bow)) * 2 + Number(dir > 0)) * 5 + i;
    const bits = Math.imul(slot + 1, 0x9e3779b1) ^ p.detailSeed;
    const tint = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b) >>> 0 < 0x44000000;
    put(
      name + ".stud" + String(i),
      "stud",
      root,
      c,
      tint ? "copper" : "rim",
      (s) => { s.tube(sub(c, mul(r, 1.2)), add(c, mul(r, 1.3)), 2.4, 1.7, 6); },
      0,
    );
  }
}
/** @param p - Shape. @param put - Semantic recorder. @param f - Wing
 * frame. @param n - Device and distance sampling. No triangles cross the
 * air gap between the three sectors. */
export function crescent(p: P, put: Put, f: Sector, n: Sample) {
  const { gap, width, yz } = chart(p, f),
    { id, at } = f,
    fore = radians(71),
    aft = radians(62);
  // The swept root bridges the fixed central saddle to the lip. The rear
  // of each root meets the corresponding nacelle; no handle to a phantom seat.
  const web = (theta: number, v: number, x = 0) => {
    const d = at(x, 96 * Math.cos(theta), 110 * Math.sin(theta));
    return add(mul(d, 1 - v), mul(yz(theta, 0.06, x), v));
  };
  put(id, "web", "gimbal", at(0, 130, 0), "iron", (s) =>
    { sweep(s, f, web, -aft, fore - 0.06, 0, 1, width * 0.59, n(s, 22, 14, 9)); },
  );
  put(id + ".fore", "plate", id, yz(0.65, 0.5), "armour", (s) =>
    { sweep(s, f, yz, gap, fore, 0, 1, width, n(s, 16, 10, 6)); },
  );
  put(id + ".aft", "plate", id, yz(-0.58, 0.5), "fascia", (s) =>
    { sweep(s, f, yz, -aft, -gap, 0, 1, width, n(s, 15, 9, 6)); },
  );
  // At distance consolidate the two blue side fields into broad silhouettes.
  for (const dir of sides) for (const bow of [true, false]) mark(p, put, f, n, bow, dir);
  put(id + ".bridge", "comb", id, yz(0, 0.4), "joint", (s) =>
    { sweep(s, f, yz, -gap, gap, -0.033, 0.81, width * 0.74, n(s, 8, 5, 3)); },
  );
  for (let i = 0; i < p.combs; i++) {
    const pitch = (2 * gap) / p.combs,
      t = -gap + pitch * (i + 0.5);
    put(
      id + ".rib" + String(i),
      "comb",
      id + ".bridge",
      yz(t, 0.45),
      "trim",
      (s) => { sweep(s, f, yz, t - 0.21 * pitch, t + 0.21 * pitch, -0.045, 0.92, width * 0.88, 1); },
      1,
    );
  }
  // Metallic strap along the outer curved surface. Vary contour resolution,
  // not the attachment stations, so load paths agree at every level.
  for (const [key, a, b] of [
    ["back", -aft, -gap],
    ["front", gap, fore],
  ] as const) {
    put(
      id + "." + key + "Rail",
      "lip",
      id + (a < 0 ? ".aft" : ".fore"),
      yz((a + b) / 2, 1),
      "joint",
      (s) => { sweep(s, f, yz, a, b, 0.966, 1.025, width * 0.47, n(s, 16, 10, 6)); },
      1,
    );
  }
  const anchor = yz(gap + 0.19, 1);
  // Follow the crown's tangent. The small spire remains mounted even
  // when its optional raised trim panel is disabled.
  const mount = at(0, anchor[1] * f.radial[1] + anchor[0] * f.radial[0] - 18, anchor[2] + 4);
  if (p.brow) {
    const a = yz(gap + 0.048, 1),
      b = yz(gap + 0.43, 1);
    put(
      id + ".brow",
      "blade",
      id + ".fore",
      mid(a, b),
      "trim",
      (s) =>
        { fin(
          s,
          [a, add(a, mul(f.radial, 9)), add(b, mul(f.radial, 2)), sub(b, mul(f.radial, 9))],
          mul(f.tangent, width * 0.67),
        ); },
      1,
    );
  }
  if (p.lancets) spire(put, id + ".pin", id + ".fore", mount, (236 * p.reach) / 100, 5.3);
}
