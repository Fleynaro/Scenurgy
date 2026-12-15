import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { side } from "../../../shared/deck-vehicle/skin";
import { boss, precision, tube } from "./forms";
import { radius as R, type Rig } from "./parameters";
import { polar, ring } from "./wheels";

export const sides = [
  { name: "left", sign: -1 },
  { name: "right", sign: 1 },
] as const;
export type Side = (typeof sides)[number];
/** @param s - Signed side. @param track - Distance between ring centres.
 * @returns Steering pivot in the carrier's inboard bearing. All other
 * longitudinal supports rotate about this axis together with the rim. */
export const pivot = (s: number, track: number): Vec3 => [s * (track / 2 - 0.42), 1.54, 0];

/** @param m - Batched writer. @param s - Sign of the transverse arm.
 * @param name - Stable side key. The stepped double fork is fixed to the
 * body. The last visible pin and its bowed carrier steer, but do not roll. */
function arm(m: Rig, { name, sign: s }: Side) {
  const x = m.p.track * 0.5 - 0.42,
    base = 0.72 * m.p.breadth;
  const key = name + ".arm";
  m.partId(name, "frame");
  m.partId(key, "arm");
  const n = precision(m) + 5;
  for (const dz of [-1, 1]) {
    const z = 0.117 * dz;
    const a: Vec3 = [s * base, 2.17, z],
      b: Vec3 = [s * (base + 0.36), 2.025, z],
      c: Vec3 = [s * x, 1.54, z];
    m.partId(key + (dz > 0 ? ".fore" : ".aft"), "brace");
    tube(m, "strut", a, b, 0.116, 0.098, n, false);
    tube(m, "detail", b, c, 0.098, 0.084, n, false);
    tube(m, "strut", [s * (x - 0.18), 1.62, z], c, 0.132, 0.12, n);
    if (m.lod !== 2) {
      // Small steel tie and underrail span the bend and terminate on
      // the fixed column, shorter than the swivelling bogie's journal.
      tube(m, "gloss", [a[0], a[1] + 0.09, z], [s * x, 1.62, z], 0.026, 0.028, 6, false);
      tube(m, "dark", [a[0], a[1] - 0.13, z], [s * x, 1.41, z], 0.041, 0.046, 6, false);
    }
  }
  m.partId(key + ".pivot", "swivel");
  tube(m, "dark", [s * x, 1.3, 0], [s * x, 1.82, 0], 0.195, 0.195, 8 + n);
  tube(m, "strut", [s * x, 1.72, 0], [s * x, 1.82, 0], 0.21, 0.21, 8 + n);
}
/** @param m - Writer. @param x - Bogie centre. @param top - Which arch.
 * The y(z)=H-A·(z/L)² section keeps the window generous in the middle.
 * The endpoints bed into the cheeks *inside* the inner rail; the broad
 * upper bow arches above a shorter bridge and never occupies the track. */
function bow(m: Rig, x: number, top: boolean) {
  const n = 4 + 4 * precision(m),
    width = (m.p.band / 2 + 0.213) * (top ? 0.94 : 1),
    span = top ? 2.28 : 1.91;
  const thickness = top ? 0.154 : 0.16;
  const height = (z: number) =>
    top ? 2.142 + m.p.arc * (1 - (z / span) ** 2) : 1.825 + 0.104 * (1 - (z / span) ** 2);
  for (let i = 0; i < n; i++) {
    const z = span * ((2 * i) / n - 1),
      next = span * ((2 * (i + 1)) / n - 1);
    // A wide rounded bevel catches real stage highlights on the copper arc.
    for (const y of [0, -thickness]) {
      const s = y === 0 ? 1 : -1,
        w = y === 0 ? width - 0.034 : width;
      const at = (u: number, v: number): Vec3 => [x + u, height(v) + y, v];
      m.face("trim", [0, s, 0], at(-w, z), at(w, z), at(w, next), at(-w, next), (p) => [
        0,
        s,
        (s * 2 * (top ? m.p.arc : 0.104) * p[2]) / (span * span),
      ]);
    }
    if (i === 0 || i === n - 1) {
      const z0 = i === 0 ? z : next,
        topY = height(z0),
        low = topY - thickness;
      m.face(
        "trim",
        [0, 0, z0],
        [x - width, low, z0],
        [x + width, low, z0],
        [x + width - 0.034, topY, z0],
        [x - width + 0.034, topY, z0],
      );
    }
    for (const s of [-1, 1]) {
      const at = (z: number, i: number): Vec3 => [
        x + s * (width - (i === 0 ? 0.034 : 0)),
        height(z) - (i === 0 ? 0 : i === 1 ? 0.038 : thickness),
        z,
      ];
      m.face("trim", [s, 1, 0], at(z, 0), at(z, 1), at(next, 1), at(next, 0));
      m.face("trim", [s, 0, 0], at(z, 1), at(z, 2), at(next, 2), at(next, 1));
    }
  }
}
/** @param m - Batched writer. @param x - Centre plane of ring. @param
 * end - Longitudinal mirror. @param key - Fore/aft guide occurrence.
 * Each side is a tapered cheek that flares toward a curved toe *outside*
 * the ring. The toe closes only outside the rolling envelope; there is no
 * axle or middle plate obstructing passage of the moving tread. */
