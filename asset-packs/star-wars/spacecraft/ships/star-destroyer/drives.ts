import type { Vec3 } from "@scenurgy/contracts";
import { driveStations } from "./drive-layout";
import type { Paint } from "./materials";
import type { ImperialMesh } from "./mesh";

/** A named drive in the common transom drawing. Its shaft points along −Z. */
type Station = (typeof driveStations)[number];

/** Meridian endpoints in reference metres, walked from the mounting flange,
 * around the aft lip and down the inside of the bell. The finish covers the
 * strip ENDING at the given point. Omitting a point past its last LOD joins its
 * neighbours directly, keeping the same housing, nozzle and emitter boundaries.
 */
type Strip = readonly [z: number, radius: number, finish: Paint, lastLevel?: number];

/** The rear reference fixes the 98 m mouth, a white centre about two fifths
 * its width, and the three equally spaced shields. The hidden axial depths
 * and small steps are relief choices within the available 60 m of overhang.
 */
const mainHousing: readonly Strip[] = [
  // A 4 m wide mounting flange extends 2 m outside the bell on each side.
  // The 45 m waist and raised sleeve form a shadow line before the casting
  // contracts to a 35 m neck, leaving space for the external stiffeners.
  [-744, 51, "steel", 1],
  [-748, 45, "dark", 1],
  [-751, 45, "dark", 0],
  [-754, 46.5, "ash", 0],
  [-759, 46.5, "slate", 0],
  [-766, 35, "steel"],
];
const mainBell: readonly Strip[] = [
  // A 5 m straight throat opens into a 19 m skirt. The final 10 m
  // stack alternates raised bands with a recessed 1 m gasket.
  [-771, 35, "dark", 1],
  [-790, 46, "slate"],
  [-792, 49, "ash", 1],
  [-794, 49, "steel", 0],
  [-795, 48, "dark", 0],
  [-798, 49, "ash", 1],
  [-800, 49, "steel"],
  // Turn the skin inwards at the length datum. The bright 2.3 m metal edge
  // frames a narrow blue bevel, a second highlight and the long cyan liner.
  [-800, 46.7, "pearl"],
  [-798, 45.3, "rim"],
  [-794, 43.8, "ion", 0],
  [-792, 42, "rim", 0],
  [-775, 23, "ion"],
];
const mainEmitter: readonly Strip[] = [
  // A rolled ring projects 1 m out of the liner. The white disk sits 30 m
  // behind the mouth so its apparent offset changes in an oblique view.
  [-776, 21, "ion", 0],
  [-775, 19, "core", 1],
  [-770, 18, "ion"],
];

/** Smaller bells sit 20 m forward of the main outlets. The dark 26 m pupil
 * and bright collar in the reference need distinct geometry at every LOD.
 */
const auxHousing: readonly Strip[] = [
  // Compress the sleeve to 15 m, with a 2 m recess and a 21 m neck.
  // The 31 m flange is a little wider than the 30 m nozzle.
  [-744, 31, "steel", 1],
  [-747, 27, "dark", 0],
  [-749, 27, "ash", 0],
  [-751, 29, "slate", 1],
  [-755, 21, "steel"],
];
const auxBell: readonly Strip[] = [
  // The steep skirt ends in a short 7 m lip with a half-metre groove.
  // A 1.5 m edge catches the light before the unpowered inner cone.
  [-758, 21, "dark", 0],
  [-773, 29, "slate", 1],
  [-774, 30, "ash", 0],
  [-776, 30, "steel", 1],
  [-777.5, 29.5, "dark", 0],
  [-780, 30, "steel"],
  [-780, 28.5, "pearl"],
  [-778, 27, "ash", 1],
  [-766, 17, "dark"],
];
const auxEmitter: readonly Strip[] = [
  // The collar is 4 m thick in projection. A shallow chamfer leads into a
  // dark bore whose closed end is 18 m behind the mouth.
  [-766, 15, "pearl"],
  [-765, 13, "pearl", 0],
  [-762, 13, "dark"],
];

/** Revolve the meridian between each pair of adjacent rays.
 * @param m - Two-pass mesh writer. The selected level supplies every part.
 * @param station - Common occurrence, transverse offset and profile family.
 * @returns Nothing. Appends the contiguous casing, inner liner and throat.
 */
