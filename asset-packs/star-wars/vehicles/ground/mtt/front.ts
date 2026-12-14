import type { Vec3 } from "@scenurgy/contracts";
import {
  curve,
  fore,
  point,
  shift,
  side,
  tau,
  X,
  type Frame,
} from "../../../shared/deck-vehicle/skin";
import { casing, panel, type Kit } from "./sections";

/** @param m - Current drawing. Sculpt the inclined plate from nested
 * superellipse loops and an inset T motif. Keeping one local surface frame
 * makes independent width and bevel adjustments seam-free. The front is
 * closed: no internal cargo or simulated deployment is modelled. */
export function prow(m: Kit) {
  const { p } = m,
    H = p.standHeight;
  m.partId("nose", "hatch");
  // The structural wedge is slightly wider than the insert and extends
  // underneath both cheek fairings. Its roof follows the inclined plate.
  casing(
    m,
    [
      [10.91, 2.86, 0.521, 7.87],
      [12.14, 2.76, 0.34, 7.27],
      [15.67, 2.55, 0.23, 1.68],
      [16.29, 2.39, 0.28, 1.11],
      [16.672, 2.17, 0.371, 0.933],
    ],
    (i) => (i === 4 ? "trim" : "detail"),
    0.415,
    m.lod === 0 ? 24 : 12,
  );
  const forePlane: Frame = {
    o: [0, H + 4.112, 14.23],
    u: X,
    v: [0, 0.8544, -0.51961538],
    n: [0, 0.51961538, 0.8544],
  };
  const w = p.lidWidth / 2,
    h = 3.593,
    lip = p.lidBevel;
  const tip = (a: number, size: number, d: number) =>
    point(
      forePlane,
      size * w * curve(Math.cos(a), p.lidRound),
      size * h * curve(Math.sin(a), p.lidRound),
      d,
    );
  const count = m.lod === 2 ? 16 : m.lod === 1 ? 24 : 40;
  // This trim floats neither in front of the body nor under the hatch:
  // sweep it back through the upper hull until the two surfaces intersect.
  const levels = [
    [-0.781, 1.027],
    [0.04, 1.027],
    [0.092, 0.995],
    [lip + 0.122, 0.935],
    [lip + 0.163, 0.883],
  ] as const;
  for (let i = 1; i < levels.length; i++) {
    const a = levels[i - 1],
      b = levels[i];
    if (!a || !b) throw RangeError("Incomplete front rim");
    m.partId(i < 3 ? "nose.lip" : "nose", i < 3 ? "frame" : "hatch");
    for (let j = 0; j < count; j++) {
      const t = (tau * j) / count,
        u = (tau * (j + 1)) / count;
      const n =
        i === 1
          ? ([Math.cos(t), 0.8544 * Math.sin(t), -0.51962 * Math.sin(t)] as Vec3)
          : forePlane.n;
      m.face(
        i === 1 ? "detail" : i === 2 ? "trim" : i === 3 ? "shell" : "faded",
        n,
        tip(t, a[1], a[0]),
        tip(u, a[1], a[0]),
        tip(u, b[1], b[0]),
        tip(t, b[1], b[0]),
      );
    }
  }
  const surface = shift(forePlane, 0, 0, lip + 0.163);
  for (let j = 0; j < count; j++)
    m.face(
      "shell",
      surface.n,
      surface.o,
      tip((tau * j) / count, 0.883, lip + 0.163),
      tip((tau * (j + 1)) / count, 0.883, lip + 0.163),
    );
  // Chamfered centre tongue in alternating stock. The outline is built
  // from three ribbons, so it follows the hatch rather than the screen.
  const tongue = (b: number, d: number, sign: number, tone: "trim" | "detail") => {
    const u = p.lidInset;
    const row = (a: number, y: number) => point(surface, a === 0 ? 0 : sign * (w * a + b), y, d);
    m.face(
      tone,
      surface.n,
      row(0, -2.46),
      row(0.58 * u, -2.46),
      row(u * 0.85, 0.487),
      row(0, 0.487),
    );
    m.face(tone, surface.n, row(0, 0.487), row(0.732, 0.487), row(0.684, 1.59), row(0, 1.59));
  };
  m.partId("nose.crest", "badge");
  for (const sign of [-1, 1]) {
    tongue(0.041, 0.012, sign, "trim");
    tongue(0.001, 0.021, sign, "detail");
  }
  // This glazed strip is an opaque accent in the static model. No crew or
  // hidden cockpit is claimed. A cap joins it to the bridge's rolled brow.
  m.partId("tower.visor", "brow");
  casing(
    m,
    [
      [10.55, 2.52, 6.93, 8.39],
      [11.781, 2.803, 6.871, 8.063],
      [12.55, 2.748, 6.84, 7.777],
      [12.662, 2.7, 6.873, 7.667],
    ],
    (i) => (i === 2 ? "shell" : "detail"),
    0.328,
    m.lod === 0 ? 20 : 12,
  );
  m.partId("tower.slit", "slit");
  panel(m, fore([0, H + 7.293, 12.682]), 5.094, p.visorHeight + 0.061, 0.033, "window");
  m.box([0, H + 6.981, 12.717], [4.829, 0.199, 0.385], "strut");
}

