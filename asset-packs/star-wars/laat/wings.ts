import type { Vec3 } from "@scenurgy/contracts";
import { count, tau } from "./round";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";

type Surface = (span: number, chord: number, lift?: number) => Vec3;
const up: Vec3 = [0, 1, 0];
const down: Vec3 = [0, -1, 0];
const fore: Vec3 = [0, 0, 1];
const aft: Vec3 = [0, 0, -1];

/** @param wingspan - Requested percent of the authored 17 m span.
 * @returns Drawing-metre centre of the outboard spherical window on the positive half.
 * Its fixed fractional span locks the window to its seat as both wing tips move.
 */
export function wingCentre(wingspan: number): Vec3 {
  return [1.05 + 0.79 * ((8.5 * wingspan) / 100 - 1.05), 2.89, -3.65];
}

/** @param span - Root-to-tip fraction. @param chord - Leading-to-trailing fraction.
 * @returns Signed-up distance from the wing datum to its upper or lower skin in drawing metres.
 * The broad bevel near the leading edge and the thin trailing lip survive the distant mesh.
 */
function thickness(span: number, chord: number): number {
  const camber = chord < 0.21 ? chord / 0.21 : (1 - chord) / 0.79;
  return (0.127 - 0.073 * span) * (0.27 + 0.73 * camber);
}

/** @param end - X station at the outer cut, in drawing metres. @param sign - Dorsal or ventral face.
 * @returns A surface sampler with a vertical relief argument, positive away from the wing.
 * Both planar skins use the same clipped tip and swept trailing edge at every level.
 */
function skinSurface(end: number, sign: number): Surface {
  return (s, v, lift = 0) => {
    const clip = Math.max(0, (s - 0.965) / 0.035);
    const leading = -1.55 - s - 0.12 * clip;
    const trailing = -7.04 + 2.74 * s + 0.15 * clip;
    return [
      1.05 + (end - 1.05) * s,
      5.68 - 3.53 * s + sign * (thickness(s, v) + lift),
      leading + (trailing - leading) * v,
    ];
  };
}

/** @param m - Assembly. @param surface - Parametric side on which to lay the strip.
 * @param n - Outward side. @param paint - Visible stock. @param s0 - Inboard edge.
 * @param s1 - Outboard edge. @param v0 - Leading limit. @param v1 - Trailing limit.
 * @param lift - Optional outward relief in drawing metres.
 */
function patch(
  m: Skin,
  surface: Surface,
  n: Vec3,
  paint: Paint,
  s0: number,
  s1: number,
  v0: number,
  v1: number,
  lift = 0,
): void {
  m.face(
    paint,
    n,
    surface(s0, v0, lift),
    surface(s1, v0, lift),
    surface(s1, v1, lift),
    surface(s0, v1, lift),
  );
}

/** Punch fastener heads along an actual sloping seam. The centres use the
 * sheet sampler and the radius is in metres, so heads do not grow with span.
 * @param m - Wing. @param p - Centre on the upper panel. @param slope - Vertical change per X metre.
 * @param radius - Fastener radius in metres.
 */
function fastener(m: Skin, p: Vec3, slope: number, radius: number): void {
  const at = (x: number, z: number, relief = 0): Vec3 => [
    p[0] + x,
    p[1] + x * slope + relief,
    p[2] + z,
  ];
  m.face("seam", up, at(-radius, 0), at(0, radius), at(radius, 0), at(0, -radius));
  m.face(
    "ash",
    up,
    at(-radius * 0.48, 0, 0.0015),
    at(0, radius * 0.5, 0.0015),
    at(radius * 0.48, 0, 0.0015),
  );
}

/** Thin skins flank a full-length pale nosing. Long chordwise panels grow shorter
 * toward the tip. Seeded variation belongs to the paint and inspections covers,
 * leaving the structural edges and the socket in the same place.
 * @param m - Positive-half assembly. @param seed - Reproducible finish variation.
 * @param top - Dorsal skin. @param bottom - Ventral skin. @param end - Tip X in metres.
 */
