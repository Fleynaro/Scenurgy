import type { Vec3 } from "@scenurgy/contracts";
import { count, oval, rail, shift, tau } from "./round";
import type { Skin } from "./skin";
import { wingCentre } from "./wings";

/** @param side - X sign. @returns Common ball and contact centre in reference metres. */
export const sideCentre = (side: number): Vec3 => [side * 3.5, 1.55, 2.25];
/** Wrap a structural band around the spherical window. Use a radial return on
 * both edges at close range so the glazing reveals a frame with real thickness.
 * @param m - Owner. @param c - Bubble centre. @param r - Outside radius.
 * @param tilt - Inclination of the longitudinal rib. @param width - Band width.
 * @param cross - Run perpendicular to the equator. @param pivot - Sweep about the lateral mount.
 */
function band(
  m: Skin,
  c: Vec3,
  r: number,
  tilt: number,
  width: number,
  cross = false,
  pivot = false,
): void {
  const n = count(m, 36, 20, 10);
  const pt = (i: number, v: number, h: number): Vec3 => {
    const a = (tau * (i % n)) / n,
      x = Math.sin(a) * h,
      z = Math.cos(a) * h;
    return shift(
      c,
      pivot
        ? [x, z * Math.sin(tilt) + v * Math.cos(tilt), z * Math.cos(tilt) - v * Math.sin(tilt)]
        : cross
          ? [v, x, z]
          : [x * Math.cos(tilt) - v * Math.sin(tilt), x * Math.sin(tilt) + v * Math.cos(tilt), z],
    );
  };
  const normal: Vec3 = pivot
    ? [0, Math.cos(tilt), -Math.sin(tilt)]
    : cross
      ? [1, 0, 0]
      : [-Math.sin(tilt), Math.cos(tilt), 0];
  for (let i = 0; i < n; i++) {
    const d = pt(i + 0.5, 0, 1),
      radial: Vec3 = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const p = pt(i, -width, r),
      q = pt(i, width, r),
      s = pt(i + 1, -width, r),
      t = pt(i + 1, width, r);
    m.face("shell", radial, p, q, t, s);
    if (!m.level) {
      m.face("ash", normal, q, t, pt(i + 1, width, r - 0.045), pt(i, width, r - 0.045));
      m.face(
        "seam",
        [-normal[0], -normal[1], -normal[2]],
        p,
        s,
        pt(i + 1, -width, r - 0.045),
        pt(i, -width, r - 0.045),
      );
    }
  }
}
/** @param m - Wing owner. The leading spar crosses a smoked sphere, leaving
 * dark spherical caps visible above and below the wing in the head-on view.
 */
export function wingBubble(m: Skin): void {
  const c = wingCentre(m.params.wingspan);
  oval(m, "glass", c, [0.805, 0.805, 0.805], count(m, 28, 16, 8), count(m, 16, 10, 6));
  band(m, c, 0.828, 1.16, 0.096);
  band(m, c, 0.828, 1.16 + Math.PI / 2, 0.075);
  if (m.level !== 2) {
    band(m, c, 0.814, 0, 0.041, true);
    oval(m, "carbon", c, [0.69, 0.69, 0.69], count(m, 16, 10, 6), count(m, 8, 6, 4));
  }
  for (const s of [-1, 1]) {
    const offset = (z: number): Vec3 => shift(c, [0.21 * s, 0.329 * s, z]);
    rail(m, "seam", offset(0.565), offset(0.735), 0.185, 0.159, count(m, 16, 10, 6));
    if (m.level < 2) {
      rail(m, "steel", offset(0.734), offset(0.755), 0.13, 0.11, 12);
      rail(m, "ash", offset(0.753), offset(0.774), 0.07, 0.068, 10);
    }
  }
}
/** @param m - Optional pair of clear observation spheres. The seat, long
 * backrest, armatures and lower footrest remain visible through the curved shell.
 */
