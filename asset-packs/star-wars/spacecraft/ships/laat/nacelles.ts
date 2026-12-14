import type { Vec3 } from "@scenurgy/contracts";
import { count, tau } from "./round";
import { emitterId } from "./layout";
import type { Paint, Skin } from "./skin";

type Coat = Paint | "divided" | "rearPanels" | "noseSlots";
type Course = readonly [z: number, radius: number, coat: Coat, lastLevel: number];
type Circle = readonly [cos: number, sin: number];

// A coat finishes the strip that ends at its station. The larger flanges and
// the three different axial silhouettes survive decimation at the distant LOD.
const courses: readonly Course[] = [
  [-8.24, 0.477, "steel", 2],
  [-8.18, 0.546, "ash", 2],
  [-8.02, 0.55, "shell", 1],
  [-7.98, 0.515, "seam", 1],
  [-7.86, 0.514, "steel", 0],
  [-7.8, 0.546, "pale", 0],
  [-7.0, 0.547, "rearPanels", 2],
  [-6.95, 0.529, "seam", 1],
  [-6.82, 0.544, "ash", 0],
  [-6.49, 0.544, "shell", 2],
  [-6.44, 0.549, "seam", 0],
  [-6.11, 0.553, "stripe", 2],
  [-6.07, 0.567, "ash", 0],
  [-5.99, 0.58, "pale", 2],
  [-5.86, 0.58, "shell", 1],
  [-5.8, 0.542, "steel", 1],
  [-5.7, 0.548, "ash", 0],
  [-4.45, 0.552, "shell", 2],
  [-4.41, 0.537, "seam", 0],
  [-3.66, 0.54, "divided", 1],
  [-3.61, 0.555, "seam", 0],
  [-3.48, 0.561, "pale", 0],
  [-3.0, 0.564, "shell", 2],
  [-2.95, 0.549, "seam", 0],
  [-2.37, 0.561, "stripe", 2],
  [-2.29, 0.55, "seam", 1],
  [-2.22, 0.553, "faded", 0],
  [-1.69, 0.53, "divided", 1],
  [-0.31, 0.456, "divided", 0],
  [-0.29, 0.456, "seam", 0],
  [1.66, 0.36, "divided", 2],
  [1.72, 0.365, "seam", 0],
  [1.81, 0.355, "stripe", 1],
  [2.07, 0.315, "faded", 2],
  [3.59, 0.231, "noseSlots", 2],
  [3.66, 0.231, "trench", 1],
  [3.71, 0.245, "stripe", 0],
  [3.81, 0.235, "faded", 1],
  [3.85, 0.212, "stripe", 2],
];

/** @param angle - Radians around the pod, with zero pointing outboard.
 * @returns The local cross-section direction shared by every axial station.
 */
function radial(angle: number): Circle {
  return [Math.cos(angle), Math.sin(angle)];
}

/** @param side - Handedness of the pod, +1 or -1. @param ray - Section direction.
 * @param radius - Distance to the longitudinal axis in drawing metres.
 * @param z - Drawing station, positive forwards. @returns A ship-local drawing point.
 */
function point(side: number, ray: Circle, radius: number, z: number): Vec3 {
  return [side * (1.69 + radius * ray[0]), 6.36 + radius * ray[1], z];
}

/** The red field runs over the crown and down the outboard cheek. A broadside
 * view consequently sees a different amount of lacquer on the two cowls.
 * @param coat - Circumferential finish specified by the axial course.
 * @param ray - Direction at the middle of this facet. @returns Exposed finish.
 */
function enamel(coat: Coat, ray: Circle): Paint {
  if (coat === "divided") return ray[1] + 0.4 * ray[0] > 0.43 ? "stripe" : "shell";
  if (coat === "rearPanels") {
    if (ray[1] > 0.28 && ray[1] < 0.9) return "trench";
    return ray[1] > 0 ? "stripe" : "shell";
  }
  // The narrow forward sleeves show rubbed dark metal on both exposed sides;
  // a narrow line of the original enamel survives across the crown.
  if (coat === "noseSlots") return ray[1] > 0.74 ? "stripe" : "steel";
  return coat;
}