/** @param m - Writer. Paired sculpted cheeks wrap the lower corners.
 * The face is a closed decorative cap, with small recessed details only.
 * The angular bands and cooling grille are fitted to that local shell. */
export function cheeks(m: Kit) {
  const p = m.p,
    H = p.standHeight,
    r = p.cheekRadius;
  for (const sign of [-1, 1]) {
    const x = sign * p.cheekGap,
      h = p.cheekHeight;
    const name = sign < 0 ? "port.cheek" : "starboard.cheek";
    m.partId(name, "pod");
    casing(
      m,
      [
        [8.52, r * 0.433, 0.53, h, x * 0.963],
        [9.03, r * 0.816, 0.294, h - 0.056, x * 0.984],
        [10.53, r * 0.913, 0.192, h * 0.771, x],
        [12.34, r, 0.237, 2.43 * r, x],
        [14.54, r * 1.05, 0.181, 2.264 * r, x],
        [15.69, r, 0.174, 2.152 * r, x],
        [16.528, r * 0.898, 0.201, 2.06 * r, x],
        [16.731, r * 0.766, 0.251, 1.929 * r, x],
      ],
      (i) => (i === 4 ? "detail" : i === 6 ? "trim" : "shell"),
      0.739,
    );
    m.box([x, H + 1.03 * r, 13.36], [r * 1.77, 1.66 * r, 6.74], null, true);
    m.box([x, H + h * 0.433, 9.76], [r * 1.36, h * 0.68, 2.49], null, true);
    m.partId(name + ".cap", "case");
    const cap = fore([x, H + r * 1.066, 16.61]);
    const n = m.sides;
    m.ring("inset", cap, [r * 0.79, r * 0.783, 0], [r * 0.758, r * 0.743, 0.288], n);
    m.ring("strut", cap, [r * 0.758, r * 0.743, 0.288], [r * 0.674, r * 0.657, 0.355], n);
    const steps = m.lod === 0 ? 8 : m.lod === 1 ? 5 : 3;
    for (let j = 0; j < steps; j++) {
      const arc = (v: number): Vec3 => {
        const t = (v * Math.PI) / 2,
          rad = v === 1 ? 0 : r * 0.68 * Math.cos(t);
        return [rad, rad, 0.355 + 1.005 * Math.sin(t)];
      };
      m.ring(j === steps - 1 ? "trim" : "detail", cap, arc(j / steps), arc((j + 1) / steps), n);
    }
    // The flat fore-end has two inset badges rather than any working fittings.
    if (m.lod < 2) {
      m.partId(name + ".detail", "latch");
      const seam = side([x + sign * r * 1.03, H + 1.217 * r, 14.184], sign);
      panel(m, seam, 0.969, r * 0.668, 0.051, "trim");
    }
    if (p.cheekGrille > 0) {
      // Follow the actual fall of the casing from station 12.34
      // to 14.54; the panel tilts with the radius, not the camera.
      const slope = (0.166 * r) / 2.2,
        inv = 1 / Math.hypot(slope, 1);
      const field: Frame = {
        o: [x, H + 2.43 * r - slope * (13.549 - 12.34) + 0.014, 13.549],
        u: X,
        v: [0, slope * inv, -inv],
        n: [0, inv, slope * inv],
      };
      m.partId(name + ".grille", "grille");
      panel(m, field, 0.85 * r, 1.723, 0.043, "joint");
      const blades = m.lod === 2 ? 2 : m.lod === 1 ? Math.min(4, p.cheekGrille) : p.cheekGrille;
      for (let j = 0; j < blades; j++)
        m.patch(
          "trim",
          shift(field, 0, ((j + 0.5) / blades - 0.5) * 1.294),
          0.678 * r,
          0.742 / blades,
          0.059,
        );
    }
  }
}