function guide(m: Rig, x: number, end: number, key: string) {
  const clear = m.p.band / 2 + 0.068,
    w = clear + 0.162;
  const samples = 3 + precision(m),
    stop = 1.235,
    start = 0.575;
  const point = (k: number, r: number, t: number) => polar(x + k, r, end * t);
  m.partId(key, "guard");
  for (let i = 0; i < samples; i++) {
    const lo = start + (i * (stop - start)) / samples,
      hi = start + ((i + 1) * (stop - start)) / samples;
    const normal: Vec3 = [0, -Math.cos(lo), end * Math.sin(lo)];
    for (const s of [-1, 1]) {
      // Circumferential extrusion: inside plate follows the track with
      // clearance, outside plate flares toward its boss at z≈±1.25 m.
      const at = (k: number, t: number, b: number): Vec3 => point(s * k, b, t);
      const band = (k: number, t: number) => at(k, t, R + 0.098);
      const anchor = (k: number, t: number): Vec3 => {
        const u = (t - start) / (stop - start);
        return [x + s * k, 1.14 + u * 0.72, end * (1.2 + 0.29 * u)];
      };
      for (const k of [clear, w]) {
        const tint: Paint = k === clear ? "strut" : "shell";
        m.face(
          tint,
          [k === w ? s : -s, 0, 0],
          band(k, lo),
          band(k, hi),
          anchor(k, hi),
          anchor(k, lo),
        );
      }
      m.face("strut", normal, band(w, lo), band(w, hi), band(clear, hi), band(clear, lo));
      m.face(
        "strut",
        [0, 0, -end],
        anchor(w, lo),
        anchor(w, hi),
        anchor(clear, hi),
        anchor(clear, lo),
      );
      if (i === 0)
        m.face("strut", [0, -1, 0], band(w, lo), band(clear, lo), anchor(clear, lo), anchor(w, lo));
      if (i === samples - 1)
        m.face("trim", [0, 1, 0], band(w, hi), band(clear, hi), anchor(clear, hi), anchor(w, hi));
      if (m.lod !== 2) {
        const seam = (t: number, r: number) => at(w + 0.003, t, r);
        m.face("detail", [s, 0, 0], seam(lo, 3.16), seam(hi, 3.16), seam(hi, 3.22), seam(lo, 3.22));
        m.face("strut", [s, 0, 0], seam(lo, 3.38), seam(hi, 3.38), seam(hi, 3.46), seam(lo, 3.46));
      }
    }
    // The external shoe bridges across the two plates under the opening.
    // Chord loss at the coarsest tessellation is below 22 mm, leaving
    // at least 38 mm between it and a full-radius moving cleat.
    for (const r of [R + 0.062, R + 0.15]) {
      const sign = r > R + 0.1 ? 1 : -1;
      m.face(
        r > R + 0.1 ? "detail" : "strut",
        [0, normal[1] * sign, normal[2] * sign],
        point(-clear, r, lo),
        point(clear, r, lo),
        point(clear, r, hi),
        point(-clear, r, hi),
      );
    }
    for (const s of [-1, 1])
      m.face(
        "detail",
        [s, 0, 0],
        point(s * clear, R + 0.098, lo),
        point(s * clear, R + 0.15, lo),
        point(s * clear, R + 0.15, hi),
        point(s * clear, R + 0.098, hi),
      );
    if (i === 0 || i === samples - 1) {
      const t = i === 0 ? lo : hi;
      m.face(
        "strut",
        [0, i === 0 ? -1 : 1, 0],
        point(-clear, R + 0.062, t),
        point(clear, R + 0.062, t),
        point(clear, R + 0.15, t),
        point(-clear, R + 0.15, t),
      );
    }
  }
  // Fore and aft bearing flanges, spindles and retaining rings. No
  // component in this cross-shaft reaches the inner radius of the rim.
  const center: Vec3 = [x, 1.52, end * 1.33],
    r = m.p.knuckle,
    n = 8 + 4 * precision(m);
  m.partId(key + ".axle", "bearing");
  tube(m, "dark", [x - w, 1.52, center[2]], [x + w, 1.52, center[2]], r * 0.86, r * 0.86, n, false);
  for (const s of [-1, 1]) {
    const axis = side(center, s),
      name = key + (s > 0 ? ".outer" : ".inner");
    m.partId(name, "bearing");
    boss(
      m,
      "strut",
      axis,
      [
        [w - 0.05, r],
        [w + 0.012, r],
        [w + 0.04, 0.855 * r],
      ],
      n,
    );
    m.partId(name + ".boss", "stud");
    boss(
      m,
      "dark",
      axis,
      [
        [w + 0.039, r * 0.735],
        [w + 0.053, r * 0.728],
      ],
      n,
    );
    if (m.lod !== 2) {
      boss(
        m,
        "detail",
        axis,
        [
          [w + 0.052, r * 0.62],
          [w + 0.069, r * 0.51],
        ],
        n,
      );
      tube(
        m,
        "strut",
        [x + s * (w + 0.075), 1.52, center[2] - 0.13],
        [x + s * (w + 0.075), 1.52, center[2] + 0.13],
        0.029,
        0.029,
        6,
      );
    }
  }
  if (m.lod !== 2) {
    m.partId(key + ".spring", "damper");
    const z = end * 1.805;
    tube(m, "strut", [x, 1.76, z], [x, 2.36, z], 0.07, 0.07, 9, false);
    for (let i = 0; i < 5; i++) {
      const y = 1.85 + 0.062 * i;
      tube(m, "dark", [x, y, z], [x, y + 0.043, z], 0.104, 0.104, 7);
    }
  }
}
/** @param m - Geometry buffer. @param which - Signed side identity.
 * Bows stay fixed under roll, while the complete guide rotates with yaw. */
