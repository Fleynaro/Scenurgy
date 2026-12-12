import type { Vec3 } from "@scenurgy/contracts";
import { axis, dishPoint, dishRadius, lift, mix, seat, turn } from "./frame";
import type { Paint } from "./materials";
import type { StationMesh } from "./mesh";

/** Each finish covers the strip ending at this ring. Numbered belts are the
 * segmented bowl plates, indexed from the rim inward even when LOD skips one.
 */
type Finish = Paint | "well" | "drum" | "joint" | "hub" | number;
type Ring = readonly [radius: number, depth: number, finish: Finish, lastLevel: number];
const skirt = 0.326;
const bays = 12;

/** @param top - Travel of the mobile assembly plus the fixed seat depth, in station radii.
 * @param level - Requested LOD. @returns One continuous meridian, from the buried
 * skirt around the overhang and back down the concave face to the centre recess.
 */
function profile(top: number, level: number): Ring[] {
  // A paraboloid meets the inner lip at -0.009. Its steeper outer plates
  // transition gradually into the almost flat annuli around the central boss.
  const bowl = (r: number) => top - 0.089 + 0.08 * (r / 0.268) ** 2;
  const rings: Ring[] = [
    // Overlap the faceted shell. Only the wall between well and drum changes
    // length, retaining 0.021 clearance for the window band at zero travel.
    [skirt, Math.sqrt(1 - skirt ** 2) + 0.002, "slate", 2],
    [0.312, Math.sqrt(1 - 0.312 ** 2) + 0.002, "armour", 0],
    [dishRadius, seat + 0.002, "pale", 2],
    [dishRadius, seat - 0.056, "steel", 2],
    [0.234, seat - 0.056, "well", 2],
    [0.234, top - 0.035, "drum", 2],
    [0.253, top - 0.035, "shadow", 1],
    [0.253, top - 0.03, "steel", 0],
    [0.269, top - 0.018, "shadow", 0],
    [0.282, top - 0.018, "slate", 0],
    [0.291, top - 0.01, "steel", 2],
    [0.291, top + 0.005, "ash", 2],
    [0.278, top + 0.002, "armour", 2],
    [0.274, top - 0.005, "shadow", 1],
    [0.27, top - 0.005, "pale", 0],
    [0.268, bowl(0.268), "joint", 2],
    [0.234, bowl(0.234), 0, 1],
    [0.231, bowl(0.231) - 0.001, "joint", 0],
    [0.195, bowl(0.195), 1, 2],
    [0.166, bowl(0.166), 2, 1],
    [0.163, bowl(0.163) - 0.001, "joint", 1],
    [0.133, bowl(0.133), 3, 2],
    [0.108, bowl(0.108), 4, 0],
    [0.105, bowl(0.105) - 0.001, "joint", 0],
    [0.075, bowl(0.075), 5, 2],
    // Concentric, stepped hub. Preserve the raised shoulder and sunken centre at distance.
    [0.074, top - 0.076, "shadow", 0],
    [0.069, top - 0.073, "steel", 2],
    [0.056, top - 0.073, "hub", 1],
    [0.054, top - 0.076, "shadow", 0],
    [0.036, top - 0.076, "steel", 1],
    [0.029, top - 0.071, "ash", 0],
    [0.02, top - 0.071, "slate", 0],
    [0.017, top - 0.08, "shadow", 2],
  ];
  return rings.filter((ring) => level <= ring[3]);
}

/** @param ring - Nominal section. @param angle - Azimuth in radians.
 * @param column - Angular cut within a bay. @param level - Requested LOD.
 * @returns A shared corner. Shifting both edges of the drum together produces
 * full-height ribs with no detached fittings as the dish rises.
 */
function corner([r, z, finish]: Ring, angle: number, column: number, level: number): Vec3 {
  if (finish === "well" || finish === "drum") {
    const rib = level === 0 ? column === 2 || column === 3 : level === 1 && column === 1;
    return dishPoint(rib ? r + 0.016 : r, angle, z);
  }
  // Two narrow bevels form a radial groove tapering towards the hub.
  const groove = level === 0 && column === 1 && (typeof finish === "number" || finish === "joint");
  return dishPoint(r, angle, groove ? z - r * 0.005 : z);
}

/** @param finish - Meridian strip or plate belt. @param bay - Index around the dish.
 * @param column - Strip within the bay. @param level - Requested LOD.
 * @returns The fixed plate pattern. Most panels differ by just one swatch,
 * leaving the deepest contrast for the seams and the shaded neck.
 */
