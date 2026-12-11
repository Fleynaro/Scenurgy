import type { Vec3 } from "@scenurgy/contracts";
import { centre, hub } from "./profile";
import { Plate } from "./prow-plates";
import type { Paint, Skin } from "./skin";

// The lateral corridors start just inside the hub. The outermost structural
// station fits inside the chamfered block and stops behind the rolling seal.
const root = hub - 6,
  end = 320,
  lip = 367,
  span = 31;
/** @param x - Distance along either passage in drawing units. @returns Crown above the centre plane. */
const height = (x: number): number => 74 - (19 * (x - root)) / (end - root);
/** @param x - Lateral station. @returns Half width at the waist of the octagon. */
const waist = (x: number): number => 40 + (10 * (x - root)) / (end - root);

/** Fit a true cylindrical hole into a rectangular maintenance plate. The
 * two long edges meet the surrounding armour at every representation.
 * @param s - Top or bottom crown, using Z across and X along the passage.
 * @param x - Distance from the ship's centreline to the access shaft. */
function shaft(s: Plate, x: number): void {
  const { point: p, m, normal } = s;
  const sides = m.level ? 8 : 16;
  const floor = p(0, x, -10);
  const at = (i: number, r: number, h: number): Vec3 => {
    const a = (i * 2 * Math.PI) / sides,
      u = Math.cos(a),
      v = Math.sin(a);
    const distance = r || 15 / Math.max(Math.abs(u), Math.abs(v));
    return p(distance * u, x + distance * v, h);
  };
  for (let i = 0; i < sides; i++) {
    const a = at(i, 9, 0),
      b = at(i + 1, 9, 0),
      c = at(i + 1, 8, -10),
      d = at(i, 8, -10);
    m.face("ash", normal, at(i, 0, 0), at(i + 1, 0, 0), b, a);
    const inward: Vec3 = [floor[0] - a[0], 0, centre - a[2]];
    if (m.level === 0) {
      const e = at(i, 8, -2),
        f = at(i + 1, 8, -2);
      m.face("steel", normal, a, b, f, e);
      m.face("trench", inward, e, f, c, d);
    } else m.face("carbon", inward, a, b, c, d);
    m.face("carbon", normal, c, d, floor);
  }
}

/** @param s - Crown of one corridor. @param starboard - Negative-X corridor.
 * The covers sit outside the actual hole footprints, including on the belly. */
function hatches(s: Plate, starboard: boolean): void {
  const { m } = s;
  const holes = starboard ? [222] : [220, 285];
  let cursor = root;
  for (const x of holes) {
    s.patch("shell", -span, span, cursor, x - 15);
    s.patch("dusk", -span, -15, x - 15, x + 15);
    s.patch("dusk", 15, span, x - 15, x + 15);
    shaft(s, x);
    cursor = x + 15;
  }
  s.patch("shell", -span, span, cursor, end);
  if (!starboard) s.patch("stripe", -29, -16, 126, 181, 0.32);
  if (m.level === 2) return;
  for (const k of [-1, 1]) {
    const u = k * 15;
    s.patch("steel", u - 0.67, u + 0.67, 98, 297, 0.59);
    s.patch("ash", k * 27, k * 30, 92, 312, 0.5);
    s.patch("slate", u - 1, u + 1, 295, 306, 0.66, k * 12);
  }
  for (const x of [98, 126, 181, 204, 236, 268, 302, 315])
    s.patch("slate", -29, 29, x, x + 1, 0.87);
  // Bright keepers across the access hatches are useful at medium distance.
  s.pad("ash", -9, 8, 106, 122, 3);
  s.pad("dusk", -20, 20, 305, 313, 2.1);
  if (starboard) {
    s.pad("slate", -6, 2, 126, 166, 2.7);
    s.patch("ash", -5, 0, 128, 163, 3);
    s.pad("ash", -11, 11, 270, 292, 2.1);
    s.patch("faded", -8, 7, 274, 288, 2.5);
  } else {
    s.patch("ash", -12, 12, 245, 266, 0.63);
    for (const x of [246, 252, 258, 264]) s.patch("steel", -10, 11, x, x + 3, 1);
  }
  if (m.level !== 0) return;
  for (const x of holes) {
    s.patch("steel", -14, -11, x - 14, x + 14, 0.51);
    s.patch("steel", 11, 14, x - 14, x + 14, 0.51);
    s.pad("slate", 17, 23, x - 11, x + 8, 2.5);
    s.pad("ash", -21, -16, x - 8, x + 14, 2.2);
    for (const u of [-12, 12]) s.patch("dusk", u - 0.9, u + 0.9, x + 7, x + 10, 0.93);
  }
  for (const x of [102, 171, 195, 240, 299]) {
    s.patch("slate", -26, -22, x, x + 4, 0.91);
    s.patch("slate", 22, 26, x + 2, x + 6, 0.91);
  }
  s.pad("ash", -11, -5, 143, 162, 2.2);
  s.pad("slate", -8, 8, 170, 176, 2.5);
  s.pad("dusk", 8, 13, 130, 151, 1.9);
  for (let i = 0; i < 5; i++) s.patch("steel", 9, 12, 131 + 4 * i, 133 + 4 * i, 2.3);
  if (starboard) {
    s.patch("dusk", -6, -3, 276, 284, 2.64);
    s.patch("ash", -5, 5, 277, 279, 2.79);
  } else {
    for (let i = 0; i < 9; i++) s.patch("dusk", -26, -20, 130 + i * 5.5, 132 + i * 5.5, 0.94);
    s.pad("dusk", 3, 10, 126, 140, 2.2);
  }
}

