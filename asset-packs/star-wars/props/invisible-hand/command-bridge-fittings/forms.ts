import { block, mapProfile, slab, type Point, type Profile } from "../../shared/profiles";

/** Convert editable angular cuts exactly once at the modeller boundary. */
export const radians = (degrees: number) => (degrees * Math.PI) / 180;
/** @param lo - Left station. @param hi - Right station. @param yz - Convex
 * YZ section, e.g. a sloping pedestal or slanted radiator insert.
 * @returns Extrusion whose two end caps remain independently pickable via
 * their common structural owner, not a collection of disconnected decals. */
export function span(lo: number, hi: number, yz: readonly Point[]): Profile {
  return { rows: [lo, hi].map((x) => yz.map(([y, z]) => [x, y, z])) };
}
/** Vertical panel with all four corners clipped by the same *fraction* of
 * the panel's smaller dimension. It works for a monitor or for a steel rail.
 * @param w - X width. @param h - Y height. @param d - Full extrusion depth.
 * @param bevel - Clip fraction of the shorter side, less than one half. */
export function panel(w: number, h: number, d: number, bevel = 0.14): Profile {
  const a = w / 2,
    b = h / 2,
    c = Math.min(w, h) * bevel;
  // An unclipped rectangle has four corners, not eight repeated vertices.
  if (c === 0) return block(0, 0, 0, w, h, d);
  return slab(
    [
      [-a + c, -b],
      [a - c, -b],
      [a, -b + c],
      [a, b - c],
      [a - c, b],
      [-a + c, b],
      [-a, b - c],
      [-a, -b + c],
    ],
    -d / 2,
    d / 2,
  );
}
/** @param x - X offset. @param y - Y offset. @param z - Z offset.
 * @returns A local projector retaining the original profile's LOD flags. */
export const offset = (x: number, y: number, z: number) => (profile: Profile) =>
  mapProfile(profile, ([a, b, c]) => [x + a, y + b, z + c]);
/** @param x - Midpoint of the narrow strip. @param y - Low station.
 * @param z - Fore-aft centre. @param w - X span. @param h - Vertical rise.
 * @param d - Thickness. @param sweep - Signed top offset in Z.
 * @returns A sheared strut, so its two contact planes remain horizontal. */
export const upright = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  sweep: number,
) => mapProfile(block(x, y + h / 2, z, w, h, d), ([a, b, c]) => [a, b, c + (sweep * (b - y)) / h]);
