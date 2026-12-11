import type { SitePlacement } from "../model";
import type { Palette } from "./palette";
import { beam, column, slab, turned } from "./solids";
import { mix, noise, type Stock, type SitePoint } from "./stream";

/** Pitched canvas stretched in bands between poles, with free hanging hems.
 * @param s - Local frame. @param w - Eave width. @param d - Depth. @param y - Eave elevation.
 * @param rise - Measured pitch. @param p - Finishes. @param stripes - Alternating dyed panels. */
function awning(
  s: Stock,
  w: number,
  d: number,
  y: number,
  rise: number,
  p: Palette,
  stripes: boolean,
): void {
  const n = stripes ? 7 : 3;
  for (let i = 0; i < n; i++) {
    const x = (i / n - 0.5) * w,
      x2 = ((i + 1) / n - 0.5) * w,
      c = stripes && i % 2 ? 0xeedbb6 : mix(p.cloth, 0xf0e1b7, (i % 3) * 0.035);
    for (const sign of [-1, 1]) {
      const z = (sign * d) / 2;
      const pts: SitePoint[] = [
        [x, y + rise, 0],
        [x, y, z],
        [x2, y, z],
        [x2, y + rise, 0],
      ];
      s.face("canopy", "cloth", c, ...(sign > 0 ? pts : pts.reverse()));
      const hem: SitePoint[] = [
        [x, y, z],
        [x, y - 0.08 * d, z],
        [x2, y - 0.08 * d, z],
        [x2, y, z],
      ];
      s.face("hem", "cloth", c, ...(sign > 0 ? hem : hem.reverse()));
    }
  }
  for (const sign of [-1, 1])
    for (const side of [-1, 1]) {
      beam(
        s,
        "rafter",
        "wood",
        p.cut,
        [sign * w * 0.46, y, side * d * 0.45],
        [sign * w * 0.46, y + rise - 0.032, 0],
        Math.min(0.09, w * 0.038),
      );
    }
  beam(
    s,
    "ridge-pole",
    "wood",
    p.wood,
    [-w * 0.49, y + rise - 0.032, 0],
    [w * 0.49, y + rise - 0.032, 0],
    Math.min(0.09, w * 0.04),
  );
}
/** Fabric shelters share pole and tensioned cloth construction. @param placement - Placement.
 * @param item - Stock design. @param width - Reservation. @param depth - Reservation.
 * @param p - Palette. @param seed - Stable merchandise/display variation. */