function sheets(m: Skin, seed: number, top: Surface, bottom: Surface, end: number): void {
  const sections =
    m.level === 2
      ? [0, 0.5, 0.965, 1]
      : m.level === 1
        ? [0, 0.235, 0.51, 0.64, 0.85, 0.965, 1]
        : [0, 0.12, 0.235, 0.38, 0.51, 0.64, 0.73, 0.85, 0.933, 0.965, 1];
  const chords =
    m.level === 2
      ? [0, 0.09, 0.21, 1]
      : m.level === 1
        ? [0, 0.055, 0.21, 0.545, 0.955, 1]
        : [0, 0.055, 0.093, 0.21, 0.545, 0.78, 0.955, 1];
  const slope = -3.53 / (end - 1.05);
  for (const [i, right] of sections.entries()) {
    const left = sections[i - 1];
    if (left === undefined) continue;
    m.face(
      left >= 0.965 ? "faded" : "pale",
      fore,
      top(left, 0),
      top(right, 0),
      bottom(right, 0),
      bottom(left, 0),
    );
    m.face(
      left >= 0.965 ? "stripe" : "seam",
      aft,
      top(left, 1),
      top(right, 1),
      bottom(right, 1),
      bottom(left, 1),
    );
    for (const [j, back] of chords.entries()) {
      const front = chords[j - 1];
      if (front === undefined) continue;
      const hash = sample(seed, i * 127 + j * 11);
      const cap = left >= 0.965;
      let paint: Paint = "shell";
      if (cap) paint = front === 0 ? "faded" : "stripe";
      else if (front === 0) paint = "pale";
      else if (back === 1 || (front === 0.055 && m.level < 2)) paint = "ash";
      else if (m.level === 0 && hash > 0.78) paint = "pale";
      patch(m, top, up, paint, left, right, front, back);
      patch(
        m,
        bottom,
        down,
        cap ? "stripe" : front === 0 ? "pale" : front < 0.21 ? "ash" : "shell",
        left,
        right,
        front,
        back,
      );

      if (left === 0 || m.level === 2 || back < 0.09) continue;
      const seam = m.level === 0 ? 0.0017 : 0.0023;
      const jog = j % 3 === 0 ? 0.011 : 0;
      // Stagger the adjoining seams across different plate courses. A jog
      // runs off the preceding seam in the chordwise strip, as on the reference.
      m.face(
        cap ? "trench" : "seam",
        up,
        top(left + jog, front, 0.005),
        top(left + jog + seam, front, 0.005),
        top(left + seam, back, 0.005),
        top(left, back, 0.005),
      );
      if (m.level !== 0 || cap || back - front < 0.13) continue;
      patch(m, top, up, "ash", left + seam * 2, right - 0.001, front, front + 0.004, 0.004);
      // Heads follow the two plate edges. Mask the central mounting ring and
      // the root cover rather than sprinkling isolated rivets over the glass.
      if (left > 0.48 && (right < 0.72 || left > 0.85)) {
        for (let k = 0; k < 4; k++) {
          const v = front + ((back - front) * (k + 0.5)) / 4;
          fastener(m, top(left + 0.006, v, 0.009), slope, 0.014);
        }
      }
      if (hash > 0.68 && left > 0.39 && left < 0.72) {
        const x = left + (right - left) * 0.34,
          v = front + (back - front) * 0.3;
        patch(m, top, up, "seam", x, x + 0.024, v, v + 0.048, 0.007);
        patch(m, top, up, "ash", x + 0.002, x + 0.022, v + 0.005, v + 0.043, 0.011);
      }
    }
  }
  // The root's last metre of chord runs past the high part of the fuselage.
  // Fold its inner edge down into the taper so an aft view sees a closed join.
  const seat = (surface: Surface, v: number): Vec3 => {
    const p = surface(0, v);
    return [0.81, p[1] - 0.1 - Math.max(0, (v - 0.545) / 0.455) * 1.08, p[2]];
  };
  for (const [j, back] of chords.entries()) {
    const front = chords[j - 1];
    if (front === undefined) continue;
    m.face("stripe", [1, 0, 0], top(1, front), top(1, back), bottom(1, back), bottom(1, front));
    m.face("shell", up, top(0, front), top(0, back), seat(top, back), seat(top, front));
    m.face("ash", down, bottom(0, front), bottom(0, back), seat(bottom, back), seat(bottom, front));
  }
  m.face("pale", fore, seat(top, 0), top(0, 0), bottom(0, 0), seat(bottom, 0));
  m.face("ash", aft, seat(top, 1), top(0, 1), bottom(0, 1), seat(bottom, 1));
  if (m.level === 2) return;
  // A continuous dark reveal under the ivory leading rail remains visible
  // across the dark outboard globe from a front three-quarter camera.
  patch(m, top, up, "seam", 0.004, 0.964, 0.052, 0.058, 0.005);
  patch(m, bottom, down, "steel", 0.006, 0.964, 0.065, 0.087, 0.005);
  for (const s of [0.587, 0.616, 0.914]) {
    m.face(
      "gold",
      up,
      top(s, 0.23, 0.009),
      top(s + 0.014, 0.23, 0.009),
      top(s + 0.032, 0.37, 0.009),
      top(s + 0.019, 0.37, 0.009),
    );
  }
}

