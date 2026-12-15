import type { Vec3 } from "@scenurgy/contracts";
import { bend } from "./profile";
import type { Masonry } from "./solid";

/** @param d - Checked straight masonry chord. The angled end planes
 * keep a common walking surface at the corner, not two overlapping boxes. */
export function curtain(d: Masonry) {
  const p = d.p,
    half = p.width / 2,
    span = p.length;
  const station = (x: number, t: number) =>
    -span / 2 +
    span * t +
    x * Math.tan(bend(p.miterA)) * (1 - t) +
    x * Math.tan(bend(p.miterB)) * t;
  const foot = (t: number) => p.groundRise * t - p.foundation;
  const top = (t: number) => p.height + p.rise * t;
  const strip = (
    id: string,
    x0: number,
    x1: number,
    t0: number,
    t1: number,
    lo: (t: number) => number,
    hi: (t: number) => number,
    role: "stone" | "mortar" | "trim",
    solid = true,
    shade = 1,
  ) => {
    const ring = (y: (t: number) => number): Vec3[] => [
      [x0, y(t0), station(x0, t0)],
      [x0, y(t1), station(x0, t1)],
      [x1, y(t1), station(x1, t1)],
      [x1, y(t0), station(x1, t0)],
    ];
    d.prism(id, role, ring(lo), ring(hi), solid, shade);
  };
  strip("curtain.core", -half, half, 0, 1, foot, top, "stone");
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -half : half - 0.38,
      x1 = x0 + 0.38;
    strip(
      "curtain.parapet." + String(side),
      x0,
      x1,
      0,
      1,
      top,
      (t) => top(t) + p.parapet - 0.12,
      "stone",
    );
    strip(
      "curtain.coping." + String(side),
      x0,
      x1,
      0,
      1,
      (t) => top(t) + p.parapet - 0.12,
      (t) => top(t) + p.parapet,
      "trim",
    );
    if (side > 0 && p.outer) continue;
    const bays = Math.max(1, Math.round(span / p.bay));
    for (let i = 0; i < bays; i++) {
      const a = (i + 0.22) / bays,
        b = (i + 0.72) / bays;
      strip(
        "curtain.merlon." + String(side) + "." + String(i),
        x0,
        x1,
        a,
        b,
        (t) => top(t) + p.parapet,
        (t) => top(t) + p.parapet + p.crenel,
        "stone",
      );
      if (d.lod < 2)
        strip(
          "curtain.cap." + String(side) + "." + String(i),
          x0 - 0.028,
          x1 + 0.028,
          a,
          b,
          (t) => top(t) + p.parapet + p.crenel - 0.066,
          (t) => top(t) + p.parapet + p.crenel,
          "trim",
          false,
        );
    }
  }
  if (d.lod === 2) return;
  // Mortar recessed behind real modest raised stones. Every block tint is
  // source-addressed. Colours represent mixed lime/rock, not baked shadow.
  const rows = Math.ceil(p.height / (d.lod === 0 ? 0.43 : 0.79)),
    cols = Math.ceil(span / (d.lod === 0 ? 0.96 : 1.75));
  for (const side of [-1, 1]) {
    const x = half * side;
    for (let row = 0; row < rows; row++) {
      const k = (row % 2) / 2;
      for (let i = 0; i <= cols; i++) {
        const a = Math.max(0.002, (i + k - 0.48) / cols),
          b = Math.min(0.998, (i + k + 0.48) / cols);
        if (b - a < 0.12 / cols) continue;
        const y = (t: number) =>
          Math.max(foot(t) + 0.15, top(t) - ((p.height - 0.12) * (row + 0.98)) / rows);
        const h = (t: number) =>
          Math.max(y(t) + 0.05, top(t) - ((p.height - 0.12) * (row + 0.06)) / rows);
        const out = x + side * (d.lod === 0 ? 0.033 : 0.022);
        const points: Vec3[] = [
          [out, y(a), station(out, a)],
          [out, y(b), station(out, b)],
          [out, h(b), station(out, b)],
          [out, h(a), station(out, a)],
        ];
        d.face(
          "ashlar." + String(side) + "." + String(row) + "." + String(i),
          "stone",
          points,
          [side, 0, 0],
          false,
          0.84 + d.random(row * 4217 + i * 27 + side) * 0.19,
        );
      }
    }
  }
  if (!p.outer && d.lod === 0) {
    const y = (t: number) => top(t) - 1.14;
    for (let i = 1; i < Math.min(20, span / 1.66); i++) {
      const a = (i * 0.98) / Math.min(20, span / 1.66),
        b = a + 0.19 / span;
      strip(
        "curtain.corbels." + String(i),
        -half - 0.125,
        -half,
        a,
        b,
        (t) => y(t) - 0.17,
        (t) => y(t) + 0.17,
        "trim",
        false,
      );
    }
  }
}

/** @param d - A single grade witness. Flat top treads and actual risers
 * are emitted at every LOD. The foot is at 0 and the last tread is at rise. */
export function staircase(d: Masonry) {
  const p = d.p,
    x = p.width * 0.5,
    n = Math.ceil(p.rise / 0.186),
    run = p.length / n;
  const half = p.length * 0.5;
  if (run < 0.254 || run > 0.99)
    throw RangeError("No walkable stair pitch at this length and rise");
  for (let j = 0; j < n; j++) {
    const u = -half + j * run,
      v = u + run,
      y = (p.rise * (j + 1)) / n;
    d.box("stair.tread." + String(j), "stone", -x + 0.38, x - 0.38, -p.foundation, y, u, v);
    if (d.lod < 2)
      d.box(
        "stair.nosing." + String(j),
        "trim",
        -x + 0.38,
        x - 0.38,
        y - 0.048,
        y + 0.005,
        u,
        u + 0.031,
        false,
      );
  }
  for (const side of [-1, 1]) {
    const a = side === 1 ? x - 0.38 : -x,
      b = a + 0.38;
    const r = (y: number, slope: number): Vec3[] => [
      [a, y, -half],
      [a, y + slope, half],
      [b, y + slope, half],
      [b, y, -half],
    ];
    d.prism("stair.guard." + String(side), "stone", r(-p.foundation, 0), r(p.parapet, p.rise));
    d.prism(
      "stair.coping." + String(side),
      "trim",
      r(p.parapet, p.rise),
      r(p.parapet + 0.08, p.rise),
      false,
    );
  }
}
