import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down } from "../cruiser/mesh";
import { sample } from "../../shared/paint";
import { count, mix, rail, tau } from "./round";
import type { Paint, Skin } from "./skin";
import { prow, stern } from "./shell";

/** z, half-width at the chines, dorsal ridge height, and vertical start.
 * A single loft sweeps up behind the second cockpit and breaks into the
 * shallow rear fairing. The lower central shell is absent across the doorway.
 */
type Frame = readonly [number, number, number, number];
const frames: readonly Frame[] = [
  [-8.42, 0.49, 4.49, 3.21],
  [-8.24, 0.81, 4.71, 3.09],
  [-7.61, 1.05, 5.09, 2.94],
  [-6.49, 1.24, 5.55, 2.94],
  [-5.72, 1.31, 5.81, 2.94],
  [-4.13, 1.37, 6.21, 2.94],
  [-3.06, 1.4, 6.37, 2.94],
  [-2.28, 1.4, 6.45, 2.94],
  [-1.58, 1.4, 6.425, 2.94],
  [-1.16, 1.4, 6.34, 2.94],
  [-0.25, 1.4, 6.02, 2.94],
  [0.63, 1.4, 5.68, 2.94],
  [1.74, 1.4, 5.23, 2.94],
  [2.5, 1.37, 4.91, 2.82],
  [3.53, 1.32, 4.48, 2.7],
  [4.62, 1.2, 4.0, 2.61],
  [5.89, 0.97, 3.49, 2.58],
  [6.65, 0.709, 3.21, 2.57],
  [6.985, 0.43, 3.13, 2.53],
  [7.07, 0.25, 3.09, 2.51],
];
/** @param frame - Reference station. @param sign - Outboard side.
 * @returns Longitudinal rails from the lower sill round the shoulder to the spine.
 */
function ribs([z, w, top, b]: Frame, sign: number): Vec3[] {
  const h = top - b;
  return [
    [sign * w, b, z],
    [sign * w * 0.993, b + h * 0.14, z],
    [sign * w * 0.946, b + h * 0.49, z],
    [sign * w * 0.875, b + h * 0.76, z],
    [sign * w * 0.81, b + h * 0.883, z],
    [sign * w * 0.735, b + h * 0.953, z],
    [sign * w * 0.6, b + h * 0.992, z],
    [sign * w * 0.38, top, z],
    [0, top, z],
  ];
}
/** @param m - Hull owner. @param variation - Prepared seed controlling individual inspection hatches.
 * Two-edge seam strips sit on their own ruled cell so marks cannot leave the skin when the slope changes.
 */
