import { astromechAnchor, astromechBay } from "../../shared/astromech-well";
import type { Vec3 } from "@scenurgy/contracts";
import { radians, add, sub } from "../../shared/sheet-metal";
import type { XWingControls } from "./parameters";
import { sides } from "./surfaces";

/** @param p - Editor values. @returns World-independent working dimensions
 * in the 12.5 m drawing. Deployment is an angular interpolation, not a blend
 * between meshes (which would shrink wings and shear the engine cylinders). */
export function frame(p: XWingControls) {
  const angle = radians((p.opening * p.spread) / 100),
    s = Math.sin(angle),
    c = Math.cos(angle);
  // The four planes have separate bearings 48 mm apart. Positive q means
  // away from the seam on BOTH banks, so reducing deployment can never send
  // a service panel or an intake through its conjugate.
  const root = 0.81,
    gap = 0.024,
    reach = p.span / 2 - root,
    nacelle = 1.15,
    radius = p.engineRadius,
    tip = 0.246;
  // The engine rim is 2.5% oversize; the tip housing and curved ornament
  // fit inside a 0.232 m disc. Telescopic legs absorb any additional parked
  // height when a director combines wide, deployed foils with landing feet.
  // The airborne coordinate origin stays fixed throughout articulation.
  const engineHeight = gap + nacelle * s + (radius * 1.035 + 0.022) * c;
  const wingHeight = gap + reach * s + tip * c;
  const h = p.gear
    ? Math.max(p.stance, engineHeight + radius * 1.025 + 0.32, wingHeight + 0.232 + 0.18)
    : 2.9;
  const point = (x: number, y: number, z: number): Vec3 => [x, h + y, z];
  // Place the aperture between the rearmost canopy coaming and the
  // radiator bed. Both optical and collision geometry use these same edges.
  const lip = point(0, 0.84, -1.81);
  const bay = {
    lip,
    floor: astromechAnchor(lip, 1),
    half: astromechBay.halfWidth,
    aft: lip[2] - astromechBay.halfLength,
    fore: lip[2] + astromechBay.halfLength,
  };
  return {
    bay,
    angle,
    root,
    reach,
    h,
    radius,
    point,
    engineHeight,
    /** @param side - Port or starboard. @param bank - Lower or upper.
     * @returns Orthonormal frame with r along the wing and q away from its seam. */
    foil(side: number, bank: number) {
      const u: Vec3 = [side * c, bank * s, 0],
        v: Vec3 = [-side * s, bank * c, 0];
      const at = (r: number, q: number, z: number): Vec3 =>
        point(side * (root + r * c - q * s), bank * (gap + r * s + q * c), z);
      const pod = (z: number) => at(nacelle, radius * 1.035 + 0.022, z);
      const end = (z: number) => at(reach, tip, z - p.sweep);
      const id = (side < 0 ? "port" : "starboard") + (bank < 0 ? ".lower" : ".upper");
      return { u, v, at, pod, end, id, roll: side * bank * angle };
    },
  };
}
export type Frame = ReturnType<typeof frame>;
export type Foil = ReturnType<Frame["foil"]>;
/** @param f - Assembly. @returns Three static strut solutions. Vertical
 * projections preserve an exactly horizontal shoe on uneven foil poses. */
export function supports(f: Frame) {
  return [
    { name: "noseGear", head: f.point(0, -0.34, 3.33), foot: [0, 0, 3.47] as Vec3, owner: "body" },
    ...sides.map((side) => {
      const lower = f.foil(side, -1),
        axis = lower.pod(-2.17);
      return {
        name: lower.id + ".gear",
        owner: lower.id + ".pod",
        head: add(axis, [0, -f.radius * 0.88, 0]),
        foot: [axis[0], 0, axis[2] - 0.13] as Vec3,
      };
    }),
  ];
}
/** @param p - Canopy angle and seat travel. @param f - Drawing frame.
 * @returns Shared rear hinge and local placement anchors; at zero degrees
 * every sill station coincides with the matching cockpit boundary. */
export function cabin(p: XWingControls, f: Frame) {
  const a = radians(p.canopy),
    c = Math.cos(a),
    s = Math.sin(a),
    pivot = f.point(0, 1.14, -1.02);
  const rotate = ([x, y, z]: Vec3): Vec3 => [x, c * y + s * z, c * z - s * y];
  const move = (v: Vec3) => add(pivot, rotate(sub(v, pivot)));
  const seat = f.point(0, -0.036, -0.234 + p.seatSlide);
  const eye = add(seat, [0, 0.896, 0]);
  return { pivot, move, rotate, seat, eye };
}
