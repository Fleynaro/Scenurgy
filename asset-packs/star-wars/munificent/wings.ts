import type { Vec3 } from "@scenurgy/contracts";
import { up, down } from "../cruiser/mesh";
import type { AddPart } from "./features";
import type { MunificentParameters } from "./parameters";
import { sample } from "./skin";
import type { Skin, Paint } from "./skin";

// The near overhead reference puts the full span at about twice the beam of
// the shoulders. The wing disappears into the 43-unit waist by one unit at
// each root. Changing wing reach must never scale that overlap or the waist.
const root = 42,
  tip = 380;

/** @param p - Resolved drawing. @returns Half-span in unscaled drawing units. */
export function reach(p: MunificentParameters): number {
  return (tip * p.wingSpan) / 100;
}

/**
 * @param p - Wing extension in percent of the full design span.
 * @param x - Positive, nominal transverse station.
 * @returns Positive half-span coordinate with the inboard socket held fixed.
 * The interpolation weight is zero at 42 and one at 380. Apply the sign
 * separately so extending either spar cannot shift the central fuselage.
 */
function project(p: MunificentParameters, x: number): number {
  return root + ((x - root) * (reach(p) - root)) / (tip - root);
}

/** @param side - Signed half of the current section. @returns Stable part prefix. */
const name = (side: number) => (side < 0 ? "wings.port" : "wings.starboard");

/**
 * @param add - Insert a feature below the common spar assembly.
 * @param p - Resolved wing reach. The tip antenna follows the moving fairing.
 */
export function wingParts(add: AddPart, p: MunificentParameters): void {
  for (const s of [-1, 1]) {
    const id = name(s);
    const x = (n: number) => s * project(p, n);
    add(
      id,
      "FrigateWing",
      [x(192), 27, -91],
      ["shell", "pale", "dusk", "ash", "steel", "trench", "gold", "slate", "ceramic", "window"],
    );
    add(id + ".tip", "WingTip", [x(370), 27, -86], ["steel", "ash", "pale", "slate", "trench"]);
    add(id + ".tip.beacon", "NavigationLight", [x(372), 44, -86], ["steel", "window", "signal"]);
    for (const [i, n] of joints.entries())
      add(
        id + ".joint" + String(i),
        "SparJoint",
        [x(n), 27, leading(n)],
        ["steel", "ash", "slate", "window", "gold"],
        1,
      );
  }
}

// The chord narrows from 110 to 40 drawing units. The forward edge has a
// shallow sweep. Most of the taper is on the opposite, unlit trailing edge.
// These are fitted to the silhouette and do not imply aerodynamic behaviour.
const leading = (x: number) => -36 - (28 * (x - root)) / (tip - root);
const trailing = (x: number) => -146 + (42 * (x - root)) / (tip - root);
// Raised breaks in the bright rim. The close pair is visible near the tip.
const joints = [72, 214, 255, 333];

/**
 * @param m - Shared assembly writer.
 * @param side - Mirror sign.
 * @param seed - Stable panel pattern on this particular wing.
 */
