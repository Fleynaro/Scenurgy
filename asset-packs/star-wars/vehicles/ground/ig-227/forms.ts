import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { delta, point, tau, type Frame } from "../../../shared/deck-vehicle/skin";
import type { Rig } from "./parameters";

/** @param m - Admitted representation. @returns Near detail index, or a
 * lower fixed budget if distance already removes the corresponding feature. */
export const precision = (m: Rig) =>
  m.lod === 2 ? 0 : m.lod === 1 ? 1 : { eco: 2, standard: 3, high: 4, ultra: 5 }[m.p.geometry];

/** @param v - Nondegenerate authored direction. @returns A unit axis. */
function unit(v: Vec3): Vec3 {
  const l = Math.hypot(...v);
  if (l < 1e-8) throw RangeError("IG-227 axis collapsed");
  return [v[0] / l, v[1] / l, v[2] / l];
}
/** @param a - Start point. @param b - End point. @returns An axial
 * frame. Choose a perpendicular radial vector before forming its companion
 * so even vertical or nearly-horizontal braces are conditioned. */
export function axial(a: Vec3, b: Vec3): Frame {
  const n = unit(delta(b, a)),
    [x, y, z] = n;
  const u = unit(Math.abs(z) < 0.8 ? [-y, x, 0] : [z, 0, -x]);
  return { o: a, n, u, v: [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]] };
}
/** @param m - Batched writer. @param tint - Body finish.
 * @param a - First cap centre. @param b - Second cap centre.
 * @param r - First radius. @param end - Second radius, positive.
 * @param n - Polygon budget. @param close - Caps needed on visible ends.
 * Tubes shared between embedded ends do not pay for invisible end fans. */
export function tube(
  m: Rig,
  tint: Paint,
  a: Vec3,
  b: Vec3,
  r: number,
  end = r,
  n = 5 + precision(m),
  close = true,
) {
  const f = axial(a, b),
    h = Math.hypot(...delta(b, a));
  let p = point(f, r, 0),
    q = point(f, end, 0, h);
  for (let i = 1; i <= n; i++) {
    const angle = (tau * i) / n,
      x = Math.cos(angle),
      y = Math.sin(angle);
    const right = point(f, r * x, r * y),
      far = point(f, end * x, end * y, h);
    m.face(tint, delta(point(f, x, y), a), p, right, far, q);
    if (close) {
      m.face(tint, delta(a, b), p, right, a);
      m.face(tint, f.n, q, far, b);
    }
    p = right;
    q = far;
  }
}
/** @param m - Facet writer. @param tint - Finish.
 * @param f - Plane (u,v) with outward normal. @param uv - Counterclockwise
 * convex perimeter. @param d - Full extrusion depth, towards the viewer.
 * Seal the outside cap only: the underside is bedded on an opaque backing. */
export function applique(
  m: Rig,
  tint: Paint,
  f: Frame,
  uv: readonly (readonly [number, number])[],
  d: number,
) {
  const base = uv.map(([u, v]) => point(f, u, v)),
    outer = uv.map(([u, v]) => point(f, u, v, d));
  const origin = outer[0];
  if (!origin) throw Error("Missing panel");
  for (let i = 0; i < uv.length; i++) {
    const j = (i + 1) % uv.length,
      a = base[i],
      b = base[j],
      c = outer[j],
      e = outer[i],
      p = uv[i],
      q = uv[j];
    if (!a || !b || !c || !e || !p || !q) throw Error("Incomplete panel");
    m.face(tint, delta(point(f, q[1] - p[1], p[0] - q[0]), f.o), a, b, c, e);
    if (i && j) m.face(tint, f.n, origin, c, e);
  }
}
/** @param m - Batched writer. @param tint - Facing.
 * @param axis - Section frame. @param profile - (axial offset, radius)
 * pairs from base to tip. @param slices - Angular resolution. The end is
 * closed by a disc; the root always intersects the parent assembly. */
export function boss(
  m: Rig,
  tint: Paint,
  axis: Frame,
  profile: readonly (readonly [number, number])[],
  slices: number,
) {
  let prev: Vec3 | undefined;
  for (const [z, r] of profile) {
    const next: Vec3 = [r, r, z];
    if (prev) m.ring(tint, axis, prev, next, slices);
    prev = next;
  }
  if (prev) m.disc(tint, axis, prev[0], prev[2], slices);
}