export function shelter(
  placement: Stock,
  item: SitePlacement,
  width: number,
  depth: number,
  p: Palette,
  seed: number,
): void {
  const tent = item.form === "tent",
    s = tent ? placement.child([0, 0, 0], Math.PI / 2) : placement,
    w = Math.min((tent ? depth : width) * 0.86, tent ? 7 : 4.1),
    d = Math.min((tent ? width : depth) * 0.79, tent ? 4.8 : 2.9);
  const u = Math.min(1, w / 2.25, d / 1.5),
    h = (tent ? 0.35 : 2.03) * u,
    rise = (tent ? 1.93 : 0.65) * u;
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      beam(
        s,
        "post",
        "wood",
        p.wood,
        [a * w * 0.46, 0, b * d * 0.44],
        [a * w * 0.46, h, b * d * 0.44],
        0.1 * u,
      );
  awning(s, w, d, h, rise, p, !tent);
  if (tent) {
    const rear = w * 0.479,
      front = -w * 0.479,
      tint = mix(p.cloth, p.wood, 0.17);
    s.face(
      "end-panel",
      "cloth",
      tint,
      [rear, 0, -d * 0.47],
      [rear, 0, d * 0.47],
      [rear, h, d * 0.47],
      [rear, h + rise, 0],
      [rear, h, -d * 0.47],
    );
    for (const side of [-1, 1]) {
      s.face(
        "door-flap",
        "cloth",
        mix(p.cloth, p.cut, 0.13),
        [front, h + rise, 0],
        [front, h, side * d * 0.47],
        [front, 0, side * d * 0.47],
        [front, 0, side * d * 0.33],
      );
    }
    for (const sign of [-1, 1]) {
      for (const z of sign < 0 ? [-0.44 * d, 0.44 * d] : [0]) {
        beam(
          s,
          "main-pole",
          "wood",
          p.cut,
          [sign * w * 0.475, 0, z],
          [sign * w * 0.475, h + rise, 0],
          0.105 * u,
        );
      }
      for (const b of [-1, 1])
        beam(
          s,
          "guy-line",
          "cloth",
          0xb29f78,
          [sign * w * 0.46, h * 0.8, b * d * 0.48],
          [sign * w * 0.55, 0.025 * u, b * d * 0.58],
          0.021 * u,
        );
    }
  } else {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        slab(
          s,
          "counter-leg",
          "wood",
          p.wood,
          [a * w * 0.39, 0, b * d * 0.3],
          0.1 * u,
          0.9 * u,
          0.1 * u,
        );
    slab(s, "counter", "wood", p.cut, [0, 0.86 * u, 0], w * 0.89, 0.12 * u, d * 0.77, 0.035 * u);
    slab(s, "apron", "wood", p.wood, [0, 0.42 * u, d * 0.33], w * 0.87, 0.45 * u, 0.09 * u);
    if (s.fine) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 2; j++) {
          const x = ((i + 0.5) / 4 - 0.5) * w * 0.75,
            z = (j - 0.5) * d * 0.29;
          const c =
            [0xb75d43, 0xadb75b, 0xcd9e4f, 0x8983a1][Math.floor(noise(seed, i, 3) * 4)] ?? 0xb75d43;
          const r = Math.min(w * 0.07, d * 0.12);
          turned(
            s,
            "produce",
            "leaf",
            c,
            [x, 0.98 * u, z],
            [
              { y: 0, x: r * 0.7, z: r * 0.7 },
              { y: r * 0.68, x: r, z: r },
              { y: r * 1.4, x: r * 0.42, z: r * 0.42 },
            ],
            5,
            seed + i,
            0.19,
          );
        }
    }
  }
}
/** Wedge masonry keeps the well shaft open through all courses.
 * @param s - Placed frame. @param u - Overall scale. @param p - Material palette.
 * @param rich - Roof and winding mechanism finish. */
export function well(s: Stock, u: number, p: Palette, rich: number): void {
  const r = 0.92 * u,
    sectors = s.fine ? 12 : 8,
    courses = s.fine ? 4 : 2;
  for (let j = 0; j < courses; j++)
    for (let i = 0; i < sectors; i++) {
      const angle = ((i + (j % 2) * 0.5) / sectors) * 2 * Math.PI;
      const span = (2 * Math.PI) / sectors - 0.016,
        y = (j * 0.86 * u) / courses,
        top = ((j + 1) * 0.86 * u) / courses;
      const at = (a: number, rad: number, h: number): SitePoint => [
        Math.cos(a) * rad,
        h,
        Math.sin(a) * rad,
      ];
      const end = angle + span,
        c = mix(p.stone, 0xd1ba9c, noise(17, i, j) * 0.37);
      const a = at(angle, r, y),
        b = at(end, r, y),
        c1 = at(angle, r, top),
        d = at(end, r, top);
      const e = at(angle, r * 0.69, y),
        f = at(end, r * 0.69, y),
        g = at(angle, r * 0.69, top),
        k = at(end, r * 0.69, top);
      s.face("well-wall", "stone", c, a, c1, d, b);
      s.face("well-wall", "stone", c, e, f, k, g);
      s.face("coping", "stone", c, c1, g, k, d);
      s.face("joint", "stone", c, a, e, g, c1);
      s.face("joint", "stone", c, b, d, k, f);
    }
  column(s, "water", "water", 0x4f9687, [0, 0.12 * u, 0], 0.012 * u, r * 0.686, r * 0.686, sectors);
  for (const x of [-1, 1])
    beam(
      s,
      "upright",
      "wood",
      p.wood,
      [x * 0.75 * u, 0.61 * u, 0],
      [x * 0.75 * u, (rich > 0.24 ? 2.41 : 2.03) * u, 0],
      0.15 * u,
    );
  beam(s, "windlass", "wood", p.cut, [-0.83 * u, 1.53 * u, 0], [0.92 * u, 1.53 * u, 0], 0.15 * u);
  beam(s, "rope", "cloth", 0xa38d62, [0, 1.51 * u, 0], [0, 0.32 * u, 0], 0.033 * u);
  if (rich > 0.24) awning(s, 2.1 * u, 1.48 * u, 1.95 * u, 0.46 * u, p, false);
}
/** Shallow curved hull has open interior, independent gunwales, thwarts and sail.
 * @param s - Placement. @param w - Reserved width. @param d - Reserved depth.
 * @param p - Palette. @param period - Design era. */