export function carrier(m: Rig, which: Side) {
  const { name, sign: s } = which,
    x = (s * m.p.track) / 2,
    id = name + ".bogie";
  arm(m, which);
  m.partId(id, "bogie");
  const [px, y] = pivot(s, m.p.track);
  const n = 7 + precision(m);
  tube(m, "strut", [px, y, 0], [x + s * 0.28, y, 0], 0.31, 0.31, n * 2);
  boss(
    m,
    "dark",
    side([x, y, 0], s),
    [
      [0.27, 0.265],
      [0.31, 0.235],
    ],
    2 * n,
  );
  // The broad middle bearing sits between two slender diagonal rails.
  // Their far ends meet the centre of the fore and aft bearing shafts.
  for (const end of [-1, 1]) {
    const key = id + (end > 0 ? ".front" : ".back");
    guide(m, x, end, key);
    m.partId(key + ".tie", "brace");
    for (const z of [-0.1, 0.1])
      tube(m, "strut", [x + z, 1.4, 0.06 * end], [x + z, 1.41, 1.35 * end], 0.032, 0.032, 7, false);
  }
  m.partId(id + ".bow", "bow");
  bow(m, x, true);
  m.partId(id + ".arch", "bow");
  bow(m, x, false);
  ring(m, id, x);
}
