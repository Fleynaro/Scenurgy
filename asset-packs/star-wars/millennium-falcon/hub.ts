import type { Vec3 } from "@scenurgy/contracts";
import { centre, hub } from "./profile";
import { course, lathe } from "./rings";
import type { Skin, Paint } from "./skin";

/** @param m - Hull owner. @param s - Reflection about the ship's waist.
 * Both crowns have a forward-offset, framed circular skylight. */
export function boss(m: Skin, s: number) {
  const n = m.level === 0 ? 48 : m.level === 1 ? 32 : 16;
  const sky = centre + 34;
  lathe(m, 0, centre, s, n, hub + 3, 65, [
    ["steel", hub + 3, 70],
    ["dusk", hub - 1, 84],
    ["ash", hub - 5, 84],
    ["shell", 0, 84],
  ]);
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n,
      b = ((i + 1) * 2 * Math.PI) / n;
    const repair = Math.cos((a + b) / 2) > 0.87;
    const patch = (color: Paint, min: number, max: number, h: number, end = b) => {
      course(m, color, a, end, min, s * h, max, s * h, s);
    };
    if (repair || i % 9 < 3) patch(repair ? "stripe" : "dusk", 31, 85, 84.3);
    if (m.level !== 2) {
      if (i % (m.level ? 4 : 6) === 0) patch("slate", 15, 86, 84.62, a + 0.021);
      patch("slate", 70, 71.5, 84.76);
    }
  }
  lathe(m, 0, sky, s, n / 2, 35, 83, [
    ["steel", 35, 86],
    ["ash", 32, 87],
    ["glass", 0, 87],
  ]);
  lathe(m, 0, sky, s, n / 2, 19, 86, [
    ["slate", 18, 88],
    ["glass", 0, 88],
  ]);
  for (let j = 0; j < 10; j++) {
    const a = (j * Math.PI) / 5;
    const point = (angle: number, r: number): Vec3 => [
      Math.sin(angle) * r,
      s * 88.3,
      sky + Math.cos(angle) * r,
    ];
    m.face("ash", [0, s, 0], point(a, 17), point(a + 0.08, 17), point(a + 0.05, 33), point(a, 33));
  }
  const block = (
    color: Paint,
    x: number,
    w: number,
    lo: number,
    hi: number,
    r: number,
    t: number,
  ) => {
    m.box(color, [x - w, Math.min(s * r, s * t), lo], [x + w, Math.max(s * r, s * t), hi]);
  };
  block("ash", 0, 19, centre - 38, centre + 4, 83, 89);
  block("steel", 0, 11, centre - 5, sky + 8, 85, 94);
  block("dusk", 0, 8, centre - 2, sky + 1, 91, 99);
  for (const t of [-1, 1]) {
    block("pale", t * 4, 1.55, centre + 12, sky + 54, 94, 97);
    block("ash", t * 4, 2.7, centre + 10, sky + 13, 93, 98);
    if (m.level < 2) {
      block("slate", t * 17, 1.5, centre - 39, centre + 5, 88, 90);
      for (let i = 0; i < 3; i++)
        block(i === 1 ? "steel" : "dusk", t * (4 + 6 * i), 1.7, centre - 56, centre - 33, 83, 88);
    }
  }
}

/** @param m - Hull. Faceted landing bays are deliberately broader at the
 * hull end. Their undersides remain planar for the recessed panel layout.
 */
export function belly(m: Skin) {
  const pad = (path: readonly [number, number][], depth: number) => {
    const n = path.length;
    for (const [i, [x, z]] of path.entries()) {
      const next = path[(i + 1) % n];
      if (!next) continue;
      const [u, v] = next;
      const root = (a: number, b: number): Vec3 => [a * 1.065, -19, centre + (b - centre) * 1.085];
      const normal: Vec3 = [v - z, 0, x - u];
      m.face(
        i % 3 ? "ash" : "dusk",
        normal,
        root(x, z),
        root(u, v),
        [u, -depth, v],
        [x, -depth, z],
      );
      if (i > 0 && i < n - 1) {
        const first = path[0];
        if (first)
          m.face("dusk", [0, -1, 0], [first[0], -depth, first[1]], [x, -depth, z], [u, -depth, v]);
      }
    }
  };
  pad(
    [
      [-202, -375],
      [-97, -429],
      [97, -429],
      [202, -375],
      [202, -225],
      [109, -199],
      [-109, -199],
      [-202, -225],
    ],
    65,
  );
  m.box("ash", [-27, -70, -389], [27, -62, -202]);
  for (const s of [-1, 1]) {
    const p: [number, number][] = [
      [89, -30],
      [202, -30],
      [202, 91],
      [135, 145],
      [89, 131],
    ];
    pad(s === 1 ? p : p.reverse().map(([x, z]) => [-x, z]), 66);
    if (m.level === 2) continue;
    const tile = (paint: Paint, y: number, x: number, w: number, z: number, h: number) => {
      m.tile(paint, -y, x * s - w, x * s + w, z, z + h);
    };
    for (const [x, z, w, h] of [
      [150, -25, 45, 111],
      [145, -366, 42, 142],
      [65, -404, 31, 119],
    ] as const) {
      const y = z === -25 ? 66 : 65;
      tile("slate", y + 0.36, x, w, z, h);
      tile("shell", y + 0.72, x, w - 2, z + 2, h - 4);
      if (m.level) continue;
      tile("ash", y + 1, x - 13, 1, z, h);
      tile("dusk", y + 1, x + 10, 11, z + 2, h - 4);
      tile("ash", y + 1.5, x, w - 2, z + 54, 2);
      tile("slate", y + 1.7, x + 9, 17, z + 9, 38);
      tile("dusk", y + 2, x + 9, 15, z + 11, 34);
      for (let j = 0; j < 7; j++) tile("steel", y + 2.2, x + 9, 12, z + 14 + j * 4, 1.6);
    }
  }
  m.tile("stripe", -67.2, 174, 199, -367, -326);
  m.tile("gold", -67.3, 98, 124, -316, -283);
  m.tile("stripe", -67.5, -61, -32, -354, -313);
}
