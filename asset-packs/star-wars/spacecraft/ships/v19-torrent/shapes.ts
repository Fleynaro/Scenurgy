import type { Vec3 } from "@scenurgy/contracts";
import { add, sub, cross, mid, mul, up, across, front } from "../../shared/sheet-metal";
import type { Shop } from "./frames";

/** @param shop - Active owner and finish. @param a - First ring, ordered
 * around its face. @param b - Corresponding opposite face. The rings may
 * differ in size and shift, useful for both wedge panels and chamfered ribs. */
export function solid(
  shop: Shop,
  a: readonly [Vec3, Vec3, Vec3, Vec3],
  b: readonly [Vec3, Vec3, Vec3, Vec3],
) {
  const lo = mid(a[0], a[2]),
    hi = mid(b[0], b[2]),
    centre = mid(lo, hi);
  shop.sheet(sub(lo, hi), ...a);
  shop.sheet(sub(hi, lo), ...b);
  for (const i of [0, 1, 2, 3] as const) {
    const j = ([1, 2, 3, 0] as const)[i];
    shop.sheet(sub(mid(a[i], b[j]), centre), a[i], a[j], b[j], b[i]);
  }
}
/** @param shop - Active owner. @param centre - Shoe or fixture centre.
 * @param size - Full dimensions. @param turn - Transform of a direction. */
export function oriented(shop: Shop, centre: Vec3, size: Vec3, turn: (v: Vec3) => Vec3) {
  const pt = (x: number, y: number, z: number) =>
    add(centre, turn([x * size[0] * 0.5, y * size[1] * 0.5, z * size[2] * 0.5]));
  const ring = (y: number) => [pt(-1, y, -1), pt(1, y, -1), pt(1, y, 1), pt(-1, y, 1)] as const;
  solid(shop, ring(-1), ring(1));
}
/** @param shop - Active owner. @param at - Hub. @param u - First sheet axis.
 * @param v - Second sheet axis. @param r - Paint radius. @param fine - Include
 * radial index marks. Paint is laid on a real plate, never a baked highlight. */
export function crest(shop: Shop, at: Vec3, u: Vec3, v: Vec3, r: number, fine: boolean) {
  const n = cross(u, v);
  shop.ring(at, u, v, r, r * 0.918, shop.n(32, 16, 10));
  shop.ring(at, u, v, r * 0.344, 0, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const point = (x: number, y: number) =>
      add(
        at,
        add(
          mul(u, r * (x * Math.cos(a) - y * Math.sin(a))),
          mul(v, r * (y * Math.cos(a) + x * Math.sin(a))),
        ),
      );
    shop.sheet(
      n,
      point(0.344, -0.054),
      point(0.72, -0.054),
      point(0.72, 0.054),
      point(0.344, 0.054),
    );
    if (fine) shop.ring(at, u, v, r * 0.856, r * 0.789, 4, a + 0.063, Math.PI / 4 - 0.126);
  }
}
/** @param shop - Active finish. @param z - Longitudinal coordinate.
 * @param centre - Local hub. @param radius - Tube rim radius.
 * @param bore - Exposed throat radius. @param forward - Signed orientation.
 * @param count - Resolution. A raised lip is annular, not a sealed cylinder. */
export function collar(
  shop: Shop,
  z: number,
  centre: Vec3,
  radius: number,
  bore: number,
  forward: number,
  count: number,
) {
  shop.ring(add(centre, mul(front, z)), across, mul(up, forward), radius, bore, count);
}
/** @param shop - Active silhouette pass. @param tangent - Authored radial
 * unit vector, perpendicular to the shaft and ROTATING with it.
 * @param a - Start of shaft. @param b - End of shaft. @param r - First radius.
 * @param q - Last radius. @param segments - LOD count. @param caps - Seal ends.
 * A world-aligned automatic seam changes phase when a spindle tilts. The
 * supplied tangent keeps even coarse six-sided hinges coincident with live
 * rigid motion after rebuilding the same parked drawing. */
export function rollingTube(
  shop: Shop,
  tangent: Vec3,
  a: Vec3,
  b: Vec3,
  r: number,
  q: number,
  segments: number,
  caps = true,
) {
  const axis = sub(b, a),
    length = Math.hypot(...axis),
    n = mul(axis, 1 / length),
    v = cross(n, tangent);
  const radial = (i: number) =>
    add(
      mul(tangent, Math.cos((i * 2 * Math.PI) / segments)),
      mul(v, Math.sin((i * 2 * Math.PI) / segments)),
    );
  const skew = mul(n, (r - q) / length);
  for (let i = 0; i < segments; i++) {
    const u = radial(i),
      w = radial(i + 1);
    const c = add(a, mul(u, r)),
      d = add(a, mul(w, r)),
      e = add(b, mul(w, q)),
      h = add(b, mul(u, q));
    shop.sheet(u, c, d, e, h, (vertex) => add(vertex === c || vertex === h ? u : w, skew));
    if (caps) {
      shop.sheet(mul(n, -1), a, c, d);
      shop.sheet(n, b, e, h);
    }
  }
}