/** Draw the raised red root fairing. Its upper cover sweeps into the ivory
 * wing and its visible forward lip encloses a long recessed black strip.
 * @param m - Positive wing. @param top - Skin that receives the fairing.
 */
function rootCover(m: Skin, top: Surface): void {
  const length = 0.555;
  const at = (s: number, w: number, height = 1): Vec3 => {
    const t = s / length;
    const front = 0.079 - 0.025 * t,
      back = 0.83 - 0.735 * t;
    const v = front + (back - front) * w;
    const ridge = w < 0.38 ? 0.85 + (0.15 * w) / 0.38 : 1 - (0.46 * (w - 0.38)) / 0.62;
    return top(s, v, (0.018 + 0.53 * (1 - t)) * ridge * height);
  };
  const divisions = m.level === 2 ? [0, length] : [0, 0.1, 0.235, 0.343, 0.433, 0.515, length];
  for (const [i, s] of divisions.entries()) {
    const u = divisions[i - 1];
    if (u === undefined) continue;
    m.face("stripe", fore, at(u, 0, 0), at(s, 0, 0), at(s, 0), at(u, 0));
    m.face("faded", aft, at(u, 1, 0), at(s, 1, 0), at(s, 1), at(u, 1));
    m.face("stripe", up, at(u, 0), at(s, 0), at(s, 0.38), at(u, 0.38));
    m.face("stripe", up, at(u, 0.38), at(s, 0.38), at(s, 1), at(u, 1));
    if (m.level === 0 && u > 0 && s < 0.51) {
      const line = (span: number, chord: number) => at(span, chord, 1.017);
      m.face(
        "faded",
        up,
        line(u, 0.07),
        line(u + 0.002, 0.07),
        line(u + 0.012, 0.37),
        line(u + 0.01, 0.37),
      );
      m.face(
        "seam",
        up,
        line(u + 0.01, 0.38),
        line(u + 0.012, 0.38),
        line(u + 0.012, 0.94),
        line(u + 0.01, 0.94),
      );
    }
  }
  for (const [s, sign] of [
    [0, -1],
    [length, 1],
  ] as const) {
    m.face("stripe", [sign, 0, 0], at(s, 0, 0), at(s, 0), at(s, 0.38), at(s, 0.38, 0));
    m.face("stripe", [sign, 0, 0], at(s, 0.38, 0), at(s, 0.38), at(s, 1), at(s, 1, 0));
  }
  // The forward wall looks almost edge-on from above, but defines the red
  // triangular silhouette head-on. Its dark slit slopes with that same wall.
  const lip = (s: number, h: number): Vec3 => {
    const p = at(s, 0, h);
    return [p[0], p[1], p[2] + 0.009];
  };
  m.face("trench", fore, lip(0.085, 0.15), lip(0.32, 0.16), lip(0.305, 0.64), lip(0.09, 0.53));
  if (m.level === 2) return;
  m.face("pale", fore, lip(0.081, 0.13), lip(0.33, 0.14), lip(0.327, 0.23), lip(0.083, 0.21));
  const stripe = (s: number, w: number) => at(s, w, 1.031);
  m.face(
    "pale",
    up,
    stripe(0.195, 0.1),
    stripe(0.211, 0.1),
    stripe(0.267, 0.35),
    stripe(0.245, 0.35),
  );
  m.face(
    "pale",
    up,
    stripe(0.245, 0.35),
    stripe(0.267, 0.35),
    stripe(0.45, 0.14),
    stripe(0.345, 0.257),
  );
}

