import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { count, mix, part, row, tau, type Chart } from "./geometry";
import { ease, sides, side, type Side } from "./rig";

/** Chin, jaw, cheek, temples and crown. Each artist station describes
 * elevation, half breadth, depth centre and front radius in millimetres.
 * The posterior skull is covered by the crown, never a flat cap. */
const skull = [
  [1464, 0, 66, 0],
  [1469, 23, 56, 35],
  [1481, 42, 37, 59],
  [1496, 56, 22, 73],
  [1515, 66, 13, 82],
  [1539, 73, 6, 88],
  [1562, 77, 2, 92],
  [1586, 77, 0, 94],
  [1612, 76, -2, 96],
  [1643, 72, -5, 96],
  [1672, 58, -6, 80],
  [1696, 31, -6, 52],
  [1705, 0, -6, 0],
] as const;

/** @param y - Elevation. @returns Smooth half axes and sagittal origin.
 * Nonuniform cubic interpolation keeps arbitrary overlay points and face
 * vertices on a single analytic surface, including the sides of the nose. */
function profile(y: number) {
  const i = skull.findIndex((p) => p[0] >= y);
  const b = row(skull, i - 1),
    c = row(skull, i),
    a = row(skull, i - 2),
    d = row(skull, i + 1);
  if (i <= 0) return i === 0 ? skull[0] : row(skull, skull.length - 1);
  const h = c[0] - b[0],
    t = (y - b[0]) / h;
  const component = (k: 1 | 2 | 3) =>
    mix(b[k], c[k], t * t * (3 - 2 * t)) +
    t *
      (1 - t) *
      h *
      (((1 - t) * (c[k] - a[k])) / (c[0] - a[0]) - (t * (d[k] - b[k])) / (d[0] - b[0]));
  return [y, component(1), component(2), component(3)] as const;
}

/** @param x - Lateral position. @param y - Height. @param cos - Frontness.
 * @returns Sagittal displacement. Local smooth fields sculpt the bony
 * brow, orbit, nose bridge, alae, cheeks, muzzle and chin without seams. */
function relief(x: number, y: number, cos: number) {
  const u = Math.abs(x);
  const bell = (a: number, b: number, w: number, h: number) =>
    Math.exp(-(((u - a) / w) ** 2 + ((y - b) / h) ** 2));
  return (
    ease(0.08, 0.58, cos) *
    (5 * bell(35, 1600, 25, 11) -
      8 * bell(34, 1582, 22, 12) +
      5 * bell(42, 1557, 22, 16) +
      9 * bell(0, 1565, 10, 32) +
      13 * bell(0, 1541, 11, 10) +
      8 * bell(12, 1539, 6.6, 7) -
      2 * bell(0, 1524, 3, 7) +
      4 * bell(0, 1512, 26, 13) +
      3 * bell(0, 1482, 18, 8))
  );
}

/** @param x - Signed horizontal location. @param y - Face height.
 * @returns Surface depth under lids, lips and the pale natal markings. */
function front(x: number, y: number) {
  const [, w, z, d] = profile(y),
    cos = Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
  return z + cos * d + relief(x, y, cos);
}

/** @param c - Prepared figure. @param s - Anatomical side.
 * Fitted almond openings have slanted corners, one raised cornea and
 * narrow curved lash margins. Iris pigment uses a separate analytic map. */
function eye(c: Chart, s: Side) {
  const name = side(s) + ".eye",
    at: V = [s * 34, 1580, 85];
  c.d.group(name, "eye", "head", at);
  /** @param u - Inner to outer canthus. @param v - Lower to upper margin.
   * @param pad - Extra millimetres of dark liner around the aperture. */
  function lens(u: number, v: number, pad: number): V {
    const w = Math.sin(u * Math.PI),
      a = 2 * u - 1;
    const x = s * (34 + a * (17.4 + pad)),
      y = 1580 + 1.55 * a + mix(-4.4 - 0.58 * pad, 7.2 + pad, v) * Math.pow(Math.max(0, w), 0.81);
    const z = front(x, y) + (pad ? 1.65 : 2.75) + 4.8 * w * (1 - 0.62 * (v * 2 - 1) ** 2);
    return [x, y, z];
  }
  for (const [suffix, paint, pad] of [
    ["rim", "lash", 2.35],
    ["cornea", "eye", 0],
  ] as const)
    part(c, name + "." + suffix, suffix === "rim" ? "eyelashes" : "iris", name, at, paint, (m) => {
      m.grid(
        count(c, 24, 10),
        count(c, 10, 4),
        (u, v) => m.weld(lens(u, v, pad), "head"),
        false,
        s < 0,
      );
    });
  // Taper both lash ends to the same corner. Fold the upper edge into the
  // brow rather than letting an entire eyeball protrude in profile.
  part(
    c,
    name + ".lid",
    "eyelid",
    name,
    at,
    "skin",
    (m) => {
      m.grid(
        count(c, 22, 10),
        4,
        (u, v) => {
          const [x, y] = lens(u, 1, 2.25),
            w = Math.sin(Math.PI * u),
            h = y + 6 * v * w;
          return m.vertex(
            [x, h, front(x, h) + mix(1.8 + 1.9 * w, 0.32, v) + 1.4 * Math.sin(v * Math.PI)],
            "head",
            {},
            [0.76, 0.59, 0.63],
          );
        },
        false,
        s < 0,
      );
    },
    1,
  );
}