/** @param m - Both lateral passages share one docking owner. @param sign - Reflected X axis.
 * The side facets are ruled between crown and waist. Their lower edges
 * disappear into the conical hull until the last exposed portion of the cutout. */
function corridor(m: Skin, sign: number): void {
  for (const k of [-1, 1]) {
    const top = new Plate(m, [0, k, 0], (z, x, h = 0) => [
      sign * x,
      k * (height(x) + h),
      centre + z,
    ]);
    hatches(top, sign < 0);
    for (const d of [-1, 1]) {
      const p = (x: number, v: number, h = 0): Vec3 => [
        sign * x,
        k * (height(x) * (1 - v) + 23 * v + h),
        centre + d * (span * (1 - v) + waist(x) * v + h),
      ];
      const axis: Vec3 = [0, k, d];
      if (m.level === 2) {
        m.face("dusk", axis, p(root, 0), p(end, 0), p(end, 1), p(root, 1));
        continue;
      }
      // Both the width and the height change along the passage. Split the
      // resulting twisted surface into contiguous panels at the seams. A
      // single long backing quad would cut across the middle plates.
      const count = m.level ? 5 : 9;
      for (let i = 0; i < count; i++) {
        const start = root + (i * (end - root)) / count,
          x = start + 1.3,
          f = root + ((i + 1) * (end - root)) / count;
        const paint = i === count - 2 ? "ash" : i % 3 ? "shell" : "dusk";
        m.face("slate", axis, p(start, 0), p(x, 0), p(x, 1), p(start, 1));
        m.face(paint, axis, p(x, 0), p(f, 0), p(f, 1), p(x, 1));
        if (m.level === 0) {
          m.face(
            "steel",
            axis,
            p(x, 0.03, 0.7),
            p(x + 1.2, 0.03, 0.7),
            p(x + 1.2, 0.22, 0.7),
            p(x, 0.22, 0.7),
          );
          if (i % 3 === 1)
            m.face(
              "ash",
              axis,
              p(x + 3, 0.78, 0.68),
              p(f - 2, 0.78, 0.68),
              p(f - 2, 0.86, 0.68),
              p(x + 3, 0.86, 0.68),
            );
        }
      }
    }
  }
  for (const d of [-1, 1]) {
    const side = (x: number, y: number): Vec3 => [sign * x, y, centre + d * waist(x)];
    m.face("steel", [0, 0, d], side(root, 23), side(end, 23), side(end, -23), side(root, -23));
  }
  // A single back plate fits the circular sleeve into its octagonal housing.
  const p = (y: number, z: number): Vec3 => [sign * end, y, centre + z];
  const h = height(end),
    b = waist(end),
    axis: Vec3 = [sign, 0, 0];
  m.face("steel", axis, p(-23, -b), p(23, -b), p(23, b), p(-23, b));
  for (const k of [-1, 1])
    m.face("ash", axis, p(k * 23, -b), p(k * 23, b), p(k * h, span), p(k * h, -span));
}