export function blisters(m: Skin): void {
  for (const side of [-1, 1]) {
    const c = sideCentre(side);
    const point = (x: number, y: number, z: number): Vec3 => shift(c, [side * x, y, z]);
    rail(
      m,
      "steel",
      point(-2.06, 0.44, -0.28),
      point(-0.73, 0, 0),
      0.122,
      0.115,
      count(m, 12, 8, 6),
    );
    rail(m, "ash", point(-2.04, 0.54, -0.32), point(-0.8, 0.09, 0), 0.055, 0.052, 6, false);
    rail(m, "trench", point(-1.03, 0, 0), point(-0.82, 0, 0), 0.245, 0.2, count(m, 16, 10, 6));
    if (m.furnished) m.select(side < 0 ? "port.pane" : "starboard.pane");
    oval(m, "clear", c, [0.9, 0.9, 0.9], count(m, 32, 20, 8), count(m, 18, 12, 6));
    if (m.furnished) {
      m.select();
      // Keep a single hoop between the side bearings. A crossed band
      // through the middle of the viewport obstructed the empty chair.
      band(m, c, 0.937, 0, 0.055);
      band(m, c, 0.933, Math.PI / 2, 0.059, false, true);
      if (m.level < 2) {
        m.box("gold", shift(c, [-0.123, 0.887, -0.093]), shift(c, [0.123, 0.955, 0.093]));
        for (const k of [-1, 1])
          for (let j = 0; j < (m.level === 0 ? 5 : 2); j++) {
            const a = 0.52 + j * 0.134;
            rail(
              m,
              "steel",
              point(k * 0.93 * Math.sin(a), 0, 0.93 * Math.cos(a)),
              point(k * 0.944 * Math.sin(a), 0, 0.944 * Math.cos(a)),
              0.014,
              0.014,
              6,
            );
          }
      }
    } else {
      band(m, c, 0.941, 0, 0.069);
      band(m, c, 0.935, 1.132, 0.046, false, true);
      band(m, c, 0.934, -1.132, 0.046, false, true);
      if (m.level !== 2) {
        band(m, c, 0.935, Math.PI / 2, 0.041, false, true);
        band(m, c, 0.946, 0, 0.027, true);
      }
    }
    rail(m, "ash", point(0.84, 0, 0), point(0.958, 0, 0), 0.209, 0.203, count(m, 22, 12, 7));
    rail(m, "trench", point(0.96, 0, 0), point(1.05, 0, 0), 0.184, 0.198, count(m, 22, 12, 7));
    rail(m, "steel", point(1.051, 0, 0), point(1.078, 0, 0), 0.152, 0.124, count(m, 18, 10, 6));
    if (m.level < 2) rail(m, "seam", point(1.077, 0, 0), point(1.082, 0, 0), 0.073, 0.063, 12);
    if (m.furnished) continue;
    m.box("trench", shift(c, [-0.32, -0.36, -0.39]), shift(c, [0.32, -0.24, 0.22]));
    m.box("steel", shift(c, [-0.275, -0.27, -0.46]), shift(c, [0.275, 0.432, -0.31]));
    if (m.level === 2) continue;
    m.box("ash", shift(c, [-0.24, 0.34, -0.45]), shift(c, [0.24, 0.535, -0.27]));
    m.box("trench", shift(c, [-0.25, -0.62, 0.14]), shift(c, [0.25, -0.56, 0.43]));
    m.box("gold", shift(c, [-0.125, 0.9, -0.146]), shift(c, [0.125, 0.952, 0.146]));
    for (const k of [-1, 1]) {
      rail(m, "seam", point(0.65 * k, 0, 0), point(0.31 * k, -0.33, 0.13), 0.049, 0.041, 7);
      rail(m, "steel", point(0.27 * k, -0.32, 0.03), point(0.23 * k, -0.6, 0.36), 0.037, 0.032, 7);
      rail(m, "carbon", point(0.28 * k, -0.32, 0.18), point(0.27 * k, 0.07, 0.32), 0.032, 0.032, 7);
      if (!m.level) {
        m.box(
          "carbon",
          shift(c, [0.238 * k - 0.08, -0.02, 0.31]),
          shift(c, [0.238 * k + 0.08, 0.112, 0.36]),
        );
        m.box(
          "window",
          shift(c, [0.238 * k - 0.05, 0.01, 0.36]),
          shift(c, [0.238 * k + 0.05, 0.083, 0.377]),
        );
        for (let j = 0; j < 5; j++) {
          const a = 0.48 + j * 0.104;
          rail(
            m,
            "steel",
            point(k * 0.94 * Math.sin(a), 0, 0.94 * Math.cos(a)),
            point(k * 0.95 * Math.sin(a), 0, 0.95 * Math.cos(a)),
            0.015,
            0.015,
            6,
          );
        }
      }
    }
  }
}
