import type { Vec3 } from "@scenurgy/contracts";
import { centre, deck, polar, rim } from "./profile";
import { course, lathe } from "./rings";
import type { Skin, Paint } from "./skin";

const pi = Math.PI;
/** @param m - Drive bank. Lay out the grille on a concentric arc so every light
 * sits behind the retaining bars, even at the outermost ends of the ribbon.
 */
function ribbon(m: Skin) {
  const n = m.level === 0 ? 84 : m.level === 1 ? 40 : 16;
  const angle = (i: number) => pi * (0.75 + (0.5 * i) / n);
  for (let i = 0; i < n; i++) {
    const a = angle(i),
      b = angle(i + 1);
    course(m, "core", a, b, 378, -12, 378, 12, 0);
    if (m.level !== 2) {
      course(m, "steel", a, angle(i + 0.28), 379, -13, 379, 13, 0);
      course(m, "ion", a, b, 378.7, 4, 378.7, 12, 0);
      course(m, "steel", a, b, 380, 2, 380, 4, 0);
    }
    for (const s of [-1, 1]) {
      const plate: Paint =
        (i / n > 0.13 && i / n < 0.18) ||
        (i / n > 0.8 && i / n < 0.86) ||
        Math.abs(i / n - 0.5) < 0.031
          ? "stripe"
          : i % 5 === 0
            ? "ash"
            : "dusk";
      course(m, plate, a, b, rim, 20 * s, 386, 17 * s, s);
      course(m, "ash", a, b, 386, 17 * s, 386, 12 * s, 0);
      course(m, "steel", a, b, 386, 12 * s, 378, 12 * s, -s);
      if (!m.level) {
        course(m, "slate", a, angle(i + 0.08), rim, 20.3 * s, 386, 17.3 * s, s);
        course(m, "steel", a, b, 382, 12 * s, 382, 10 * s, 0);
      }
    }
  }
  for (const s of [-1, 1]) {
    const a = angle(s < 0 ? 0 : n),
      dir: Vec3 = [-s, 0, 1];
    for (const t of [-1, 1])
      m.face(
        "ash",
        dir,
        polar(a, 358, 20 * t),
        polar(a, 386, 17 * t),
        polar(a, 386, 12 * t),
        polar(a, 358, 12 * t),
      );
    m.face(
      "trench",
      dir,
      polar(a, 358, 12),
      polar(a, 378, 12),
      polar(a, 378, -12),
      polar(a, 358, -12),
    );
  }
}

/** @param m - Drive assembly. The four projecting pairs are silhouette features. */
function vanes(m: Skin) {
  for (const offset of [-0.188, -0.064, 0.064, 0.188]) {
    const a = pi * (1 + offset);
    for (const s of [-1, 1]) {
      const corner = (t: number, r: number, y: number) => polar(a + t * 0.011, r, y * s);
      for (const t of [-1, 1]) {
        const side: Vec3 = [Math.cos(a) * t, 0, -Math.sin(a) * t];
        m.face(
          "ash",
          side,
          corner(t, 326, 26),
          corner(t, 367, 18),
          corner(t, 360, 47),
          corner(t, 348, 46),
        );
        if (!m.level)
          m.face(
            "steel",
            side,
            corner(t * 1.04, 336, 27),
            corner(t * 1.04, 353, 23),
            corner(t * 1.04, 354, 43),
            corner(t * 1.04, 350, 43),
          );
      }
      m.face(
        "pale",
        [0, s, 0],
        corner(-1, 348, 46),
        corner(1, 348, 46),
        corner(1, 360, 47),
        corner(-1, 360, 47),
      );
      for (const t of [-1, 1]) {
        const r = t === 1 ? 367 : 326,
          q = t === 1 ? 360 : 348;
        m.face(
          "dusk",
          [Math.sin(a) * t, 0, Math.cos(a) * t],
          corner(-1, r, t === 1 ? 18 : 26),
          corner(1, r, t === 1 ? 18 : 26),
          corner(1, q, 46),
          corner(-1, q, 46),
        );
      }
    }
  }
}