/** Close the cantilever below the coloured root with a triangular gusset.
 * Its lower line is almost horizontal in the front silhouette, leaving clear
 * daylight under the rest of the wing.
 * @param m - Wing assembly. @param bottom - Lower side of the thin outer wing.
 */
function gusset(m: Skin, bottom: Surface): void {
  const end = 0.43;
  const at = (s: number, v: number, h: number, foreLift = 0): Vec3 => {
    const p = bottom(s, v, h * (0.046 + 1.19 * (1 - s / end)) - 0.013);
    return [p[0], p[1], p[2] + foreLift];
  };
  const a = 0.135,
    b = 0.64;
  const spans = m.level === 2 ? [0, end] : [0, 0.08, 0.205, 0.328, end];
  for (const [i, s] of spans.entries()) {
    const u = spans[i - 1];
    if (u === undefined) continue;
    m.face("stripe", fore, at(u, a, 0), at(s, a, 0), at(s, a, 0.92), at(u, a, 0.92));
    m.face("seam", fore, at(u, a, 0.92), at(s, a, 0.92), at(s, a, 1), at(u, a, 1));
    m.face("stripe", aft, at(u, b, 0), at(s, b, 0), at(s, b, 1), at(u, b, 1));
    m.face("stripe", down, at(u, a, 1), at(s, a, 1), at(s, b, 1), at(u, b, 1));
    if (m.level === 0 && u > 0) {
      m.face(
        "seam",
        fore,
        at(u, a, 0.22, 0.007),
        at(u + 0.0016, a, 0.22, 0.007),
        at(u + 0.014, a, 0.87, 0.007),
        at(u + 0.012, a, 0.87, 0.007),
      );
    }
  }
  m.face("seam", [1, 0, 0], at(end, a, 0), at(end, b, 0), at(end, b, 1), at(end, a, 1));
  m.face("stripe", [-1, 0, 0], at(0, a, 0), at(0, b, 0), at(0, b, 1), at(0, a, 1));
}

/** A socket ring follows the inclined wing through the centre of the bubble.
 * Sampling the actual wing elevation at each arc vertex gives a close joint
 * even when a short wing steepens around the same 0.81 m window.
 * @param m - Wing assembly. @param end - Outer X cut. @param top - Upper sheet.
 * @param bottom - Lower sheet.
 */
