import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, up } from "../cruiser/mesh";
import { floor, lintel, sidePoint, leaves, aftJamb, foreJamb, panelId } from "./layout";
import { rail } from "./round";
import type { Skin, Paint } from "./skin";

/** @param m - Cabin or hatch. @param side - Signed half. @param colour - Plate.
 * @param a - Aft strip. @param b - Fore strip. @param low - Sill. @param high - Header.
 * @param base - Inboard X station relative to the wall. @param top - Outboard relief.
 * The same raked corners define the inside panel, skin and four edge returns.
 */
function leaf(
  m: Skin,
  side: number,
  colour: Paint,
  a: number,
  b: number,
  low: number,
  high: number,
  base: number,
  top: number,
) {
  const at = (z: number, y: number, l: number) => sidePoint(side, y, z, l);
  const p = at(a, low, top),
    q = at(b, low, top),
    r = at(b, high, top),
    s = at(a, high, top);
  const u = at(a, low, base),
    v = at(b, low, base),
    w = at(b, high, base),
    k = at(a, high, base);
  m.face(colour, [side, 0, 0], p, q, r, s);
  m.face("steel", [-side, 0, 0], u, v, w, k);
  m.face("ash", bow, q, v, w, r);
  m.face("seam", aft, p, u, k, s);
  m.face("pale", up, s, k, w, r);
  m.face("steel", down, p, u, v, q);
}
/** @param m - Six telescoping leaves. Each sits on its own track and keeps
 * the three rib shadows visible on the tail even with the opening at 100%.
 */
export function doors(m: Skin) {
  for (const side of [-1, 1]) {
    for (const [i, { lo, hi, offset }] of leaves(m.params.doorOpening).entries()) {
      if (m.furnished) m.select(panelId(side, i));
      leaf(m, side, i === 2 ? "ash" : "shell", lo, hi, floor, lintel, offset - 0.06, offset);
      leaf(
        m,
        side,
        "shell",
        hi - 0.19,
        hi - 0.014,
        floor + 0.035,
        lintel - 0.025,
        offset,
        offset + 0.062,
      );
      if (m.level === 2) continue;
      const tile = (paint: Paint, x: number, t: number, y: number, h: number, lift = 0.004) => {
        const p = (z: number, a: number) => sidePoint(side, a, z, offset + lift);
        m.face(paint, [side, 0, 0], p(x, y), p(t, y), p(t, h), p(x, h));
      };
      tile("seam", hi - 0.245, hi - 0.19, 0.43, 2.926);
      tile("steel", lo + 0.036, hi - 0.23, 0.54, 0.68);
      tile("seam", lo + 0.08, hi - 0.25, 2.54, 2.58);
      tile("seam", lo + 0.4, lo + 0.68, 1.53, 1.64);
      tile("carbon", lo + 0.44, lo + 0.64, 1.55, 1.62, 0.011);
      tile("gold", hi - 0.175, hi - 0.07, 2.28, 2.51, 0.068);
      if (!m.level)
        for (let j = 0; j < 6; j++) {
          const z = lo + 0.15 + 0.12 * j;
          tile("trench", z, z + 0.055, 0.89, 1.17);
          tile("pale", z + 0.055, z + 0.074, 0.89, 1.17);
        }
    }
    // The exposed rails are welded to the frame, not to the last leaf.
    if (m.furnished) m.select();
    for (let j = 0; j < 3; j++) {
      const a = -5.19 - j * 0.44;
      leaf(m, side, "shell", a - 0.11, a + 0.046, 0.49, 2.91, 0.002, 0.128);
      if (m.level < 2) leaf(m, side, "seam", a - 0.02, a + 0.01, 0.52, 2.88, 0.129, 0.135);
    }
  }
}
/** @param m - Full-width passenger deck with real cross-cabin sightlines.
 * Side rails stand outside the main clearance, braces and kick plates follow
 * the same tapered doorway as the moving leaves.
 */