export function boat(s: Stock, w: number, d: number, p: Palette, period: number): void {
  const wide = Math.min(w * 0.41, d * 0.22),
    long = d * 0.45,
    h = Math.min(1.3, wide * 0.8, long * 0.43);
  const count = s.fine ? 10 : 6,
    at = (i: number, sign: number, top: boolean): SitePoint => {
      const t = i / count,
        shape = 0.11 + 0.89 * Math.sin(Math.PI * t) ** 0.73;
      return [
        sign * wide * shape * (top ? 1 : 0.56),
        top ? h * (0.75 + 0.28 * (1 - Math.sin(t * Math.PI))) : -0.16 * h,
        (t - 0.5) * 2 * long,
      ];
    };
  for (let i = 0; i < count; i++) {
    for (const sign of [-1, 1]) {
      const a = at(i, sign, false),
        b = at(i + 1, sign, false),
        c = at(i + 1, sign, true),
        e = at(i, sign, true);
      const pts = [a, b, c, e];
      s.face(
        "hull",
        period > 0.6 ? "metal" : "wood",
        mix(p.cut, p.wood, 0.18 + (i % 3) * 0.06),
        ...(sign > 0 ? pts.reverse() : pts),
      );
      beam(s, "gunwale", "wood", p.wood, e, c, h * 0.09);
    }
    s.face(
      "bilge",
      "wood",
      p.wood,
      at(i, -1, false),
      at(i + 1, -1, false),
      at(i + 1, 1, false),
      at(i, 1, false),
    );
  }
  for (const i of [0, count]) {
    const pts = [at(i, -1, false), at(i, 1, false), at(i, 1, true), at(i, -1, true)];
    s.face("stem", "wood", p.cut, ...(i === 0 ? pts.reverse() : pts));
  }
  for (const z of [-0.4, 0.32])
    slab(
      s,
      "thwart",
      "wood",
      p.cut,
      [0, 0.59 * h, z * long],
      wide * 1.58,
      0.1 * h,
      long * 0.14,
      0.04 * h,
    );
  if (period < 0.63) {
    const mast = Math.min(long * 1.15, wide * 3.15);
    column(s, "mast", "wood", p.wood, [0, 0, -long * 0.11], mast, 0.065 * h, 0.039 * h);
    s.face(
      "sail",
      "cloth",
      0xead6a7,
      [0, mast * 0.96, -long * 0.1],
      [0, mast * 0.37, -long * 0.1],
      [wide * 0.8, mast * 0.39, long * 0.48],
    );
  }
}
/** Landing surface with perimeter striping, expansion seams and inset light fixtures.
 * @param s - Frame. @param w - Width. @param d - Depth. @param p - Palette. */
export function pad(s: Stock, w: number, d: number, p: Palette): void {
  const x = w * 0.88,
    z = d * 0.88,
    edge = Math.min(x, z) * 0.047,
    cut = Math.min(x, z) * 0.125;
  slab(s, "base", "stone", p.stone, [0, 0, 0], x, 0.14, z, cut);
  slab(
    s,
    "deck",
    "metal",
    mix(p.metal, 0x7c847a, 0.4),
    [0, 0.14, 0],
    x * 0.975,
    0.07,
    z * 0.975,
    cut,
  );
  for (const sign of [-1, 1]) {
    slab(
      s,
      "perimeter",
      "cloth",
      p.accent,
      [sign * (x * 0.44), 0.211, 0],
      edge * 0.32,
      0.01,
      z * 0.65,
    );
    slab(
      s,
      "perimeter",
      "cloth",
      p.accent,
      [0, 0.211, sign * z * 0.44],
      x * 0.65,
      0.01,
      edge * 0.32,
    );
    for (const lr of [-1, 1])
      column(
        s,
        "marker",
        "light",
        0x9cddc8,
        [sign * x * 0.4, 0.212, lr * z * 0.4],
        0.052,
        edge * 0.45,
        edge * 0.45,
      );
  }
}