function dorsal(m: Skin, variation: number) {
  // Station 13 is the aft stop behind the elevated chair; 17 is the
  // forward dashboard bulkhead. Keep the rim on the seventh longitudinal
  // rail. The same point closes both the fuselage and the cockpit lining.
  const rim = (f: Frame, sign: number) => {
    const row = ribs(f, sign);
    if (m.furnished && f[0] >= 2.5 && f[0] <= 6.65)
      row[7] = [sign * Math.min(0.49, f[1] * 0.51), f[2], f[0]];
    return row;
  };
  for (const sign of [-1, 1])
    for (const [i, frame] of frames.entries()) {
      const next = frames[i + 1],
        a = rim(frame, sign);
      if (i === 0 || !next) {
        for (const [j, p] of a.entries()) {
          const q = a[j + 1];
          if (!q) break;
          m.face("ash", i === 0 ? aft : bow, p, q, [0, frame[3], frame[0]]);
        }
      }
      if (!next) break;
      const b = rim(next, sign);
      const bottom: Vec3 = [0, frame[3], frame[0]],
        bot2: Vec3 = [0, next[3], next[0]];
      m.face(
        i < 13 ? "steel" : "shell",
        down,
        bottom,
        [sign * frame[1], frame[3], frame[0]],
        [sign * next[1], next[3], next[0]],
        bot2,
      );
      for (const [j, p] of a.entries()) {
        const q = a[j + 1],
          r = b[j + 1],
          s = b[j];
        if (!q || !r || !s) break;
        if (m.furnished && j === 7 && i >= 13 && i < 17) {
          // Do not just increase the glass transmission: that would leave
          // a solid roof across both sight lines. Turn it down at the rim.
          const foot = (point: Vec3): Vec3 => [point[0], 3.02, point[2]];
          m.face("trench", [-sign, 0, 0], p, s, foot(s), foot(p));
          m.face("trench", [0, 1, 0], foot(p), foot(q), foot(r), foot(s));
          if (i === 13) m.face("trench", bow, p, q, foot(q), foot(p));
          if (i === 16) m.face("trench", aft, s, r, foot(r), foot(s));
          continue;
        }
        const normal: Vec3 = [sign * (q[1] - p[1]), sign * (p[0] - q[0]), 0];
        const idx = (i * 9 + j) * 11;
        const shade: Paint =
          i >= 13 && j >= (i >= 16 ? 4 : 5)
            ? "stripe"
            : j === 0 && i < 12
              ? "ash"
              : j === 7 && i >= 7 && i <= 10
                ? "ash"
                : j > 4 && i >= 2 && i < 9
                  ? "pale"
                  : "shell";
        m.face(shade, normal, p, q, r, s);
        // Recessed arch behind the forward hatch jamb. A dark inner liner
        // follows the actual rake, including the pale lip around the crown.
        if (i === 13 && j === 1 && m.level < 2) {
          const arc = (k: number, factor: number): Vec3 => {
            const a = (k * Math.PI) / 12;
            const z = 2.9 + 0.324 * factor * Math.cos(a);
            const y = 3.089 + 0.484 * factor * Math.sin(a);
            const w = 1.37 - (0.05 * (z - 2.5)) / 1.03;
            return [
              sign *
                (w * (0.993 - 0.135 * ((y - 2.82) / (4.91 - 0.417 * (z - 2.5) - 2.82) - 0.14)) +
                  0.024),
              y,
              z,
            ];
          };
          const base = (t: number): Vec3 => [sign * (1.962 - 0.035 * t), 0.46, 2.12 + 0.62 * t];
          const inner = (z: number): Vec3 => [sign * (1.395 - 0.035 * z), 2.91, 2.53 + 0.648 * z];
          for (let k = 0; k < 12; k++) {
            m.face("ash", normal, arc(k, 1.12), arc(k + 1, 1.12), arc(k + 1, 1), arc(k, 1));
            m.face("trench", normal, arc(k, 1), arc(k + 1, 1), inner(0.5));
          }
          m.face("trench", normal, inner(0), arc(12, 1), arc(0, 1), inner(1));
          m.face("steel", normal, base(0), inner(0), inner(1), base(1));
          m.face("trench", normal, base(0.09), inner(0.1), inner(0.85), base(0.88));
        }
        if (m.level === 2 || shade === "stripe") continue;
        // Blend both edges for small local paint marks and offset toward the visible half-space.
        const pos = (x: number, t: number, depth: number): Vec3 => {
          const v = mix(mix(p, q, x), mix(s, r, x), t);
          return [v[0] + sign * depth * (j > 5 ? 0.1 : 1), v[1] + (j > 2 ? depth : 0), v[2]];
        };
        const plate = (c: Paint, x0: number, x1: number, t0: number, t1: number, lift = 0.007) => {
          m.face(
            c,
            normal,
            pos(x0, t0, lift),
            pos(x1, t0, lift),
            pos(x1, t1, lift),
            pos(x0, t1, lift),
          );
        };
        if (i > 0 && (i % 2 === 0 || i === 9 || i === 11)) plate("seam", 0, 1, 0, 0.015);
        if ((j === 2 && i < 15) || (j === 6 && i < 12)) plate("seam", 0, 0.023, 0, 1);
        if (i === 10 && j >= 3) plate("ash", 0, 1, 0.44, 0.71, 0.012);
        if (m.level) continue;
        if (j === 1 && i >= 10 && i < 15) continue; // preserve the two clean roundel fields
        if (sample(variation, idx) < 0.115 && j !== 3 && i < 15) {
          plate(shade === "ash" ? "shell" : "ash", 0.12, 0.64, 0.08, 0.65, 0.009);
          plate("seam", 0.18, 0.22, 0.13, 0.52, 0.017);
          plate("seam", 0.28, 0.32, 0.13, 0.52, 0.017);
        }
        if (i > 1 && i < 13 && sample(variation, idx + 1) > 0.52) {
          const x = sample(variation, idx + 2) * 0.45 + 0.1;
          plate("seam", x, x + 0.068, 0.81, 0.93, 0.017);
          plate("pale", x + 0.07, x + 0.154, 0.812, 0.92, 0.017);
        }
      }
    }
}
/** @param m - Physical hull. @param sign - Port or starboard. An eight-spoke
 * roundel follows the sloping outer cheek and stays clear of the cabin frame.
 */