function turn(m: ImperialMesh, { id, x, y, main }: Station): void {
  // At near range a main sector pair occupies 15 degrees, matching the
  // reference's radial seams. Smaller castings need only half the samples.
  // The distant polygons keep the cardinal points and both lip diameters.
  const n = main
    ? m.level === 0
      ? 48
      : m.level === 1
        ? 24
        : 16
    : m.level === 0
      ? 24
      : m.level === 1
        ? 16
        : 12;
  const step = (2 * Math.PI) / n;
  const seamed = main && m.level === 0;
  let u = 1,
    v = 0;
  for (let i = 0; i < n; i++) {
    // Use 10% of a sector pair for each blue seam. Moving odd samples
    // back by 0.8 steps gives widths 0.2 and 1.8, with exact closure at 0.
    const seam = seamed && i % 2 === 0;
    const angle = (((i + 1) % n) - (seam ? 0.8 : 0)) * step;
    const s = Math.cos(angle),
      t = Math.sin(angle);
    let r = main ? 51 : 31,
      z = -740;
    let a: Vec3 = [x + u * r, y + v * r, z];
    let b: Vec3 = [x + s * r, y + t * r, z];

    /** @param path - Next portion of the meridian, starting at the previous edge.
     * @param lining - Only the nozzle liner carries the blue radial seams.
     * @returns Nothing. Moves both current vertices to the final retained edge.
     */
    function follow(path: readonly Strip[], lining = false): void {
      for (const [nextZ, radius, paint, last = 2] of path) {
        if (m.level > last) continue;
        const c: Vec3 = [x + s * radius, y + t * radius, nextZ];
        const d: Vec3 = [x + u * radius, y + v * radius, nextZ];
        // Meridian tangent (dr,dz) rotates to (-dz,dr) in the radius-Z plane.
        // The ray sum bisects the angular interval, so its radial component
        // points outward on the skirt, inward on the return and vanishes on
        // a flat ring. The writer computes the exact unit normal from the quad.
        const dz = nextZ - z;
        const outside: Vec3 = [-dz * (u + s), -dz * (v + t), radius - r];
        const finish = lining && seam && paint === "ion" ? "rim" : paint;
        m.face(finish, outside, a, b, c, d);
        a = d;
        b = c;
        r = radius;
        z = nextZ;
      }
    }
    m.use(id);
    follow(main ? mainHousing : auxHousing);
    m.use(`${id}.nozzle`);
    follow(main ? mainBell : auxBell, true);
    m.use(`${id}.emitter`);
    follow(main ? mainEmitter : auxEmitter);
    // A single triangle per sector avoids collapsing a quad onto the axis.
    m.face(main ? "core" : "void", [0, 0, -1], a, b, [x, y, z]);
    u = s;
    v = t;
  }
}

/** Local frame for the straight-edged details between curved shells.
 * @param station - Shaft centre in the transom drawing.
 * @param angle - Azimuth in radians from +X towards +Y.
 * @returns Unit outward and lateral directions and their point transform.
 */
function radialFrame({ x, y }: Station, angle: number) {
  const u = Math.cos(angle),
    v = Math.sin(angle);
  const out: Vec3 = [u, v, 0],
    left: Vec3 = [-v, u, 0],
    right: Vec3 = [v, -u, 0];
  /** @param r - Distance along the radial axis, in metres.
   * @param w - Signed side offset, in metres. Rotating (u,v) by 90° gives (-v,u).
   * @param z - Axial drawing station. @returns Ship-space vertex before length scaling.
   */
  function point(r: number, w: number, z: number): Vec3 {
    return [x + r * u - w * v, y + r * v + w * u, z];
  }
  return { out, left, right, point };
}

/** @param m - Current mesh writer.
 * @param station - Housing that owns the stiffeners bridging its narrow waist.
 * @param seed - Unsigned variation word. Changes only the finish of the ribs.
 * @returns Nothing. Emits three exposed faces per rib, omitting buried ends.
 */