export function cabin(m: Skin) {
  m.box("ash", [-1.965, 0.04, -5.6], [1.965, 0.374, 2.52]);
  m.box("trench", [-1.93, 0.374, -4.41], [1.93, floor, 2.54]);
  m.box("trench", [-1.32, lintel, -3.58], [1.32, 3.02, 2.54]);
  for (const side of [-1, 1]) {
    const axis: Vec3 = [side, 0, 0];
    const point = (y: number, z: number) => sidePoint(side, y, z);
    const p: Vec3 = [side * 1.965, 0.04, -5.61],
      q: Vec3 = [side * 1.965, 0.04, 2.51];
    const a: Vec3 = [side * 2.076, 0.21, -5.61],
      b: Vec3 = [side * 2.076, 0.21, 2.51];
    m.face("seam", axis, p, q, b, a);
    m.face("shell", axis, a, b, [b[0], 0.394, b[2]], [a[0], 0.394, a[2]]);
    m.face(
      "ash",
      up,
      [a[0], 0.394, a[2]],
      [b[0], 0.394, b[2]],
      [q[0], 0.394, q[2]],
      [p[0], 0.394, p[2]],
    );
    // Distinct fore/aft returns leave a trapezoidal opening, even at fleet detail.
    for (const [z, sign] of [
      [foreJamb, 1],
      [aftJamb, -1],
    ] as const) {
      const f = z + sign * 0.57;
      leaf(m, side, "shell", Math.min(z, f), Math.max(z, f), 0.38, 2.975, -0.119, 0.054);
      leaf(
        m,
        side,
        "ash",
        Math.min(z, z + 0.09 * sign),
        Math.max(z, z + 0.09 * sign),
        0.4,
        2.935,
        0.055,
        0.099,
      );
      if (m.level === 2) continue;
      const back = point(0.44, f),
        top = point(2.9, f);
      rail(m, "steel", back, top, 0.052, 0.052, 7);
      rail(
        m,
        "pale",
        sidePoint(side, 0.45, z + sign * 0.16, 0.077),
        sidePoint(side, 2.92, z + sign * 0.16, 0.077),
        0.04,
        0.04,
        8,
      );
      const strip = (lo: number, hi: number, c: Paint) => {
        const pt = (y: number, t: number) => sidePoint(side, y, z + sign * t, 0.061);
        m.face(c, axis, pt(lo, 0.25), pt(lo, 0.39), pt(hi, 0.39), pt(hi, 0.25));
      };
      strip(1.94, 2.01, "gold");
      strip(1.79, 1.9, "gold");
      strip(0.48, 0.74, "seam");
    }
    rail(m, "steel", [side * 1.41, 2.962, -5.24], [side * 1.41, 2.962, 2.36], 0.08, 0.08, 8);
    for (const z of [-3.8, 2.46]) {
      const dir = z > 0 ? aft : bow,
        near = z > 0 ? -1 : 1;
      const x = side * 1.75,
        top = side * 1.24;
      const bottom: Vec3 = [x, 0.4, z],
        crown: Vec3 = [top, 2.94, z + 0.49];
      m.face("steel", dir, [0, 0.4, z], bottom, crown, [0, 2.94, z + 0.49]);
      if (m.level === 2) continue;
      rail(
        m,
        "ash",
        [x * 0.83, 0.43, z + near * 0.09],
        [top * 0.83, 2.87, z + 0.49 + near * 0.09],
        0.046,
        0.046,
        7,
      );
      for (let i = 0; i < 6; i++) {
        const y = 0.62 + i * 0.32,
          t = z + ((y - 0.4) * 0.49) / 2.54 + near * 0.07;
        m.box(
          "trench",
          [side * 0.55 - 0.425, y, t - 0.035],
          [side * 0.55 + 0.425, y + 0.062, t + 0.035],
        );
      }
    }
    if (m.level === 2) continue;
    rail(m, "ash", [side * 1.01, 2.77, -3.24], [side * 1.01, 2.77, 2.23], 0.029, 0.029, 8);
    for (let j = 0; j < 10; j++) {
      const z = -3.26 + j * 0.537;
      m.tile("seam", 0.406, side * 0.21, side * 1.7, z, z + 0.484);
      m.tile("steel", 0.41, side * 0.268, side * 1.66, z + 0.042, z + 0.443);
      m.tile("ash", 0.414, side * 1.53, side * 1.57, z + 0.07, z + 0.413);
      m.box("steel", [side * 1.01 - 0.037, 2.755, z], [side * 1.01 + 0.037, 2.97, z + 0.065]);
      if (j % 2 === 0)
        m.box("window", [side * 1.22 - 0.033, 2.88, z], [side * 1.22 + 0.033, 2.934, z + 0.24]);
      if (m.level) continue;
      const post = (x: number, y: number, t: number): Vec3 => [side * x, y, z + t];
      rail(m, "seam", post(1.01, 2.77, 0.16), post(1.01, 2.51, 0.25), 0.017, 0.017, 6);
      rail(m, "seam", post(1.01, 2.77, 0.41), post(1.01, 2.51, 0.32), 0.017, 0.017, 6);
      rail(m, "gold", post(1.01, 2.52, 0.235), post(1.01, 2.52, 0.335), 0.022, 0.022, 6);
      m.face(
        "trench",
        axis,
        [side * 2.079, 0.22, z],
        [side * 2.079, 0.22, z + 0.43],
        [side * 2.079, 0.351, z + 0.43],
        [side * 2.079, 0.351, z],
      );
      m.face(
        "ash",
        axis,
        [side * 2.081, 0.24, z + 0.025],
        [side * 2.081, 0.24, z + 0.4],
        [side * 2.081, 0.329, z + 0.4],
        [side * 2.081, 0.329, z + 0.025],
      );
    }
  }
  // Low floor seams leave an unbroken centre stripe under the boarding anchor.
  for (let j = 0; j < 5 && m.level < 2; j++)
    m.box("seam", [-1.21, 2.894, -3 + j], [1.21, 2.939, -2.924 + j]);
}
