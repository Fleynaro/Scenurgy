import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  type Metal,
  type Piece,
  type Put as Place,
  add,
  cross,
  front,
  mid,
  mul,
  sub,
  tau,
} from "../../shared/sheet-metal";
import type { Finish, Role, Spoke } from "./identity";
import type { TriControls as P } from "./parameters";

export type Owner = Piece<P, Role, Finish>;
export type Put = Place<P, Role, Finish>;
export type Stock = Metal<P, Finish>;
export const origin: Vec3 = [0, 0, 0];
export const sides = [-1, 1] as const;
export const side = (s: number) => (s < 0 ? "port" : "starboard");
/** In the supplied side elevation the silhouette runs from 25 to 765 px.
 * Place the pivot between extremities, not on the centroid of the triangles.
 * @param p - Edited dimensions. @returns Metres per drawing unit. */
export const scale = (p: P) => p.length / 740;
/** @param quality - Independent device setting. @returns Curved Near sampling
 * multiplier. Keep quarter turns at all levels so diameter and axial end
 * points never drift. Panel counts and logical owners are NOT tiered. */
export function sampling(quality: GalleryGeometryQuality = "standard") {
  const q = { eco: 0.61, standard: 1, high: 1.25, ultra: 1.5 }[quality];
  return (s: Stock, near: number, medium: number, far: number, step = 1) =>
    s.n(Math.max(step, Math.round((near * q) / step) * step), medium, far);
}
export type Sample = ReturnType<typeof sampling>;
/** @param id - Occurrence. @returns A right-handed local frame: tangent,
 * radial, bow. Re-using a genuine rotation (not a reflection) keeps both
 * ventral panels and their markings wound outwards. */
export function sector(id: Spoke) {
  const angle = id === "dorsal" ? 0 : id === "starboard" ? tau / 3 : -tau / 3;
  const tangent: Vec3 = [Math.cos(angle), -Math.sin(angle), 0],
    radial: Vec3 = [Math.sin(angle), Math.cos(angle), 0];
  const at = (x: number, r: number, z: number): Vec3 => [
    x * tangent[0] + r * radial[0],
    x * tangent[1] + r * radial[1],
    z,
  ];
  return { id, at, tangent, radial };
}
export type Sector = ReturnType<typeof sector>;
/** @param s - Owning surface. @param c - Centre. @param u - Equatorial
 * semi-axis. @param v - Perpendicular equatorial semi-axis. @param w - Polar
 * semi-axis. @param n - Number of meridians. @param m - Pole-to-pole strips.
 * Use a single triangle fan at each pole: no duplicated zero-area quads.
 * The normal is the gradient of the implicit ellipsoid, not its radius. */
export function oval(s: Stock, c: Vec3, u: Vec3, v: Vec3, w: Vec3, n: number, m: number) {
  // For scaled orthogonal axis d the implicit quadratic uses
  // ((point - centre) · d / |d|²)². The common factor 2 drops out
  // when the panel writer normalises the gradient.
  const inverse = (d: Vec3) => mul(d, 1 / Math.hypot(...d) ** 4);
  const U = inverse(u),
    V = inverse(v),
    W = inverse(w);
  const normal = (point: Vec3) => {
    const d = sub(point, c);
    const component = (a: Vec3, b: Vec3) => mul(b, d[0] * a[0] + d[1] * a[1] + d[2] * a[2]);
    return add(add(component(u, U), component(v, V)), component(w, W));
  };
  const sample = (i: number, j: number) => {
    if (j === 0) return sub(c, w);
    if (j === m) return add(c, w);
    const a = ((i % n) * tau) / n,
      b = Math.PI * (j / m - 0.5);
    return add(
      c,
      add(mul(w, Math.sin(b)), mul(add(mul(u, Math.cos(a)), mul(v, Math.sin(a))), Math.cos(b))),
    );
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = sample(i, j),
        b = sample(i + 1, j),
        d = sample(i, j + 1),
        e = sample(i + 1, j + 1);
      const out = normal(mid(a, e));
      if (j === 0) s.sheet(out, a, e, d, undefined, normal);
      // Both upper corners coincide at the north pole on the final strip.
      // Supply only A, B and the pole; a quad would create A, E, E.
      else s.sheet(out, a, b, e, j === m - 1 ? undefined : d, normal);
    }
}
/** @param s - Active part. @param face - Convex contour in the middle plane.
 * @param depth - Half thickness along its normal. Close a bevel, rail or fin
 * with one return per edge; outward hints work on both mirrored sides. */
