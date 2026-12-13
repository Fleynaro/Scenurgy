import type { Vec3 } from "@scenurgy/contracts";
import { add, front, mul, up, tau } from "../../shared/sheet-metal";
import { block, pipe, sides, type Frame, type Put } from "./frame";
import type { Metal as PanelMetal } from "../../shared/sheet-metal";
import type { Finish } from "./identity";
import type { Arc170Controls } from "./parameters";

/** One wing always carries three sheets. They differ by thickness, chords,
 * extent and hinge frame; the two narrower outlines have *open* truss roots.
 * @param f - Common span and pivot. @param p - Outline and decoration.
 * @param d - Side sign. @param face - Main blade or upper/lower radiator.
 * @returns A coordinate transform shared by skin, louvers and proxies. */
export function blade(f: Frame, p: Arc170Controls, d: number, face: number) {
  const split = face !== 0,
    length = split ? f.reach : f.tip - f.engine,
    root = split ? f.root : f.engine,
    theta = face * f.roll,
    c = Math.cos(theta),
    s = Math.sin(theta),
    normal: Vec3 = [-d * s, c, 0],
    out: Vec3 = [d * c, s, 0],
    thick = split ? 0.038 : 0.085,
    end = split ? 0.889 : 0.897;
  const chord = (u: number) =>
    (split ? 1.36 : 2.23) *
    (1 - 0.628 * Math.min(1, u / end)) *
    (u > end ? Math.sqrt(Math.max(0.004, 1 - ((u - end) / (1 - end)) ** 2)) : 1);
  const centre = (u: number) => (split ? -0.984 : -1.286) + (1.03 - p.sweep) * u;
  const point = (u: number, v: number, h: number): Vec3 =>
    add(
      f.at(d * root, face * p.radius * 0.76, centre(u) + v * chord(u)),
      add(mul(out, u * length), mul(normal, h)),
    );
  return { point, thick, normal, out, end, length };
}
type Blade = ReturnType<typeof blade>;
type Metal = PanelMetal<Arc170Controls, Finish>;
/** Manufacture one rib-to-rib section. Longitudinal edges receive rolled
 * return faces; adjacent paint cuts never draw overlapping interior skins.
 * @param m - Current finish stream. @param shape - Blade space.
 * @param u - Inboard rib. @param v - Outboard rib.
 * @param low - Trailing chord fraction. @param high - Leading fraction. */
function skin(m: Metal, shape: Blade, u: number, v: number, low = -1, high = 1) {
  const { point: q, normal: n, thick: t } = shape;
  for (const d of sides) {
    m.sheet(mul(n, d), q(u, low, d * t), q(u, high, d * t), q(v, high, d * t), q(v, low, d * t));
    const j = d < 0 ? low : high;
    m.sheet(mul(front, d), q(u, j, t), q(u, j, -t), q(v, j, -t), q(v, j, t));
  }
}
/** Main blade, boxed root, recess strip and slender tip silhouette.
 * @param p - Airframe. @param f - Drawing frame. @param put - Occurrence writer.
 * @param d - Side sign. */
export function wings(p: Arc170Controls, f: Frame, put: Put, d: number) {
  const key = (d < 0 ? "port" : "starboard") + ".wing",
    { at, beam, engine, tip } = f,
    shape = blade(f, p, d, 0),
    { point: q, end, thick: t } = shape,
    mark = 1 - p.tip / 100;
  block(
    put,
    key + ".joint",
    "shoulder",
    "keel",
    "shell",
    at((d * (beam + engine)) / 2, -0.053, -1.093),
    [engine - beam + 0.12, 0.425, 3.175],
  );
  block(
    put,
    key + ".stripe",
    "stripe",
    key + ".joint",
    p.markings ? "accent" : "ivory",
    at((d * (beam + engine)) / 2, 0.176, -1.266),
    [engine - beam + 0.035, 0.062, 2.29],
    1,
  );
  put(key, "wing", key + ".joint", q(0.46, 0, 0), "ivory", (m) => {
    skin(m, shape, 0, mark);
  });
  put(key + ".tip", "stripe", key, q(0.86, 0, 0), p.markings ? "accent" : "ivory", (m) => {
    skin(m, shape, mark, end);
    rounded(m, shape);
  });
  put(
    key + ".inset",
    "spine",
    key,
    q(0.43, 0, 0),
    "graphite",
    (m) => {
      for (const side of sides) {
        const h = side * (t + 0.006);
        m.sheet(
          mul(up, side),
          q(0.14, -0.238, h),
          q(0.14, 0.238, h),
          q(0.709, 0.179, h),
          q(0.709, -0.179, h),
        );
        m.sheet(mul(up, side), q(0.709, 0.179, h), q(0.739, 0, h), q(0.709, -0.179, h));
      }
    },
    1,
  );
  for (let i = 0; i < p.vanes; i++) {
    const u = 0.191 + (i * 0.445) / (p.vanes - 1);
    put(
      key + ".louver" + String(i),
      "vent",
      key + ".inset",
      q(u, 0, t),
      "dark",
      (m) => {
        for (const side of sides) {
          const h = side * (t + 0.014);
          m.sheet(
            mul(up, side),
            q(u, -0.16, h),
            q(u + 0.014, -0.16, h),
            q(u + 0.014, 0.16, h),
            q(u, 0.16, h),
          );
        }
      },
      0,
    );
  }
  for (const u of [0.248, 0.547, mark, 0.87]) {
    put(
      key + ".rib" + String(Math.round(u * 1000)),
      "seam",
      key,
      q(u, 0, 0),
      "shell",
      (m) => {
        for (const side of sides)
          m.tube(q(u, -1, side * t), q(u, 1, side * t), 0.014, 0.014, 5, false);
      },
      1,
    );
  }
  const x = d * (tip - 1.09),
    z = q(0.882, 0, 0)[2];
  block(put, key + ".saddle", "brace", key, "shell", at(x, -0.282, z), [0.443, 0.489, 1.223]);
  block(
    put,
    key + ".rail",
    "rail",
    key + ".saddle",
    "graphite",
    at(x, -0.522, z + 0.572),
    [0.325, 0.337, 2.613],
  );
  pipe(
    put,
    key + ".rod",
    "fixture",
    key + ".rail",
    "steel",
    at(x, -0.533, z + 1.732),
    at(x, -0.533, z + p.spar - 0.632),
    0.101,
    2,
    0.063,
  );
  pipe(
    put,
    key + ".finial",
    "fixture",
    key + ".rod",
    "graphite",
    at(x, -0.533, z + p.spar - 0.636),
    at(x, -0.533, z + p.spar),
    0.081,
    2,
    0.148,
  );
  for (let i = 0; i < 4; i++)
    block(
      put,
      key + ".bracket" + String(i),
      "rib",
      key + ".rail",
      "shell",
      at(x, -0.521, z + 0.127 + i * 0.311),
      [0.359, 0.354, 0.067],
      0,
    );
  for (const face of sides) radiator(p, f, put, d, face, key);
}
/** Reduce the number of stations at distance, not the radius of the end.
 * @param m - Finish writer. @param shape - Blade frame. */
