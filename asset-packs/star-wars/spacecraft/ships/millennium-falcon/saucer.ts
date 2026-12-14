import type { Vec3 } from "@scenurgy/contracts";
import { centre, deck, hub, polar, rim } from "./profile";
import { spine } from "./prow";
import { course, lathe } from "./rings";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";
import { belly, boss } from "./hub";

const pi = Math.PI;
const alloys: readonly Paint[] = [
  "shell",
  "pale",
  "shell",
  "dusk",
  "pale",
  "ash",
  "shell",
  "ceramic",
  "dusk",
  "shell",
];

/** @param sign - Surface orientation. @param degrees - Signed azimuth from the bow.
 * @param r - Inner radius. @param v - Independent shade sample.
 * @returns Repair markings stay at their structural locations as wear or seed changes.
 */
function paint(sign: number, degrees: number, r: number, v: number): Paint {
  if (r === 134 && ((degrees < -100 && degrees > -114) || (degrees > 63 && degrees < 79)))
    return "stripe";
  if (sign === 1) {
    if (degrees > 30 && degrees < 41 && r === 235) return "stripe";
    if (degrees < -20 && degrees > -36 && r === 186) return "faded";
    if (degrees < -27 && degrees > -39 && r === 134) return "gold";
    if (degrees > 48 && degrees < 54 && r === 235) return "faded";
    if (degrees > 90 && degrees < 115 && r === 134) return "ash";
  } else if (r === 186 && degrees > 115 && degrees < 133) return "stripe";
  return alloys[Math.floor(v * alloys.length)] ?? "shell";
}

/** @param m - Plating owner. @param seed - Addressed variations.
 * @param s - Face sign. @param i - Sector. @param n - Circumferential samples.
 * The outer courses stop short either side of the circular docking flanges.
 */
function plates(m: Skin, seed: number, s: number, i: number, n: number) {
  const step = (2 * pi) / n,
    a = i * step,
    b = a + step;
  const angle = ((i + 0.5) * 360) / n,
    deg = angle > 180 ? angle - 360 : angle,
    d = Math.abs(deg);
  const dock = Math.abs(d - 90) < 11.25;
  const end = dock ? 315 : rim;
  const radii =
    m.level === 2 ? [hub, 186, 268, end] : [hub, 134, 186, 235, 268, ...(dock ? [] : [315]), end];
  const density = m.params.panelDensity / 100;
  for (const [k, r] of radii.entries()) {
    const q = radii[k + 1];
    if (!q) break;
    const key = 42000 + 2400 * s + i * 10 + k;
    const tone = sample(seed, key);
    const well =
      r >= 186 &&
      q <= 268 &&
      ((d > 101.25 && d < 112.5) || (s === 1 && deg < -22.5 && deg > -33.75));
    const y = deck(r),
      h = deck(q);
    const patch = (
      finish: Paint,
      start: number,
      stop: number,
      low: number,
      high: number,
      rise: number,
    ) => {
      course(m, finish, start, stop, low, s * (deck(low) + rise), high, s * (deck(high) + rise), s);
    };
    if (well) {
      patch("carbon", a, b, r, q, -10);
      for (const u of [r, q]) {
        if (u !== 186 && u !== 268) continue;
        const dir = u === 186 ? 1 : -1;
        m.face(
          "steel",
          [Math.sin(a) * dir, 0, Math.cos(a) * dir],
          polar(a, u, s * deck(u)),
          polar(b, u, s * deck(u)),
          polar(b, u, s * (deck(u) - 10)),
          polar(a, u, s * (deck(u) - 10)),
        );
      }
      for (const [u, dir] of [
        [a, 1],
        [b, -1],
      ] as const) {
        if (Math.abs(u / (pi / 16) - Math.round(u / (pi / 16))) > 0.001) continue;
        const dirVec: Vec3 = [Math.cos(u) * dir, 0, -Math.sin(u) * dir];
        m.face(
          "steel",
          dirVec,
          polar(u, r, s * y),
          polar(u, q, s * h),
          polar(u, q, s * (h - 10)),
          polar(u, r, s * (y - 10)),
        );
      }
      if (m.level === 2) continue;
      for (const t of [0, 0.39, 0.73]) {
        patch(t === 0 ? "ash" : "slate", a + t * step, a + (t + 0.16) * step, r, q, -6);
      }
      if (!m.level) {
        for (let j = r + 6; j < q - 3; j += 14) patch("steel", a, b, j, j + 3, -4);
        patch("ash", a + 0.12 * step, b - 0.25 * step, r + 7, r + 16, -2);
      }
      continue;
    }
    patch(paint(s, deg, r, tone), a, b, r, q, 0);
    if (m.level === 2) continue;
    if (!m.level || q === 268 || r === 315)
      patch(r === 315 ? "steel" : "slate", a, b, q - 1.65, q, 0.29);
    if ((k + i) % 2 === 0 || r === 315) patch("slate", a, a + 0.005, r, q, 0.42);
    if (m.level || sample(seed, key + 9000) >= density) continue;
    if (tone < 0.21) {
      patch("slate", a + step * 0.25, b - 0.008, r + 5, r + 16, 0.47);
      patch(
        tone < 0.04 ? "steel" : "dusk",
        a + step * 0.25 + 0.005,
        b - 0.012,
        r + 6.5,
        r + 14.5,
        0.77,
      );
    } else if (tone > 0.75 || (r === 315 && tone > 0.36)) {
      const t = a + step * 0.23;
      patch("ash", t, t + 0.011, r + 2, q - 5, 0.45);
      patch("slate", t, t + 0.004, r + 6, q - 7, 0.82);
      if (tone > 0.9) patch("ash", b - 0.017, b - 0.007, r, q - 16, 0.53);
    }
  }
}