/** Each row of a mark connects two endpoints in the facial tangent chart.
 * @param c - Figure. @param s - Reflection. @param id - Stable occurrence.
 * @param bands - Sequence of connected cross sections, bottom to top. */
function mark(
  c: Chart,
  s: Side,
  id: string,
  bands: readonly (readonly [number, number, number, number])[],
) {
  const [x, y] = row(bands, 0);
  part(c, side(s) + ".mark." + id, "marking", "head", [s * x, y, front(x, y)], "chalk", (m) => {
    const steps = c.level === 0 ? 3 : 1;
    m.grid(
      count(c, 7, 3),
      steps * (bands.length - 1),
      (u, v) => {
        const r = v * (bands.length - 1),
          j = Math.floor(r),
          f = r - j;
        const a = row(bands, j),
          b = row(bands, j + 1);
        const px = s * mix(mix(a[0], b[0], f), mix(a[2], b[2], f), u);
        const py = mix(mix(a[1], b[1], f), mix(a[3], b[3], f), u);
        // Submillimetre relief at portrait quality. Coarser chords need a
        // slightly larger separation where curvature is highest.
        return m.weld([px, py, front(px, py) + ([1.45, 2.1, 3.4] as const)[c.level]], "head");
      },
      false,
      s < 0,
    );
  });
}

/** @param c - Character. The paired forks, diamonds and brow stripes are
 * individually pickable geometry. Their placement follows the skull. */
export function portrait(c: Chart) {
  c.d.group("head", "head", "body", [0, 1560, 0]);
  part(c, "face", "head", "head", [0, 1580, 88], "skin", (m) => {
    // Concentrate azimuth samples in the visible anterior half for nostrils
    // and sockets. A positive derivative preserves winding all the way round.
    const n = count(c, 96, 36),
      h = count(c, 66, 22);
    m.grid(
      n,
      h,
      (u, v) => {
        const a = tau * u - 0.57 * Math.sin(tau * u),
          y = mix(1464, 1705, v);
        const [, w, z, d] = profile(y),
          x = w * Math.sin(a),
          cos = Math.cos(a);
        const tint =
          1 -
          0.38 *
            Math.exp(-(((Math.abs(x) - 34) / 23) ** 2 + ((y - 1583) / 12) ** 2)) *
            Math.max(0, cos);
        return m.weld([x, y, z + d * cos + relief(x, y, cos)], "head", {}, [
          tint,
          tint * tint,
          tint * tint,
        ]);
      },
      true,
    );
  });
  for (const s of sides) {
    eye(c, s);
    const x = s * 8.9,
      y = 1534;
    part(
      c,
      side(s) + ".nostril",
      "nostril",
      "head",
      [x, y, front(x, y)],
      "recess",
      (m) => {
        m.ellipsoid([x, y, front(x, y)], [3.2, 1.35, 1.65], 8, 5);
      },
      1,
    );
    mark(c, s, "cheek", [
      [45, 1503, 54, 1507],
      [47, 1522, 58, 1514],
      [42, 1534, 59, 1532],
      [41, 1537, 51, 1535],
      [48, 1539, 61, 1539],
      [55, 1548, 62, 1547],
      [62, 1560, 63, 1556],
    ]);
    mark(c, s, "brow", [
      [5, 1590, 6, 1590],
      [5, 1597, 10, 1594],
      [12, 1602, 18, 1597],
      [27, 1608, 28, 1600],
      [36, 1610, 36, 1601],
      [46, 1608, 44, 1600],
      [56, 1604, 52, 1597],
      [62, 1596, 59, 1592],
      [63, 1585, 62, 1580],
    ]);
    mark(c, s, "fork", [
      [7, 1595, 12, 1597],
      [8, 1603, 12, 1604],
      [11, 1611, 16, 1614],
      [2, 1619, 5, 1621],
      [4, 1647, 8, 1648],
    ]);
    mark(c, s, "diamond", [
      [22, 1619, 23, 1619],
      [14, 1625, 32, 1625],
      [23, 1634, 24, 1634],
    ]);
  }
  // Upper and lower vermilion share a pinched dark line and a small bow.
  for (const s of sides)
    part(c, s > 0 ? "lip.upper" : "lip.lower", "lip", "head", [0, 1510, 98], "lip", (m) => {
      m.grid(
        count(c, 30, 12),
        count(c, 8, 4),
        (u, v) => {
          const t = 2 * u - 1,
            x = t * 23,
            b = 1 - t * t;
          const h = s > 0 ? 8 + 3 * Math.exp(-(((Math.abs(t) - 0.44) / 0.28) ** 2)) : 10;
          const y = 1510 + 1.5 * t * t + s * b * (0.6 + v * h),
            z = front(x, y) + 1 + b * (2.5 + 2.7 * Math.sin(v * Math.PI) - 2.2 * v);
          return m.weld([x, y, z], "head", {}, s > 0 ? [0.8, 0.74, 0.77] : [1, 1, 1]);
        },
        false,
        s < 0,
      );
    });
  part(c, "mouth.line", "mouth", "head", [0, 1510, 100], "recess", (m) => {
    m.grid(count(c, 25, 12), 2, (u, v) => {
      const t = 2 * u - 1,
        x = t * 23,
        y = 1510 + 1.5 * t * t + (2 * v - 1);
      return m.vertex([x, y, front(x, y) + 0.9 + 3.1 * (1 - t * t)]);
    });
  });
}