function metal(finish: Finish, bay: number, column: number, level: number): Paint {
  if (finish === "joint") return "steel";
  if (finish === "well") return "shadow";
  if (finish === "drum") return column === 2 ? "slate" : "shadow";
  if (finish === "hub") return column === 0 ? "steel" : bay % 3 === 0 ? "ash" : "slate";
  if (typeof finish !== "number") return finish;
  if (column === 0 && level < 2) return "steel";
  const plate = (7 * bay + 3 * column + finish * finish) % 11;
  if (finish === 5) return plate < 3 ? "steel" : "slate";
  if (finish >= 3) return plate < 5 ? "slate" : "ash";
  return plate < 3 ? "armour" : "ash";
}

/** Cut the light strip into the wall's chord plane. The frame and glazing
 * share edges, even for the broad facets at medium distance.
 * @param m - Dish writer. @param outward - Radial winding reference.
 * @param tint - Window circuit. @param a - Lower left. @param b - Lower right.
 * @param c - Upper right. @param d - Upper left.
 */
function windows(
  m: StationMesh,
  outward: Vec3,
  tint: "light" | "red",
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
): void {
  const height = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  const drop = tint === "red" ? 0.007 : 0.014;
  const at = (u: number, z: number) => mix(mix(d, c, u), mix(a, b, u), z / height);
  const p = at(0.18, drop + 0.003),
    q = at(0.78, drop + 0.003),
    s = at(0.18, drop),
    t = at(0.78, drop);
  m.face("shadow", outward, b, c, t, q);
  m.face("shadow", outward, d, a, p, s);
  if (m.level > 0 || tint === "light") {
    m.face("shadow", outward, a, b, q, p);
    m.face("shadow", outward, c, d, s, t);
    m.face(tint, outward, p, q, t, s);
    return;
  }
  // Split the near red lamps in pairs. The frame meets both edges of the
  // central divider to avoid T-junctions after conversion to metre-space floats.
  const l = mix(p, q, 0.44),
    r = mix(p, q, 0.72);
  const h = mix(s, t, 0.44),
    k = mix(s, t, 0.72);
  m.face("shadow", outward, a, l, p);
  m.face("shadow", outward, a, b, r, l);
  m.face("shadow", outward, b, q, r);
  m.face("shadow", outward, d, s, h);
  m.face("shadow", outward, c, d, h, k);
  m.face("shadow", outward, c, k, t);
  m.face(tint, outward, p, l, h, s);
  m.face("steel", outward, l, r, k, h);
  m.face(tint, outward, r, q, t, k);
}

/** @param m - Pickable assembly in the station drawing frame. Emit adjacent
 * strips with shared azimuth samples from the outer lip through the hub.
 * The nearest level spends its extra samples on narrow seams and the drum.
 */
export function dish(m: StationMesh): void {
  const level = m.level;
  const cuts =
    level === 0
      ? [0, 0.018, 0.036, 0.2, 0.4, 0.61, 0.8]
      : level === 1
        ? [0, 0.036, 0.36, 0.68]
        : [0, 0.5];
  const top = seat + lift(m.params);
  const rings = profile(top, level);
  const centre = dishPoint(0, 0, top - 0.08);
  const step = turn / bays;
  for (let bay = 0; bay < bays; bay++) {
    for (const [column, u] of cuts.entries()) {
      const next = (column + 1) % cuts.length;
      const v = cuts[column + 1] ?? 1;
      const start = (bay + u) * step,
        end = ((bay + v) % bays) * step;
      const mid = (bay + (u + v) / 2) * step;
      let radius = skirt,
        depth = seat - 0.024;
      let a = dishPoint(radius, start, depth),
        b = dishPoint(radius, end, depth);
      for (const ring of rings) {
        const [r, z, finish] = ring;
        const d = corner(ring, start, column, level),
          c = corner(ring, end, next, level);
        // Rotate the meridian tangent by a quarter turn. Its signed radial
        // component flips on inner walls and its axial component flips below the lip.
        const outward = dishPoint(z - depth, mid, radius - r);
        const lit = level === 0 ? column === 4 || column === 6 : level === 1 && column === 2;
        if (finish === "drum" && lit) {
          windows(m, outward, (column + bay) % 3 === 0 ? "light" : "red", a, b, c, d);
        } else m.face(metal(finish, bay, column, level), outward, a, b, c, d);
        a = d;
        b = c;
        radius = r;
        depth = z;
      }
      // A triangle fan avoids zero-length edges at radius zero.
      m.face("shadow", axis, a, b, centre);
    }
  }
}