/** @param m - Plating owner. @param seed - Addressed variations.
 * @param i - Sector. @param n - Circumferential samples.
 * The outer lips overhang a dark annular service channel. The drive owns
 * its complete rear arc, including the transition to the illuminated ribbon.
 */
function belt(m: Skin, seed: number, i: number, n: number) {
  const a = (i * 2 * pi) / n,
    b = ((i + 1) * 2 * pi) / n,
    mid = (a + b) / 2;
  const d = (Math.abs(mid > pi ? 2 * pi - mid : mid) * 180) / pi;
  const dock = Math.abs(d - 90) < 11.25;
  const r = dock ? 315 : rim;
  const plane = (finish: Paint, low: number, high: number, dist: number, from = a, to = b) => {
    course(m, finish, from, to, dist, low, dist, high, 0);
  };
  if (d >= 135) return;
  if (dock || m.level === 2) plane("steel", -deck(r), deck(r), r);
  else {
    plane("carbon", -16, 16, r - 10);
    for (const s of [-1, 1]) {
      plane("ash", 16 * s, 20 * s, r);
      course(m, "steel", a, b, r, 16 * s, r - 10, 16 * s, -s);
      if (!m.level) plane("slate", 11 * s, 13 * s, r - 4);
    }
    plane("steel", -15, 15, r - 6, a, a + (b - a) * 0.18);
    if (!m.level) {
      const p = sample(seed, i + 70020);
      plane("trench", -10, 10, r - 8, a + (b - a) * 0.21, b - 0.005);
      plane(p > 0.68 ? "ash" : "slate", -5, 8, r - 6, a + (b - a) * 0.28, b - 0.017);
      if (p < 0.34) {
        const step = (b - a) / 10;
        for (const k of [3, 5, 7]) {
          plane("steel", -5, 8, r - 5, a + step * k, a + step * (k + 1.7));
          plane("ash", -8, 11, r - 4, a + step * k, a + step * (k + 0.55));
        }
        plane("slate", -8, -6, r - 3, a, b);
      } else if (p < 0.52) {
        plane("steel", -3, 5, r - 5, a + (b - a) * 0.31, b - 0.02);
        plane("carbon", -2, 4, r - 4, a + (b - a) * 0.37, b - 0.023);
      } else plane(p > 0.95 ? "window" : "trench", 0, 4, r - 4, a + (b - a) * 0.31, b - 0.028);
    }
  }
  if (!dock)
    for (const [u, s] of [
      [a, -1],
      [b, 1],
    ] as const) {
      if (Math.abs(Math.abs(Math.sin(u)) - Math.sin((7 * pi) / 16)) > 0.0001) continue;
      m.face(
        "slate",
        [s * Math.cos(u), 0, -s * Math.sin(u)],
        polar(u, r, 20),
        polar(u, 315, deck(315)),
        polar(u, 315, -deck(315)),
        polar(u, r, -20),
      );
    }
}