const slope = 0.17,
  top = (z: number) => 87.5 + (z - centre) * slope;
/** @param m - Drive assembly. @param x - Lateral offset. @param z - Centre station.
 * All six louvres follow the same slope as their support, including the annular recess.
 */
function vent(m: Skin, x: number, z: number) {
  const h = top(z);
  const n = m.level === 0 ? 28 : m.level === 1 ? 16 : 10;
  if (m.level === 2) {
    lathe(
      m,
      x,
      z,
      1,
      n,
      32,
      h - 1,
      [
        ["slate", 31, h + 7],
        ["ash", 26, h + 7],
        ["carbon", 26, h + 1],
        ["carbon", 0, h + 1],
      ],
      slope,
    );
    return;
  }
  // Keep the floor above the adjoining deck tracks, which rise by up to 1.8.
  const floor = h + 2.35;
  lathe(
    m,
    x,
    z,
    1,
    n,
    34,
    h - 2,
    [
      ["slate", 31, h + 3],
      ["steel", 31, h + 10],
      ["ash", 27, h + 10],
      ["trench", 27, floor],
      ["carbon", 0, floor],
    ],
    slope,
  );
  if (m.level) return;
  // Flange shadows and trailing stains follow the actual plane of this
  // vent. Avoid a second plane over the intake itself.
  lathe(
    m,
    x,
    z,
    1,
    n,
    39,
    h + 0.33,
    [
      ["ash", 36, h + 0.62],
      ["slate", 31, h + 0.82],
    ],
    slope,
  );
  const point = (dx: number, dz: number, rise: number): Vec3 => [
    x + dx,
    h + slope * dz + rise,
    z + dz,
  ];
  for (let i = -4; i <= 4; i++) {
    const u = i * 5,
      v = Math.sqrt(950 - u * u);
    const dist = (z < -300 ? 38 : 19) * (1 - 0.28 * Math.abs(Math.sin(i * 3.6 + x)));
    const drift = x / 150;
    m.face(
      Math.abs(i) === 4 ? "ash" : i % 2 === 0 ? "slate" : "steel",
      [0, 1, 0],
      point(u - 2.6, -v, 1.08),
      point(u + 2.6, -v, 1.08),
      point(u + 0.68 + dist * drift, -v - dist, 1.24),
      point(u - 0.88 + dist * drift, -v - dist, 1.24),
    );
  }
  for (let i = -5; i <= 5; i++) {
    const u = i * 4.3,
      v = Math.sqrt(692 - (Math.abs(u) + 1) ** 2);
    m.face(
      "trench",
      [0, 1, 0],
      point(u - 1, -v, 3),
      point(u + 1, -v, 4),
      point(u + 1, v, 4),
      point(u - 1, v, 3),
    );
  }
  for (const dz of [-12, 0, 12]) {
    const w = dz ? 23 : 26;
    m.face(
      "steel",
      [0, 1, 0],
      point(-w, dz - 1, 4.6),
      point(w, dz - 1, 4.6),
      point(w, dz + 1, 5.5),
      point(-w, dz + 1, 5.5),
    );
  }
  lathe(
    m,
    x,
    z,
    1,
    10,
    6,
    h + 3,
    [
      ["steel", 5, h + 6],
      ["trench", 0, h + 6],
    ],
    slope,
  );
}

/** @param m - Drive assembly. The raised, fan-shaped deck has its own fall
 * toward the stern. Narrow relief strips carry the service runs between wells.
 */