export function fin(s: Stock, face: readonly [Vec3, Vec3, Vec3, Vec3], depth: Vec3) {
  const [a, b, c, d] = face,
    centre = mid(mid(a, c), mid(b, d));
  for (const side of sides) {
    const out = mul(depth, side);
    s.sheet(out, add(a, out), add(b, out), add(c, out), add(d, out));
  }
  for (const [p, q] of [
    [a, b],
    [b, c],
    [c, d],
    [d, a],
  ] as const)
    s.sheet(sub(mid(p, q), centre), sub(p, depth), sub(q, depth), add(q, depth), add(p, depth));
}
/** @param s - Current solid bearing. @param c - Centre. @param u - In-plane
 * unit vector. @param v - Orthogonal in-plane vector. @param r - Outer radius.
 * @param width - Radial wall. @param depth - Axial half-depth.
 * @param n - Circle divisions. An open bore has two real lips and returns. */
export function hoop(
  s: Stock,
  c: Vec3,
  u: Vec3,
  v: Vec3,
  r: number,
  width: number,
  depth: number,
  n: number,
) {
  const offset = mul(cross(u, v), depth),
    a = sub(c, offset),
    b = add(c, offset);
  const ray = (i: number) => add(mul(u, Math.cos((i * tau) / n)), mul(v, Math.sin((i * tau) / n)));
  s.ring(a, u, mul(v, -1), r, r - width, n);
  s.ring(b, u, v, r, r - width, n);
  for (const sign of sides)
    for (let i = 0; i < n; i++) {
      const x = ray(i),
        y = ray((i + 1) % n);
      const p = mul(x, sign === 1 ? r : r - width),
        q = mul(y, sign === 1 ? r : r - width);
      const A = add(a, p),
        D = add(b, p);
      s.sheet(mul(x, sign), A, add(a, q), add(b, q), D, (point) =>
        mul(point === A || point === D ? x : y, sign),
      );
    }
}
/** Four closed, decorative pulse tips at the painted stations. The
 * flight preview uses only the actual exposed cap, never the carrier centre.
 * @param put - Semantic stock recorder. @param name - Stable emitter.
 * @param parent - Its bearer. @param start - Base position. @param end -
 * Tip station in local Z. @param r - Raised socket radius. */
export function spire(put: Put, name: string, parent: string, start: Vec3, end: number, r: number) {
  const point = (t: number) => add(start, mul(front, (end - start[2]) * t));
  put(name, "pin", parent, point(0.5), "iron", (s) =>
    { s.tube(start, point(0.82), r, r * 0.69, s.n(12, 8, 6)); },
  );
  put(
    name + ".ferrule",
    "tube",
    name,
    point(0.77),
    "rim",
    (s) => { s.tube(point(0.719), point(0.82), r * 1.23, r * 1.27, s.n(12, 8, 6)); },
    1,
  );
  put(name + ".tip", "end", name, point(0.9), "trim", (s) =>
    { s.tube(point(0.8), point(1), r * 1.27, r * 0.58, s.n(12, 8, 6)); },
  );
  put(
    name + ".dot",
    "end",
    name + ".tip",
    point(1),
    "joint",
    (s) => { s.ring(add(point(1), mul(front, 0.14)), [1, 0, 0], [0, 1, 0], r * 0.42); },
    0,
  );
}
