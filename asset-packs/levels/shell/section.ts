import type { Vec2, Vec3 } from "@scenurgy/contracts";
import type { Aperture, Run } from "../plan/spatial";
import { offset, station } from "../plan/spatial";
import { mix, shift, up } from "./surface";
import type { Skin, Paint } from "./surface";

/** Landmarks from sill via jamb and shoulder to crown. Width fractions
 * describe the *half* span at a fixed height fraction. Round tubes meet
 * the floor at a usable chord, not a zero-width bottom tangent. Equal
 * cardinality keeps adapters correspondence-preserving through a bend. */
export const heights = [0, 0.07, 0.17, 0.29, 0.44, 0.58, 0.69, 0.8, 0.89, 0.96, 1];
const halfWidths = {
  square: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  chamfer: [0.73, 0.84, 1, 1, 1, 1, 1, 1, 0.89, 0.76, 0.68],
  round: [0.54, 0.7, 0.85, 0.95, 1, 0.98, 0.92, 0.808, 0.66, 0.47, 0.24],
  arch: [0.97, 1, 1, 1, 1, 1, 0.979, 0.905, 0.766, 0.577, 0.31],
  vault: [0.84, 0.9, 0.97, 1, 0.96, 0.9, 0.8, 0.63, 0.42, 0.22, 0.08],
};
export const shoulder = heights.length - 1;
/** @param shape - Finished socket. @returns Left foot to right foot over crown. */
export function section(shape: Aperture): Vec2[] {
  const side = heights.map(
    (v, i): Vec2 => [(-shape.width * (halfWidths[shape.profile][i] ?? 1)) / 2, v * shape.height],
  );
  return [
    ...side,
    ...side
      .slice()
      .reverse()
      .map(([x, y]): Vec2 => [-x, y]),
  ];
}
/** @param r - Two-port loft. @param t - Horizontal fraction.
 * @returns Ring registered in the same tangent frame as the placement proof. */
export function ring(r: Run, t: number) {
  const { at, yaw } = station(r, t),
    end = section(r.b);
  return section(r.a).map(([x, y], i) => {
    const q = end[i];
    if (!q) throw new RangeError("Missing profile correspondence");
    return offset(at, yaw, 0, x + (q[0] - x) * t, y + (q[1] - y) * t);
  });
}
/** @param skin - Writer. @param id - Occurrence. @param p - Material.
 * @param a - First loop. @param b - Corresponding loop. @param solid -
 * Invariant contact. @param lo - First segment. @param hi - Exclusive end.
 * @returns Strip left open across the portal floor. */
export function band(
  skin: Skin,
  id: string,
  p: Paint,
  a: readonly Vec3[],
  b: readonly Vec3[],
  solid = false,
  lo = 0,
  hi = a.length - 1,
) {
  for (let i = lo; i < hi; i++) {
    const A = a[i],
      B = b[i],
      C = b[i + 1],
      D = a[i + 1];
    if (!A || !B || !C || !D) throw new RangeError("Open ring");
    skin.quad(id, p, A, B, C, D, solid);
  }
}
/** @param skin - Writer. @param id - Station. @param origin - Centre floor.
 * @param yaw - Normal. @param points - Profile. @param h - Clear height.
 * @param width - Nominal span. @param edge - Emit light sectors.
 * @returns Extruded reveal, bright lip and separate guide arcs. */
export function rim(
  skin: Skin,
  id: string,
  origin: Vec3,
  yaw: number,
  points: Vec3[],
  h: number,
  width: number,
  edge: boolean,
) {
  const f = skin.style,
    t = f.trim * (0.55 + 0.45 * f.ribs),
    pivot = shift(origin, up, h * 0.46);
  const contour = (amount: number, d: number) =>
    points.map((v, i) => {
      const q = mix(v, pivot, Math.min(0.145, (amount * t) / width));
      return offset(i === 0 || i === points.length - 1 ? [q[0], origin[1], q[2]] : q, yaw, d);
    });
  band(skin, id + ".rib", "rib", contour(2, t), contour(2, -t));
  for (const sign of [1, -1]) {
    const s = t * sign;
    band(skin, id + ".rib", "rib", contour(0, s), contour(2, s));
    if (skin.lod === 0)
      band(skin, id + ".lip", "steel", contour(0.9, s * 1.03), contour(1.25, s * 1.03));
  }
  if (edge && f.portalLight && skin.lod < 2)
    for (const [i, [a, b]] of [
      [1, 4],
      [5, 9],
      [12, 16],
      [17, 20],
    ].entries()) {
      band(
        skin,
        id + ".emitter." + String(i),
        "light",
        contour(2.1, -0.4 * t),
        contour(2.1, 0.4 * t),
        false,
        a,
        b,
      );
    }
}
