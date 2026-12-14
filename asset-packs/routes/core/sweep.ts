import { cross, offset, routeFrame, shift, sub, unit } from "./index";
import type { Point, RouteFrame, RoutePath } from "./index";
import type { RouteSkin } from "./skin";

/** Interpolation never controls a logical socket. The 2.5° turn increment
 * bounds circular chord sagitta to ~0.24 mm per metre of bend radius.
 * The maximum 2 m station spacing also bounds error near cubic grade breaks. */
export function stations(path: RoutePath) {
  const count = Math.max(2, Math.ceil(path.length / 2), Math.ceil(Math.abs(path.bend ?? 0) / 2.5));
  if (count > 512) throw new RangeError("Split long routes at a socket before sampling");
  return Array.from({ length: count + 1 }, (_, i) => routeFrame(path, i / count));
}
/** @param p - Sample. @param distance - Signed metres along tangent.
 * @returns Section of a straight member. */
export const advance = (p: RouteFrame, distance: number): RouteFrame => ({
  ...p,
  center: shift(p.center, p.forward, distance),
});
/**
 * @param skin - Owner of optical and optional static streams. @param id -
 * Stable member address. @param finish - Finish key. @param a - Back section.
 * @param b - Front section. @param left - Lower lateral bound. @param right -
 * Upper lateral bound. @param low - Lower normal bound. @param high - Upper
 * normal bound. @param flags - Omit shared caps and contact-only or hidden tops.
 * Connected runs close their external boundaries once, not once per bay.
 */
export function prism(
  skin: RouteSkin,
  id: string,
  finish: string,
  a: RouteFrame,
  b: RouteFrame,
  left: number,
  right: number,
  low: number,
  high: number,
  flags: {
    solid?: boolean;
    start?: boolean;
    end?: boolean;
    noTop?: boolean;
    noLeft?: boolean;
    noRight?: boolean;
    /** Extrude depth on world Y for a vertical cut meeting a graded slab. */
    verticalDepth?: true;
  } = {},
) {
  if (!(left < right && low < high)) throw new RangeError("Invalid swept member");
  // Keep the tangent and normal frame intact for logical sockets. A vertical
  // section is a different extrusion convention: slab depth never shifts
  // its underside along the ramp past an adjacent level portal.
  const corner = (frame: RouteFrame, x: number, depth: number) =>
    flags.verticalDepth ? shift(offset(frame, x), [0, 1, 0], depth) : offset(frame, x, depth);
  const A = corner(a, left, low),
    B = corner(b, left, low),
    C = corner(b, right, low),
    D = corner(a, right, low);
  const E = corner(a, left, high),
    F = corner(b, left, high),
    G = corner(b, right, high),
    H = corner(a, right, high);
  // In local XYZ: +Z cross +X gives the upward deck normal. Each other
  // boundary follows the opposite oriented half-edges of its neighbours.
  if (!flags.noTop) skin.quad(id, finish, E, F, G, H, flags.solid);
  skin.quad(id, finish, A, D, C, B, flags.solid);
  if (!flags.noLeft) skin.quad(id, finish, A, B, F, E, flags.solid);
  if (!flags.noRight) skin.quad(id, finish, D, H, G, C, flags.solid);
  if (flags.start) skin.quad(id, finish, A, E, H, D, flags.solid);
  if (flags.end) skin.quad(id, finish, B, C, G, F, flags.solid);
}
/**
 * @param skin - Batch owner. @param id - Stable address. @param finish -
 * Shared palette entry. @param a - First endpoint. @param b - Last endpoint.
 * @param width - Crosswise metres. @param depth - Local vertical size.
 * @param solid - Authoritative contact proxy flag. @param normal - Preferred
 * up direction; vertical posts use +Z to remove rotation ambiguity.
 */
export function beam(
  skin: RouteSkin,
  id: string,
  finish: string,
  a: Point,
  b: Point,
  width: number,
  depth: number,
  solid = false,
  normal: Point = [0, 1, 0],
) {
  const forward = unit(sub(b, a));
  const side = cross(normal, forward);
  const right = unit(Math.hypot(...side) < 1e-6 ? cross([0, 0, 1], forward) : side);
  const frame = { center: a, forward, right, up: cross(forward, right) };
  prism(
    skin,
    id,
    finish,
    frame,
    { ...frame, center: b },
    -width / 2,
    width / 2,
    -depth / 2,
    depth / 2,
    { solid, start: true, end: true },
  );
}