function cowl(m: Skin) {
  const n = m.level === 2 ? 8 : 24;
  const edge = pi * 0.202;
  const point = (a: number, r: number, lift: number): Vec3 => {
    const [x, , z] = polar(a, r, 0);
    return [x, top(z) + lift, z];
  };
  for (let i = 0; i < n; i++) {
    const a = pi - edge + (2 * edge * i) / n,
      b = a + (2 * edge) / n;
    const panel = (paint: Paint, lo: number, hi: number, r: number, q: number, d: number) => {
      m.face(paint, [0, 1, 0], point(lo, r, d), point(hi, r, d), point(hi, q, d), point(lo, q, d));
    };
    const r = 96,
      q = 316;
    panel(i % 4 === 1 ? "ash" : i % 4 === 2 ? "dusk" : "shell", a, b, r, q, 0);
    for (const u of [r, q]) {
      const sign = u === q ? 1 : -1;
      m.face(
        u === q ? "ash" : "steel",
        [0, 0, -sign],
        polar(a, u, deck(u) - 1),
        polar(b, u, deck(u) - 1),
        point(b, u, 0),
        point(a, u, 0),
      );
    }
    if (m.level === 2) continue;
    panel("slate", a, a + 0.006, r, q, 0.35);
    panel("steel", a, b, 284, 286, 0.5);
    if (i === 0 || i === n - 1) panel("stripe", a, b, 149, 175, 0.66);
    if (m.level) continue;
    panel("slate", a + 0.007, b - 0.008, 288, 308, 0.48);
    panel("dusk", a + 0.011, b - 0.011, 291, 306, 0.79);
    // Group the service tracks in pairs, leaving the middle of the fan free.
    if (i < 4 || i >= n - 4 || i % 6 === 0) {
      panel("steel", a + 0.007, b - 0.008, 122, 274, 1.31);
      panel("ash", a + 0.014, b - 0.012, 123, 273, 1.58);
      for (const u of [125, 178, 197, 267]) panel("slate", a, b, u, u + 4, 1.8);
    }
    if (i % 6 < 2)
      for (let j = 0; j < 3; j++)
        panel("slate", a + 0.01 + 0.012 * j, a + 0.016 + 0.012 * j, 263, 308, 1.08);
  }
  for (const s of [-1, 1]) {
    const a = pi + s * edge;
    m.face(
      "steel",
      [-s, 0, 0],
      polar(a, 96, deck(96) - 1),
      polar(a, 316, deck(316) - 1),
      point(a, 316, 0),
      point(a, 96, 0),
    );
  }
  if (!m.level) {
    for (const sign of [-1, 1]) {
      // Brackets either side of the sloping bank, joined to the deck below.
      const a = pi + sign * edge;
      for (let u = 114; u < 307; u += 16) {
        const v = u + 12;
        const b = a + sign * 0.017;
        m.face(
          "ash",
          [0, 1, 0],
          point(a, u, 0.5),
          point(a, v, 0.5),
          point(b, v, 0.5),
          point(b, u, 0.5),
        );
        m.face(
          u % 3 ? "slate" : "steel",
          [-sign, 0, 0],
          point(b, u, 0.5),
          point(b, v, 0.5),
          polar(b, v, deck(v)),
          polar(b, u, deck(u)),
        );
      }
    }
  }
  if (!m.level) {
    for (const x of [-138, -123, -47, -39, -8, 0, 8, 39, 47, 123, 138]) {
      const start = -403 + Math.abs(x) * 0.28,
        end = Math.abs(x) > 100 ? -318 : -370;
      for (const [d, w, color] of [
        [0.5, 4, "steel"],
        [1, 2.15, "ash"],
      ] as const)
        m.face(
          color,
          [0, 1, 0],
          [x - w, top(start) + d, start],
          [x + w, top(start) + d, start],
          [x + w, top(end) + d, end],
          [x - w, top(end) + d, end],
        );
    }
  }
  for (const s of [-1, 1]) {
    vent(m, 62 * s, -254);
    vent(m, 92 * s, -332);
  }
  vent(m, 0, -268);
  vent(m, 0, -347);
}

/** @param m - Outer drive, vanes and dorsal cooling bank. */
export function engines(m: Skin) {
  ribbon(m);
  vanes(m);
  cowl(m);
}
