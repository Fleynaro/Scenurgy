import type { Vec3 } from "@scenurgy/contracts";
import { up, down, bow, aft } from "../cruiser/mesh";
import { frames, section } from "./loft";
import type { Frame } from "./loft";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";

/** @param z - Hull station. @returns Distance from centre line to the track for each rolling door. */
export const track = (z: number) => section(z)[1] - 4;
/** @param opening - Requested percent. @param z - Station.
 * @returns Half-width of unobstructed space. Ten percent of the width is reserved
 * for the final cassette. This keeps the door edges distinct, even at full travel. */
export const gap = (opening: number, z: number) => track(z) * 0.009 * opening;

/** @param m - Centrebody. @param a - Aft frame. @param b - Fore frame.
 * Topside is cut away over the bay. The floor and sidewalls meet the two stop
 * bulkheads, so a vertical ray through open leaves reaches the floor.
 */
function centre(m: Skin, a: Frame, b: Frame): void {
  const [z, l, , h] = a,
    [f, r, , k] = b;
  const span = (paint: Paint, sign: number, low: number, high: number, offset = 0) => {
    m.face(
      paint,
      sign > 0 ? up : down,
      [-l * low, h * sign + offset, z],
      [l * high, h * sign + offset, z],
      [r * high, k * sign + offset, f],
      [-r * low, k * sign + offset, f],
    );
  };
  span("dusk", -0.86, 1, 1);
  if (z < 18 || z >= 492) {
    span("shell", 1, 1, 1);
    if (z < 18 && m.level !== 2) {
      for (let i = 1; i <= 6; i++)
        span(i % 2 === 0 ? "ash" : "dusk", 1, 1 - i / 4, i / 4 - 0.967, 0.14);
    }
    if (z === -20 || z === 492) {
      const end = z === -20 ? b : a;
      const w = end[1] - 4,
        y = end[3],
        s = end[0];
      m.face("steel", z === -20 ? bow : aft, [-w, 0, s], [w, 0, s], [w, y, s], [-w, y, s]);
    }
    return;
  }
  const u = l - 4,
    v = r - 4;
  m.face("trench", up, [-u, 0, z], [u, 0, z], [v, 0, f], [-v, 0, f]);
  for (const sign of [-1, 1]) {
    m.face("ash", up, [sign * u, h, z], [sign * l, h, z], [sign * r, k, f], [sign * v, k, f]);
    m.face(
      "steel",
      [-sign, 0, 0],
      [sign * u, 0, z],
      [sign * v, 0, f],
      [sign * v, k, f],
      [sign * u, h, z],
    );
    if (m.level === 2) continue;
    const n = Math.ceil((f - z) / 19);
    for (let i = 0; i < n; i++) {
      const p = z + ((f - z) * (i + 0.09)) / n,
        q = z + ((f - z) * (i + 0.87)) / n;
      const point = (s: number, t: number): Vec3 => [
        sign * (track(s) - 0.19),
        t * section(s)[3],
        s,
      ];
      const stripe = (c: Paint, y0: number, y1: number) => {
        m.face(c, [-sign, 0, 0], point(p, y0), point(q, y0), point(q, y1), point(p, y1));
      };
      stripe("carbon", 0.12, 0.74);
      stripe("window", 0.79, 0.84);
      if (m.level === 0) stripe("ash", 0.03, 0.1);
      m.tile(
        i % 3 === 0 ? "gold" : "slate",
        0.12,
        Math.min(sign * 1, sign * 2.1),
        Math.max(sign * 1, sign * 2.1),
        p,
        q,
      );
    }
  }
}

/** @param m - Hull assembly. Close the fore and aft bulkheads and model the
 * recessed loading doors and small light bars across the blunt cutwater.
 */
export function hull(m: Skin): void {
  for (const [i, a] of frames.entries()) {
    const b = frames[i + 1];
    if (b) centre(m, a, b);
  }
  bulkheads(m);
}

/** @param m - Common prow and transom. Both flight deck editions terminate
 * at these same hull stations; neither installs a second cap over the bay.
 */