function spar(m: Skin, side: number, seed: number): void {
  const id = name(side);
  m.pick(id);
  const x = (n: number) => side * project(m.params, n);
  // Normalized chord makes the stripe meet the end cap cleanly for any span.
  const point = (n: number, t: number, y: number): Vec3 => [
    x(n),
    y,
    trailing(n) * (1 - t) + leading(n) * t,
  ];
  // The bright surface has a shallow ridge. Its thin black edge stays readable
  // when viewed directly from ahead. Heights span 18..37 to fit the waist.
  const chord: readonly (readonly [number, number, Paint])[] = [
    [0, 24, "ash"],
    [0.06, 33, "shell"],
    [0.16, 36, "pale"],
    [0.69, 36, "ceramic"],
    [0.75, 35, "gold"],
    [0.84, 34, "pale"],
    [0.93, 32, "ash"],
    [1, 30, "trench"],
    [1, 23, "ash"],
    [0.93, 20, "slate"],
    [0.62, 18, "steel"],
    [0.11, 20, "ash"],
  ];
  // A wing has less curvature than a shell. Flat runs can be very long at
  // distance, provided all pigment changes survive across the chord.
  const bays = m.level === 0 ? 22 : m.level === 1 ? 6 : 2;
  for (let i = 0; i < bays; i++) {
    const a = root + (i * (368 - root)) / bays,
      b = root + ((i + 1) * (368 - root)) / bays;
    for (const [j, [u, y, coat]] of chord.entries()) {
      const next = chord[(j + 1) % chord.length];
      if (!next) throw new RangeError("Unclosed wing section");
      const [v, h] = next;
      // Rotating the edge tangent (dt,dy) through a right angle gives the
      // outward direction (dt,-dy) in YZ. The sign is independent of side.
      const normal: Vec3 = [0, v - u, y - h];
      const tone = coat === "pale" && sample(seed, i * 20 + j) < 0.27 ? "shell" : coat;
      m.face(tone, normal, point(a, u, y), point(b, u, y), point(b, v, h), point(a, v, h));
    }
    if (m.level === 2) continue;
    // Slit windows are a single quad each. The .006 chord offset keeps them
    // above the dark rim through the entire allowed range of camera depths.
    for (let j = 0; j < 3; j++) {
      const n = a + ((j + 0.2) * (b - a)) / 3,
        e = n + (b - a) * 0.19;
      m.face(
        "window",
        [0, 0, 1],
        point(n, 1.006, 25),
        point(e, 1.006, 25),
        point(e, 1.006, 27),
        point(n, 1.006, 27),
      );
    }
    if (m.level !== 0) continue;
    // Each raised sheet follows the shrinking chord. The fine aft rail and
    // bottom strips stay on their own surfaces, even on the shortest preset.
    const panel = (paint: Paint, l: number, r: number, u: number, v: number, y: number) => {
      m.face(
        paint,
        y > 27 ? up : down,
        point(l, u, y),
        point(r, u, y),
        point(r, v, y),
        point(l, v, y),
      );
    };
    panel("ash", a, a + 0.62, 0.16, 0.69, 36.22);
    panel("slate", a + 0.47, b - 0.45, 0.22, 0.239, 36.25);
    panel("ash", a + 0.47, b - 0.45, 0.602, 0.619, 36.25);
    // The lower panel lies on the slope from (0.11,20) to (0.62,18).
    // Subtract a tenth of a unit along Y for the underside paint layer.
    const under = (t: number) => 19.9 - (2 * (t - 0.11)) / 0.51;
    m.face(
      "dusk",
      down,
      point(a + 0.55, 0.25, under(0.25)),
      point(b - 0.75, 0.25, under(0.25)),
      point(b - 0.75, 0.59, under(0.59)),
      point(a + 0.55, 0.59, under(0.59)),
    );
    // A raised fence occupies only the distal third of each trailing edge.
    // Alternate short straps span its ends, as in the overhead reference.
    if (i >= 14) {
      const z = trailing(a),
        f = trailing(b);
      m.face(
        "pale",
        [0, 1, -1],
        [x(a), 30, z + 1],
        [x(a), 38, z + 2],
        [x(b), 38, f + 2],
        [x(b), 30, f + 1],
      );
      m.face(
        "slate",
        [0, 1, 1],
        [x(a), 33, z + 5],
        [x(a), 38, z + 2],
        [x(b), 38, f + 2],
        [x(b), 33, f + 5],
      );
    }
    if (100 * sample(seed, 800 + i) >= m.params.panelDensity) continue;
    panel(i % 3 ? "pale" : "shell", a + 1.3, b - 1.3, 0.27, 0.45, 36.35);
    panel("ash", a + 2, b - 2, 0.47, 0.5, 36.33);
    for (let j = 0; j < 4; j++) {
      const n = a + 1.8 + j * 2.8;
      panel("steel", n, n + 0.87, 0.51, 0.58, 36.5);
    }
  }
  // Use the same endpoint transform for all fittings, including the beacon.
  // Sorting the corners also reverses the interval on the port side correctly.
  const block = (tone: Paint, a: number, b: number, y: number, h: number, z: number, f: number) => {
    m.box(tone, [Math.min(x(a), x(b)), y, z], [Math.max(x(a), x(b)), h, f]);
  };
  if (m.level < 2) {
    for (const [i, n] of joints.entries()) {
      m.pick(id + ".joint" + String(i));
      const z = leading(n);
      block("steel", n - 6, n + 6, 19, 34, z - 7, z + 3);
      block("ash", n - 4.2, n + 4.2, 23, 35, z - 8, z + 4);
      block("window", n - 2.9, n + 2.9, 25, 28, z + 3.8, z + 4.4);
      if (!m.level) {
        block("slate", n - 3, n + 3, 34, 37, z - 7, z + 2);
        block("gold", n - 2, n + 2, 36.8, 37.4, z - 6, z);
      }
    }
  }
  // The raised end fence closes the hollow spar. The mast never projects
  // past its outer wall, making x(380) the exact span at all three levels.
  m.pick(id + ".tip");
  block("steel", 366, 378, 16, 37, -107, -60);
  block("ash", 369, 380, 22, 33, -101, -66);
  if (m.level < 2) {
    block("pale", 365, 375, 32, 39, -99, -69);
    for (let i = 0; i < 5; i++) {
      const z = -102 + 9 * i;
      block("slate", 367, 379, 18, 36, z, z + 2.4);
      if (!m.level) block("trench", 378, 379.6, 24, 31, z, z + 1.3);
    }
  }
  // Two small upright vanes frame the end lamp. Each is anchored in the
  // dark fence. Their stepped bases interrupt the straight run of bright metal.
  if (m.level < 2) {
    for (const z of [-103, -68]) {
      block("slate", 367, 376, 34, 42, z, z + 6);
      block("ash", 370, 373, 41, 50, z + 1, z + 4.5);
      block("steel", 368, 375, 48, 51, z, z + 5);
    }
  }
  m.pick(id + ".tip.beacon");
  block("steel", 370, 374, 36, 46, -89, -83);
  block(side < 0 ? "signal" : "window", 369.5, 374.5, 45, 48, -89.5, -82.5);
}

/**
 * @param m - Full-width writer.
 * @param seed - Surface pattern key. Opposite sides use decorrelated paint.
 */
export function wings(m: Skin, seed: number): void {
  spar(m, -1, seed);
  spar(m, 1, seed ^ 0x225e);
}