function ribs(m: ImperialMesh, station: Station, seed: number): void {
  if (m.level === 2) return;
  m.use(station.id);
  // Draw one per pair of near samples. Keep alternate ribs at mid distance
  // on both profiles so their shadows stay aligned when the LOD changes.
  const count = station.main ? 24 : 12;
  // Each tuple gives forward Z, crown and root radii, then the same at
  // the aft end and finally half the rib width, all in reference metres.
  // Place both crowns slightly inside the surviving bands even at mid LOD
  // (e.g. 37.3 m < 37.77 m casting at −761 m). Their connecting straight
  // edge clears the narrow neck by about 5 m on the main and 4 m on the
  // auxiliary. At the other end the root must clear the returning liner,
  // whose radius is already 42 m (main) or 23.67 m (auxiliary).
  const [z0, r0, base0, z1, r1, base1, w] = station.main
    ? ([-761, 37.3, 30, -792, 47.6, 43.5, 1.65] as const)
    : ([-753, 23.8, 17, -774, 28.4, 24, 1.2] as const);
  for (let i = 0; i < count; i += m.level + 1) {
    const { out, left, right, point } = radialFrame(station, (2 * Math.PI * i) / count);
    const a = point(r0, -w, z0),
      b = point(r0, w, z0);
    const c = point(r1, w, z1),
      d = point(r1, -w, z1);
    // One bit per azimuth makes finish choice independent of omitted ribs.
    // The same hardware pattern repeats on each engine of the same family.
    m.face((seed >>> i) & 1 ? "ash" : "slate", out, a, b, c, d);
    m.face("dark", left, b, c, point(base1, w, z1), point(base0, w, z0));
    m.face("steel", right, a, d, point(base1, -w, z1), point(base0, -w, z0));
  }
}

/** @param m - Selected LOD writer, already scoped to the main nozzle.
 * @param station - Main shaft about which to space the three rectangular shadows.
 * @returns Nothing. Adds three solid, flat-ended guide vanes.
 */
function vanes(m: ImperialMesh, station: Station): void {
  // At the top and 120° either side, the reference shows a vane roughly
  // a quarter of a bell diameter across. The aft face stops 1 m inside the
  // rim and spans radii 31..45 m, leaving the white centre unobstructed.
  const width = 12.5,
    inner = 31,
    outer = 45,
    z = -799;
  for (let i = 0; i < 3; i++) {
    const { out, left, right, point } = radialFrame(station, Math.PI / 2 + (2 * Math.PI * i) / 3);
    const a = point(inner, -width, z),
      b = point(inner, width, z);
    const c = point(outer, width, z),
      d = point(outer, -width, z);
    const aft: Vec3 = [0, 0, -1];
    if (m.level === 2) {
      m.face("steel", aft, a, b, c, d);
    } else {
      // A 4 m pale strip and 3 m outer fastening leave a 7 m dark centre.
      const e = point(inner + 4, -width, z),
        f = point(inner + 4, width, z);
      const g = point(outer - 3, -width, z),
        h = point(outer - 3, width, z);
      m.face("pearl", aft, a, b, f, e);
      m.face("dark", aft, e, f, h, g);
      m.face("ash", aft, g, h, c, d);
    }
    // The vane penetrates the sloping liner. The root line from −778 m
    // at the inner edge to −796 m at the outer edge remains buried even
    // between polygon corners. The widest root reaches hypot(45,12.5)
    // ≈ 46.7 m, below the far skirt's apothem 47.8 cos(π/16) ≈ 46.88 m.
    const p = point(inner, -width, -778),
      q = point(inner, width, -778);
    const r = point(outer, width, -796),
      s = point(outer, -width, -796);
    m.face("dark", [-out[0], -out[1], 0], a, b, q, p);
    m.face("slate", left, b, c, r, q);
    m.face("steel", out, c, d, s, r);
    m.face("slate", right, d, a, p, s);
  }
}

/** @param m - Imperial drawing in reference metres. Material slots switch
 * the main illumination without changing geometry or inventing auxiliary glow.
 * @param seed - Stable panel variation from the sealed exterior recipe.
 * @returns Nothing. Writes the seven housing, nozzle and emitter triplets.
 */
export function drives(m: ImperialMesh, seed: number): void {
  for (const station of driveStations) {
    turn(m, station);
    ribs(m, station, seed);
    if (station.main) {
      m.use(`${station.id}.nozzle`);
      vanes(m, station);
    }
  }
}