export function bulkheads(m: Skin): void {
  for (const z of [-355, 500]) {
    const [, w, , h] = section(z);
    const q = z === 500 ? 499.1 : z;
    m.face(
      z > 0 ? "ash" : "steel",
      z > 0 ? bow : aft,
      [-w, -h * 0.86, q],
      [w, -h * 0.86, q],
      [w, h, q],
      [-w, h, q],
    );
  }
  m.box("trench", [-14, -6, 498], [14, 7, 499.42]);
  for (const sign of [-1, 1]) {
    const x = sign * 7.2;
    m.box("steel", [x - 6.6, -5.4, 499], [x + 6.6, 6.2, 499.66]);
    if (m.level === 2) continue;
    for (let i = 0; i < 5; i++)
      m.tile("slate", 13.25, x - 5.5 + i * 2.5, x - 4.3 + i * 2.5, 495, 498);
    m.box("pale", [sign * 15.7 - 1, -7, 497], [sign * 15.7 + 1, 8, 500]);
  }
}

/** @param m - Hangar assembly. @param seed - Stable surface variation.
 * Angular armour panels follow the tapered tracks. Narrow segments retract
 * underneath the fixed outer rails, always leaving an unscaled inner edge.
 */
export function covers(m: Skin, seed: number): void {
  for (const sign of [-1, 1]) {
    const opening = m.params.bayOpening;
    const point = (z: number, t: number, offset: number): Vec3 => {
      const w = track(z),
        s = gap(opening, z);
      return [sign * (s + (w - s) * t), section(z)[3] + offset, z];
    };
    const strip = (c: Paint, z: number, f: number, u: number, v: number, lift: number) => {
      m.face(c, up, point(z, u, lift), point(z, v, lift), point(f, v, lift), point(f, u, lift));
    };
    for (const [idx, a] of frames.entries()) {
      const b = frames[idx + 1];
      if (!b || a[0] < 18 || a[0] >= 492) continue;
      const z = a[0],
        f = b[0];
      const n = Math.ceil((f - z) / (m.level === 0 ? 13 : m.level === 1 ? 34 : 160));
      for (const edge of [0, 1]) {
        if (opening === 0 && edge === 0) continue;
        m.face(
          edge === 0 ? "slate" : "stripe",
          [sign * (edge === 1 ? 1 : -1), 0, 0],
          point(z, edge, 0),
          point(f, edge, 0),
          point(f, edge, 4),
          point(z, edge, 4),
        );
      }
      strip("trench", z, f, 0, 1, 0.08);
      if (opening > 0)
        m.face("steel", down, point(z, 0, 0), point(z, 1, 0), point(f, 1, 0), point(f, 0, 0));
      for (let j = 0; j < n; j++) {
        const s = z + ((f - z) * j) / n,
          t = z + ((f - z) * (j + 1)) / n;
        const id = idx * 379 + j * 37;
        const worn = sample(seed, id) * 100 < m.params.panelDensity;
        strip(worn && j % 5 === 2 ? "faded" : "stripe", s, t, 0, 1, 4);
        strip("ash", s, t, 0, 0.014, 4.15);
        if (m.level === 2) continue;
        strip("dusk", s, t, 0.979, 1, 4.18);
        if (!worn || m.level === 1) continue;
        strip("faded", s, t, 0.41, 0.435, 4.2);
        strip(j % 3 === 1 ? "slate" : "faded", s, s + (t - s) * 0.027, 0.02, 0.975, 4.24);
        const x = 0.12 + sample(seed, id + 1) * 0.48;
        strip("faded", s + (t - s) * 0.39, s + (t - s) * 0.78, x, x + 0.23, 4.22);
        if (sample(seed, id + 2) > 0.33) {
          strip("ash", s + (t - s) * 0.4, s + (t - s) * 0.76, 0.91, 0.97, 4.21);
          strip("slate", s + (t - s) * 0.47, s + (t - s) * 0.68, 0.925, 0.95, 4.34);
        }
        if ((j + idx) % 3 === 0)
          strip("trench", s + (t - s) * 0.31, s + (t - s) * 0.61, 0.81, 0.835, 4.27);
      }
    }
    for (const z of [18, 492]) {
      m.face(
        "stripe",
        z === 18 ? aft : bow,
        point(z, 0, 0),
        point(z, 1, 0),
        point(z, 1, 4),
        point(z, 0, 4),
      );
    }
    for (const [z, f, x, u] of [
      [129, 144, 0.08, 0.31],
      [206, 214, 0.015, 0.15],
      [443, 451, 0.03, 0.28],
    ] as const) {
      strip("steel", z, f, x, u, 4.44);
      strip("ceramic", z + 0.8, f - 0.8, x + 0.014, u - 0.014, 4.58);
    }
  }
}