function crest(m: Skin, sign: number) {
  if (m.level === 2) return;
  const n = count(m, 48, 24, 16);
  const normal: Vec3 = [sign, 0.09, 0.04];
  const spot = (z: number, y: number): Vec3 => {
    const station = 1.52 + z,
      h = 3.76 + y,
      w = station < 1.74 ? 1.4 : 1.4 - 0.0395 * (station - 1.74);
    const v = (h - 2.94) / (5.32 - 0.409 * z - 2.94);
    return [sign * (w * (0.993 - 0.1343 * (v - 0.14)) + 0.019), h, station];
  };
  const at = (r: number, i: number) =>
    spot(r * Math.cos((tau * i) / n), r * Math.sin((tau * i) / n));
  for (let i = 0; i < n; i++) {
    m.face("trench", normal, at(0.394, i), at(0.394, i + 1), at(0.36, i + 1), at(0.36, i));
    if (m.level < 2) {
      m.face("steel", normal, at(0.333, i), at(0.333, i + 1), at(0.322, i + 1), at(0.322, i));
    }
    m.face("trench", normal, spot(0, 0), at(0.13, i), at(0.13, i + 1));
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * n) / 8;
    m.face(
      "trench",
      normal,
      at(0.12, a - 0.052 * n),
      at(0.12, a + 0.052 * n),
      at(0.286, a + 0.015 * n),
      at(0.286, a - 0.015 * n),
    );
  }
}
/** @param m - Fuselage. @param variation - Addressed panel wear. */
export function hull(m: Skin, variation: number) {
  dorsal(m, variation);
  prow(m, variation);
  stern(m);
  for (const sign of [-1, 1]) crest(m, sign);
}

/** z, mounting elevation, transverse radius, crown elevation and following finish.
 * Two continuous arches share a sculpted red saddle, with narrow black seals.
 */
const canopyRows: readonly (readonly [number, number, number, number, Paint])[] = [
  [2.03, 4.21, 0.61, 5.15, "stripe"],
  [2.31, 4.12, 0.754, 5.23, "stripe"],
  [2.51, 4.045, 0.8, 5.26, "carbon"],
  [2.57, 4.023, 0.804, 5.265, "glass"],
  [2.86, 3.93, 0.814, 5.26, "glass"],
  [3.23, 3.82, 0.819, 5.16, "glass"],
  [3.58, 3.695, 0.817, 5.015, "glass"],
  [3.785, 3.63, 0.812, 4.894, "carbon"],
  [3.836, 3.609, 0.811, 4.86, "stripe"],
  [4.15, 3.506, 0.801, 4.709, "stripe"],
  [4.56, 3.377, 0.797, 4.55, "stripe"],
  [4.713, 3.32, 0.792, 4.525, "carbon"],
  [4.772, 3.3, 0.791, 4.529, "glass"],
  [5.11, 3.197, 0.779, 4.533, "glass"],
  [5.55, 3.08, 0.75, 4.394, "glass"],
  [6.08, 2.962, 0.69, 4.15, "glass"],
  [6.398, 2.9, 0.621, 3.918, "carbon"],
  [6.456, 2.884, 0.61, 3.874, "stripe"],
  [6.643, 2.89, 0.56, 3.76, "stripe"],
  [6.873, 2.927, 0.484, 3.55, "stripe"],
  [7.018, 3.023, 0.36, 3.339, "stripe"],
];
/** @param m - Signed World drawer. Keep the assembly callback unary;
 * the exterior scheduler passes a seed as its second argument. */
export function canopy(m: Skin) {
  inspectionCanopy(m);
}

/** @param m - Canopy shell. Vary angular window width with position to wrap
 * opaque frames around each pane. The stepped seats are behind the glazing.
 * @param quality - Near inspection sampling, absent in the signed World.
 */