function socket(m: Skin, end: number, top: Surface, bottom: Surface): void {
  const centre = wingCentre(m.params.wingspan);
  const slope = -3.53 / (end - 1.05);
  const unitX = 1 / Math.hypot(1, slope);
  const sectors = count(m, 48, 24, 12);
  for (const sign of [-1, 1]) {
    const surface = sign > 0 ? top : bottom;
    const normal = sign > 0 ? up : down;
    const at = (angle: number, radius: number, lift: number): Vec3 => {
      const x = centre[0] + radius * unitX * Math.cos(angle);
      const z = centre[2] + radius * Math.sin(angle);
      const s = (x - 1.05) / (end - 1.05);
      const leading = surface(s, 0)[2],
        trailing = surface(s, 1)[2];
      return surface(s, (z - leading) / (trailing - leading), lift);
    };
    for (let i = 0; i < sectors; i++) {
      const a = (tau * i) / sectors,
        b = (tau * (i + 1)) / sectors;
      m.face(
        m.level === 0 ? "seam" : "ash",
        normal,
        at(a, 0.9, 0.008),
        at(b, 0.9, 0.008),
        at(b, 0.869, 0.03),
        at(a, 0.869, 0.03),
      );
      if (m.level < 2)
        m.face(
          i % 7 === 3 ? "ash" : "pale",
          normal,
          at(a, 0.869, 0.03),
          at(b, 0.869, 0.03),
          at(b, 0.796, 0.067),
          at(a, 0.796, 0.067),
        );
    }
  }
}

/** Individual scallops on the ventral equipment shoe give the lower edge its
 * distinctive five small red silhouettes in frontal views.
 * @param m - Wing assembly. @param bottom - Sloping skin that supports the shoe.
 */
function blisters(m: Skin, bottom: Surface): void {
  patch(m, bottom, down, "steel", 0.465, 0.637, 0.105, 0.43, 0.046);
  for (const [v, n] of [
    [0.105, fore],
    [0.43, aft],
  ] as const)
    m.face(
      "ash",
      n,
      bottom(0.465, v),
      bottom(0.637, v),
      bottom(0.637, v, 0.046),
      bottom(0.465, v, 0.046),
    );
  for (const [s, sign] of [
    [0.465, -1],
    [0.637, 1],
  ] as const)
    m.face(
      "steel",
      [sign, 0, 0],
      bottom(s, 0.105),
      bottom(s, 0.43),
      bottom(s, 0.43, 0.046),
      bottom(s, 0.105, 0.046),
    );
  const facets = m.level === 0 ? 12 : 8;
  // Each rounded shell has a blunt red face and a tapered end buried in the shoe.
  const rings: readonly (readonly [number, number])[] = [
    [0.16, 0.057],
    [0.2, 0.085],
    [0.36, 0.092],
    [0.43, 0.074],
    [0.49, 0.032],
  ];
  for (let k = 0; k < 5; k++) {
    const s = 0.487 + k * 0.032;
    const at = (angle: number, chord: number, r: number): Vec3 => {
      const p = bottom(s, chord, 0.078);
      return [p[0] + r * Math.cos(angle), p[1] + r * Math.sin(angle), p[2]];
    };
    for (let i = 0; i < facets; i++) {
      const a = (tau * i) / facets,
        b = (tau * (i + 1)) / facets;
      const n: Vec3 = [Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0];
      for (const [j, next] of rings.entries()) {
        const old = rings[j - 1];
        if (!old) continue;
        m.face(
          j < 3 ? "stripe" : j === 3 ? "steel" : "ash",
          n,
          at(a, ...old),
          at(b, ...old),
          at(b, ...next),
          at(a, ...next),
        );
      }
      m.face("faded", fore, at(a, 0.16, 0.057), at(b, 0.16, 0.057), at(0, 0.16, 0));
      m.face("seam", aft, at(a, 0.49, 0.032), at(b, 0.49, 0.032), at(0, 0.49, 0));
    }
  }
}

/** Emit the positive half once. The writer reflects it across the centreline
 * for the opposite side and applies the selected uniform ship length.
 * @param m - Wing owner for the current LOD. @param seed - Stable panel variation key.
 */
export function wing(m: Skin, seed: number): void {
  const end = (8.5 * m.params.wingspan) / 100;
  const top = skinSurface(end, 1),
    bottom = skinSurface(end, -1);
  sheets(m, seed, top, bottom, end);
  rootCover(m, top);
  gusset(m, bottom);
  socket(m, end, top, bottom);
  if (m.level < 2) blisters(m, bottom);
}