/** @param m - Ventral keel. The underside is reconstructed from the visible lip
 * and centre-line continuity. Datum of the recessed service port is shared with
 * the contact and attachment recipes, independently of panel resolution.
 */
export function keel(m: Skin): void {
  const rows = [
    [-337, 30, -42],
    [-274, 47, -54],
    [-161, 53, -59],
    [37, 45, -59],
    [126, 34, -50],
    [303, 18, -29],
    [442, 11, -16],
  ] as const;
  for (const [i, [z, w, y]] of rows.entries()) {
    const next = rows[i + 1];
    if (!next) break;
    const [f, v, h] = next;
    for (const sign of [-1, 1]) {
      const x = sign * w,
        r = sign * v;
      m.face("ash", [sign, -0.4, 0], [x, y, z], [r, h, f], [r * 1.27, -8, f], [x * 1.27, -8, z]);
      const floor = (p: Paint, a: number, b: number, lift: number) => {
        m.face(
          p,
          down,
          [x * a, y - lift, z],
          [x * b, y - lift, z],
          [r * b, h - lift, f],
          [r * a, h - lift, f],
        );
      };
      floor("dusk", 0, 1, 0);
      floor("stripe", 0.57, 0.75, 0.33);
      if (m.level === 2) continue;
      floor("slate", 0.83, 0.85, 0.36);
      const n = m.level === 1 ? 4 : 12;
      for (let j = 0; j < n; j++) {
        const pt = (q: number, t: number): Vec3 => [
          q * (x + (r - x) * t),
          y + (h - y) * t - 0.51,
          z + (f - z) * t,
        ];
        const a = (j + 0.09) / n,
          b = (j + 0.9) / n;
        m.face(
          j % 3 === 2 ? "ash" : "pale",
          down,
          pt(0.02, a),
          pt(0.48, a),
          pt(0.48, b),
          pt(0.02, b),
        );
        m.face("steel", down, pt(0.88, a), pt(0.97, a), pt(0.97, b), pt(0.88, b));
      }
    }
  }
  for (const [z, w, y, n] of [
    [-337, 30, -42, aft],
    [442, 11, -16, bow],
  ] as const) {
    m.face("ash", n, [-w, y, z], [w, y, z], [w * 1.27, -8, z], [-w * 1.27, -8, z]);
  }
  m.box("steel", [-23, -61, -147], [23, -54, 20]);
  m.box("trench", [-20.5, -62, -143], [20.5, -60, 16]);
  for (const sign of [-1, 1]) {
    const x = sign * 18.6;
    m.box("window", [x - 0.6, -62.6, -138], [x + 0.6, -61, 11]);
    if (m.level < 2)
      for (let j = 0; j < 13; j++) {
        const z = j * 11.1 - 136;
        m.tile(
          j % 4 === 0 ? "slate" : "steel",
          -62.26,
          sign > 0 ? 0.6 : -16,
          sign > 0 ? 16 : -0.6,
          z,
          z + 9.8,
        );
      }
  }
  m.box("ash", [-14, -64, -81], [14, -60, -49]);
  m.tile("carbon", -64.17, -12, 12, -79, -51);
  m.box("steel", [-9, -65, -75], [9, -63, -55]);
}