/** Fold the shell back inside its rim. The black floor sits well behind the
 * lip, so an oblique view can see the wall on the far side of the opening.
 * @param m - Nacelle writer. @param side - Pod handedness.
 * @param sign - +1 at the slender forward neck, -1 at the wider rear cap.
 * @param rays - Closed section sampled with one direction per facet.
 */
function opening(m: Skin, side: number, sign: number, rays: Circle[]): void {
  const front = sign > 0;
  const z = front ? 3.85 : -8.24;
  const rim = front ? 0.212 : 0.477;
  const mouth = front ? 0.147 : 0.392;
  const inner = front ? 0.115 : 0.267;
  const back = z - sign * (front ? 0.27 : 0.38);
  const normal: Vec3 = [0, 0, sign];
  const hub: Vec3 = [side * 1.69, 6.36, back];
  for (const [i, a] of rays.entries()) {
    const b = rays[(i + 1) % rays.length];
    if (!b) throw new RangeError("Missing nacelle rim facet");
    const l = point(side, a, mouth, z),
      r = point(side, b, mouth, z);
    m.face(front ? "faded" : "steel", normal, point(side, a, rim, z), point(side, b, rim, z), r, l);
    const p = point(side, a, inner, back),
      q = point(side, b, inner, back);
    const inward: Vec3 = [-side * (a[0] + b[0]), -(a[1] + b[1]), 0];
    if (m.level < 2) {
      const k = point(side, a, mouth * 0.97, z - sign * 0.045),
        j = point(side, b, mouth * 0.97, z - sign * 0.045);
      m.face("steel", inward, l, r, j, k);
      m.face(front ? "trench" : i % 4 === 1 ? "steel" : "trench", inward, k, j, q, p);
    } else {
      m.face("trench", inward, l, r, q, p);
    }
    // The narrow forward recess is inert. Only the rear cap in Models
    // receives a lens address; the older World recipe is byte-identical.
    if (!front && m.furnished) m.select(emitterId(side));
    m.face("carbon", normal, p, q, hub);
    if (!front && m.furnished) m.select();
  }
}

/** Form a recessed axial slot within the forward sleeve. Shared slot seams
 * stay open between adjacent facets, so there are no fins through the recess.
 * @param m - Assembly. @param side - Pod handedness. @param a - First rim ray.
 * @param b - Second rim ray. @param from - Aft sleeve station. @param to - Fore station.
 * @param first - Expose the low-angle wall. @param last - Expose the high-angle wall.
 */
function slot(
  m: Skin,
  side: number,
  a: Circle,
  b: Circle,
  from: Course,
  to: Course,
  first: boolean,
  last: boolean,
): void {
  const at = (ray: Circle, t: number, recess = 0) =>
    point(side, ray, from[1] + (to[1] - from[1]) * t - recess, from[0] + (to[0] - from[0]) * t);
  const n: Vec3 = [side * (a[0] + b[0]), a[1] + b[1], 0];
  const l = at(a, 0.12),
    r = at(b, 0.12),
    s = at(a, 0.9),
    t = at(b, 0.9);
  const p = at(a, 0.145, 0.045),
    q = at(b, 0.145, 0.045);
  const h = at(a, 0.875, 0.045),
    j = at(b, 0.875, 0.045);
  m.face("stripe", n, at(a, 0), at(b, 0), r, l);
  m.face("stripe", n, s, t, at(b, 1), at(a, 1));
  m.face("steel", [0, 0, 1], l, r, q, p);
  m.face("trench", [0, 0, -1], s, t, j, h);
  m.face("carbon", n, p, q, j, h);
  if (first) m.face("trench", [-side * a[1], a[0], 0], l, p, h, s);
  if (last) m.face("trench", [side * b[1], -b[0], 0], r, q, j, t);
}

/** Axial strips, catches and scalloped grille covers sit on the circular shell.
 * Working in angles keeps each tiny printed panel tight to its facet.
 * @param m - Nacelle assembly. @param side - Handedness of the local drawings.
 */