function rounded(m: Metal, shape: Blade) {
  const { end, point: q, thick: t, out } = shape,
    n = m.n(10, 6, 3);
  const a = (i: number) => end + (1 - end) * Math.sin((Math.PI * 0.5 * i) / n);
  for (let i = 0; i < n; i++) skin(m, shape, a(i), a(i + 1));
  m.sheet(out, q(1, -1, t), q(1, 1, t), q(1, 1, -t), q(1, -1, -t));
}
/** Split radiator leaves share only a hinge line with the nacelle.
 * @param p - Shape. @param f - Frame. @param put - Cut list. @param d - Side.
 * @param face - Upper/lower. @param key - Main plane. */
function radiator(p: Arc170Controls, f: Frame, put: Put, d: number, face: number, key: string) {
  const shape = blade(f, p, d, face),
    { point: q, normal: n, thick: t, out, end } = shape,
    id = key + (face < 0 ? ".lower" : ".upper"),
    cut = p.cutout / 100,
    h = face * (t + 0.009);
  put(id, "foil", key, q(0.5, 0, 0), "ivory", (m) => {
    skin(m, shape, 0, cut, -1, -0.545);
    skin(m, shape, 0, cut, 0.545, 1);
    skin(m, shape, cut, end);
    m.sheet(
      mul(out, -1),
      q(cut, -0.545, t),
      q(cut, -0.545, -t),
      q(cut, 0.545, -t),
      q(cut, 0.545, t),
    );
  });
  put(id + ".cap", "stripe", id, q(0.972, 0, 0), p.markings ? "accent" : "ivory", (m) => {
    rounded(m, shape);
  });
  for (const sign of sides) {
    pipe(
      put,
      id + ".rib" + String(sign + 1),
      "rib",
      id,
      "shell",
      q(0, sign * 0.888, h),
      q(end, sign * 0.888, h),
      0.018,
      1,
    );
    const a = q(0, sign * 0.773, 0);
    // The aft hinge sits over the narrower machinery drum rather than the
    // full-bore front intake. Carry both hinges down to the nacelle axis.
    const anchor = f.at(d * f.engine, face * p.radius * (sign < 0 ? 0.53 : 0.85), a[2]);
    pipe(put, id + ".link" + String(sign + 1), "brace", id, "cast", anchor, a, 0.126, 2);
    pipe(
      put,
      id + ".hinge" + String(sign + 1),
      "hinge",
      id,
      "steel",
      add(a, [0, 0, -0.32]),
      add(a, [0, 0, 0.32]),
      0.115,
      2,
    );
  }
  const centre = q(0.584, 0, h),
    axis = mul(front, -d * face);
  if (p.roundels) {
    put(
      id + ".badge",
      "insignia",
      id,
      centre,
      "accent",
      (m) => {
        for (const i of sides)
          m.ring(
            centre,
            out,
            axis,
            0.29,
            0.216,
            m.n(21, 10, 6),
            i < 0 ? 0.125 : Math.PI + 0.125,
            tau / 2 - 0.25,
          );
      },
      1,
    );
    put(
      id + ".medal",
      "insignia",
      id,
      centre,
      "blue",
      (m) => {
        m.ring(centre, out, axis, 0.215, 0, m.n(32, 16, 8));
      },
      1,
    );
  }
  put(
    id + ".fins",
    "vent",
    id,
    q(0.416, 0.78, h),
    "shell",
    (m) => {
      for (let i = 0; i < 5; i++) {
        const a = cut + 0.023 + i * 0.024;
        m.sheet(
          mul(n, face),
          q(a, 0.58, h),
          q(a, 0.91, h),
          q(a + 0.012, 0.91, h),
          q(a + 0.012, 0.58, h),
        );
      }
    },
    1,
  );
}