/** @param m - Primary hull. @param seed - Prepared variation key for secondary plate detail. */
export function hull(m: Skin, seed: number) {
  const n = m.level === 0 ? 96 : m.level === 1 ? 64 : 32;
  for (let i = 0; i < n; i++) {
    for (const s of [-1, 1]) plates(m, seed, s, i, n);
    belt(m, seed, i, n);
  }
  for (const s of [-1, 1]) {
    boss(m, s);
    for (const x of [-116, 116]) {
      m.box(
        "slate",
        [x - 10, Math.min(17 * s, 31 * s), 199],
        [x + 10, Math.max(17 * s, 31 * s), 258],
      );
      m.box("pale", [x - 8, Math.min(27 * s, 34 * s), 202], [x + 8, Math.max(27 * s, 34 * s), 255]);
      if (m.level < 2)
        for (const z of [216, 239]) m.tile("steel", 34.4 * s, x - 8, x + 8, z, z + 2);
    }
  }
  if (!m.level) {
    for (const [x, z] of [
      [279, 26],
      [270, 40],
      [281, 56],
      [286, 73],
    ] as const) {
      const y = deck(Math.hypot(x, z - centre));
      lathe(m, x, z, 1, 9, 8, y - 3, [
        ["slate", 5, y + 1.7],
        ["steel", 4, y + 2],
        ["carbon", 0, y + 1.1],
      ]);
    }
  }
  if (!m.level) conduits(m);
  belly(m);
  spine(m);
}

/** @param m - Plating owner. Twin lines jog out from the edge of the centre
 * spine, over the conical plates and around the forward maintenance bay. */
function conduits(m: Skin) {
  for (const s of [-1, 1]) {
    const path: readonly [number, number][] = [
      [49, 119],
      [81, 119],
      [99, 129],
      [132, 121],
      [154, 113],
      [181, 106],
      [214, 105],
      [248, 101],
      [279, 95],
    ];
    for (let i = 1; i < path.length; i++) {
      const start = path[i - 1],
        end = path[i];
      if (!start || !end) continue;
      const [x, z] = start,
        [u, v] = end;
      const point = (l: number, d: number, h: number): Vec3 => [
        s * l,
        deck(Math.hypot(l, d - centre)) + h,
        d,
      ];
      for (const [offset, w, shift, paint] of [
        [0, 5, 1.1, "steel"],
        [-2, 1.4, 2, "dusk"],
        [2, 1.35, 2, "ash"],
      ] as const) {
        m.face(
          paint,
          [0, 1, 0],
          point(x, z + offset - w, shift),
          point(x, z + offset + w, shift),
          point(u, v + offset + w, shift),
          point(u, v + offset - w, shift),
        );
      }
      const top = deck(Math.hypot(u, v - centre));
      m.box(i % 2 ? "slate" : "ash", [s * u - 2, top - 2, v - 6], [s * u + 2, top + 3.4, v + 6]);
    }
  }
}