function fittings(m: Skin, side: number): void {
  const cover = (
    paint: Paint,
    angle: number,
    arc: number,
    z0: number,
    z1: number,
    radius: number,
  ) => {
    const a = radial(angle - arc),
      b = radial(angle + arc);
    const normal: Vec3 = [side * Math.cos(angle), Math.sin(angle), 0];
    m.face(
      paint,
      normal,
      point(side, a, radius, z0),
      point(side, b, radius, z0),
      point(side, b, radius, z1),
      point(side, a, radius, z1),
    );
  };
  for (const angle of [0.54, Math.PI - 0.54]) {
    cover("steel", angle, 0.18, -7.73, -7.12, 0.563);
    const count = m.level === 0 ? 7 : 4;
    for (let i = 0; i < count; i++) {
      const z = -7.68 + (0.53 * i) / count;
      cover("ash", angle, 0.15, z, z + 0.022, 0.569);
    }
  }
  if (m.level > 0) return;
  for (const angle of [0.22, 1.18, 2.12, 3.02, 4.28, 5.43]) {
    const frames = [-5.61, -5.02, -4.55];
    for (const z of frames) {
      cover("seam", angle, 0.087, z, z + 0.052, 0.556);
      cover("pale", angle, 0.064, z + 0.009, z + 0.029, 0.561);
    }
    cover("ash", angle, 0.022, -6.77, -6.55, 0.55);
  }
}

/** Two sloped enamel saddles visibly bridge each round housing and the wing root.
 * Their feet flare inward into the roof even at the narrowest admitted span.
 * @param m - Nacelle owner. @param side - Pod handedness.
 */
function saddles(m: Skin, side: number): void {
  for (const z of [-5.38, -2.94]) {
    const at = (x: number, y: number, dz: number): Vec3 => [side * x, y, z + dz];
    const p = at(0.92, 5.52, -0.54),
      q = at(2.04, 5.38, -0.54);
    const r = at(2.04, 5.38, 0.54),
      s = at(0.92, 5.52, 0.54);
    const h = at(1.37, 5.99, -0.37),
      i = at(1.99, 5.99, -0.37);
    const j = at(1.99, 5.99, 0.37),
      k = at(1.37, 5.99, 0.37);
    m.face("stripe", [side, 0, 0], q, r, j, i);
    m.face("stripe", [-side, 0, 0], p, s, k, h);
    m.face("trench", [0, 0, -1], p, q, i, h);
    m.face("faded", [0, 0, 1], s, r, j, k);
    m.face("steel", [0, -1, 0], p, q, r, s);
  }
}

/** Sweep and trim both top pods in ship space. Multiples of four sectors keep
 * the crown at exactly 6.94 drawing metres at every level of detail.
 * @param m - Assembly for both nacelles, emitted once without writer reflection.
 */
export function nacelles(m: Skin): void {
  const sectors = count(m, 40, 20, 12);
  const step = tau / sectors;
  const rays = Array.from({ length: sectors }, (_, i) => radial(i * step));
  const rings = courses.filter((course) => course[3] >= m.level);
  for (const side of [-1, 1]) {
    for (const [i, left] of rays.entries()) {
      const right = rays[(i + 1) % sectors];
      if (!right) throw new RangeError("Missing nacelle section facet");
      const ray = radial((i + 0.5) * step);
      for (const [j, end] of rings.entries()) {
        const start = rings[j - 1];
        if (!start) continue;
        const [z, radius, coat] = end;
        // Four longitudinal cutouts in the narrow neck. At distance a
        // material strip preserves the mark without sub-pixel side walls.
        const phase = i % (sectors / 4);
        const slotWidth = sectors === 40 ? 2 : 1;
        const cut = coat === "noseSlots" && phase < slotWidth;
        if (cut && m.level < 2) {
          slot(m, side, left, right, start, end, phase === 0, phase === slotWidth - 1);
          continue;
        }
        const n: Vec3 = [side * ray[0], ray[1], (start[1] - radius) / (z - start[0])];
        m.face(
          cut ? "trench" : enamel(coat, ray),
          n,
          point(side, left, start[1], start[0]),
          point(side, right, start[1], start[0]),
          point(side, right, radius, z),
          point(side, left, radius, z),
          (v) => [
            v[0] - side * 1.69,
            v[1] - 6.36,
            Math.hypot(v[0] - side * 1.69, v[1] - 6.36) * n[2],
          ],
        );
      }
    }
    opening(m, side, -1, rays);
    opening(m, side, 1, rays);
    saddles(m, side);
    if (m.level < 2) fittings(m, side);
  }
}