/** The radial seal turns back into the sleeve. Its dark end wall therefore
 * stays behind the raised lip even under a nearly tangential camera.
 * @param m - Shared docking assembly. @param sign - Side along X. */
function lock(m: Skin, sign: number): void {
  const count = m.level === 0 ? 24 : m.level === 1 ? 16 : 10;
  const point = (x: number, r: number, i: number): Vec3 => {
    const a = (2 * Math.PI * i) / count;
    return [sign * x, r * Math.cos(a), centre + r * Math.sin(a)];
  };
  const axis: Vec3 = [sign, 0, 0];
  for (let i = 0; i < count; i++) {
    const a = (2 * Math.PI * (i + 0.5)) / count;
    const radial: Vec3 = [0, Math.cos(a), Math.sin(a)];
    const band = (
      paint: Paint,
      x: number,
      r: number,
      f: number,
      t: number,
      normal: Vec3 = radial,
    ): void => {
      m.face(paint, normal, point(x, r, i), point(x, r, i + 1), point(f, t, i + 1), point(f, t, i));
    };
    const paint = i % 6 === 1 ? "dusk" : i % 5 === 3 ? "ash" : "shell";
    if (m.level === 0) {
      band("steel", end, 44, 323, 44);
      band("dusk", 323, 44, 326, 42);
      band(paint, 326, 42, 347, 38);
      band("slate", 347, 38, 348, 37.8);
      band(paint, 348, 37.8, 363, 34);
      band("ash", 363, 34, lip, 34);
    } else if (m.level === 1) {
      band("ash", end, 44, 325, 42);
      band(paint, 325, 42, 363, 34);
      band("dusk", 363, 34, lip, 34);
    } else band("shell", end, 44, lip, 34);
    band("dusk", lip, 34, lip, 31, axis);
    band("trench", lip, 31, 355, 29, [0, -radial[1], -radial[2]]);
    m.face("carbon", axis, point(355, 29, i), point(355, 29, i + 1), point(355, 0, i));
  }
  if (m.level === 2) return;
  const gate = new Plate(m, axis, (z, y, h = 0) => [sign * (355 + h), y, centre + z]);
  gate.pad("steel", -20, 20, -20, 20, 1.2, 0, "trench");
  gate.patch("carbon", -18, 18, -17, 17, 1.5);
  gate.pad("slate", -28, 28, -2, 2, 3.7);
  for (const z of [-11, 11]) {
    gate.pad("steel", z - 1, z + 1, -26, 26, 3.2);
    if (m.level !== 0) continue;
    for (const k of [-1, 1]) {
      const y = k * 10;
      gate.pad("trench", z - 7, z + 7, y - 6, y + 6, 2.6);
      gate.patch("slate", z - 5, z - 3, y - 4, y + 4, 3.2);
      gate.patch("steel", z + 2, z + 5, y - 3, y + 3, 3.1);
      gate.pad("steel", z - 4, z + 6, y - 3, y - 1, 1.5, 2.5);
    }
  }
  if (m.level === 0) {
    for (const z of [-4, 5]) gate.pad("steel", z - 1, z + 1, -26, 26, 2.9);
    for (const y of [-21, 21]) gate.pad("slate", -17, 17, y - 1, y + 1, 2.9);
    gate.pad("ash", -4, 4, -3, 3, 1.5, 3.5);
  }
}

/** @param m - Full-width writer. Install the differently plated corridors
 * and coaxial docking collars on the two recessed flanks of the main disc. */
export function docks(m: Skin): void {
  for (const sign of [-1, 1]) {
    corridor(m, sign);
    lock(m, sign);
  }
}