export function inspectionCanopy(m: Skin, quality: GalleryGeometryQuality = "standard") {
  // Keep the original frame and pane breakpoints below. Fractional
  // tessellation samples can otherwise shift the glazing width by a rib.
  const halves = count(m, quality === "ultra" ? 42 : quality === "high" ? 28 : 14, 9, 4);
  for (const [i, row] of canopyRows.entries()) {
    const next = canopyRows[i + 1];
    const ring = ([z, y, w, h]: typeof row, k: number): Vec3 => {
      const angle = (k * Math.PI) / (2 * halves);
      return [w * Math.sin(angle), y + (h - y) * Math.cos(angle), z];
    };
    for (let j = -halves; j < halves; j++) {
      const p = ring(row, j),
        q = ring(row, j + 1);
      if (!i || !next) m.face("stripe", i ? bow : aft, p, q, [0, row[1], row[0]]);
      // The raised tub ends below the top of the arch. Return its lining
      // across the two end seals so no exterior plating shows inside.
      if (m.furnished && (i === 2 || i === 11)) m.face("trench", bow, p, q, [0, row[1], row[0]]);
      if (!next) continue;
      const t = ring(next, j),
        r = ring(next, j + 1),
        angle = Math.abs((j + 0.5) / halves),
        u = halves > 14 ? (Math.floor(angle * 14) + 0.5) / 14 : angle;
      const pane = row[4] === "glass" || row[4] === "carbon";
      const edge = m.furnished ? (i < 8 ? 0.608 : 0.667) : i < 8 ? 0.55 : 0.652;
      const coat: Paint =
        pane && u >= edge ? "stripe" : pane && u >= edge - 0.08 ? "carbon" : row[4];
      // Along a row, the normal follows the elliptical section. The
      // longitudinal derivative accounts for the rising saddle between cabins.
      const glazing = (v: Vec3): Vec3 => {
        const f = v[2] === row[0] ? row : next;
        const x = v[0] / f[2],
          y = (v[1] - f[1]) / (f[3] - f[1]);
        const dz = next[0] - row[0];
        const nx = x / f[2],
          ny = y / (f[3] - f[1]);
        return [
          nx,
          ny,
          -(
            nx * x * (next[2] - row[2]) +
            ny * ((1 - y) * (next[1] - row[1]) + y * (next[3] - row[3]))
          ) / dz,
        ];
      };
      if (m.furnished && coat === "glass") m.select(i < 8 ? "upper.pane" : "forward.pane");
      m.face(coat, [p[0] + q[0], 1 - u, 0], p, q, r, t, glazing);
      if (m.furnished && coat === "glass") m.select();
    }
    if (next)
      for (const side of [-1, 1]) {
        const bottom = (r: typeof row, offset: number): Vec3 => [
          side * (r[2] + offset),
          r[1] - 0.055,
          r[0],
        ];
        m.face(
          "faded",
          [side, 0, 0],
          ring(row, side * halves),
          bottom(row, 0.035),
          bottom(next, 0.035),
          ring(next, side * halves),
        );
        if (!m.level && i % 3 === 0) {
          const a = bottom(row, 0.038),
            b = mix(a, bottom(next, 0.038), 0.66);
          rail(m, "ash", a, b, 0.029, 0.029, 6);
        }
      }
  }
  if (m.furnished) return; // the inspection edition fits the four independent stations
  if (m.level !== 2)
    for (const [z, y] of [
      [5.43, 3.89],
      [3.01, 4.72],
    ] as const) {
      m.box("trench", [-0.38, y - 0.56, z - 0.24], [0.38, y + 0.15, z - 0.062]);
      m.box("steel", [-0.234, y + 0.03, z - 0.113], [0.234, y + 0.242, z + 0.037]);
      for (const sign of [-1, 1]) {
        rail(
          m,
          "ash",
          [0.3 * sign, y - 0.26, z - 0.04],
          [0.245 * sign, y + 0.204, z - 0.032],
          0.033,
          0.033,
          7,
        );
        if (!m.level)
          m.box(
            "window",
            [sign * 0.24 - 0.046, y - 0.13, z + 0.38],
            [sign * 0.24 + 0.046, y - 0.08, z + 0.412],
          );
      }
    }
}
