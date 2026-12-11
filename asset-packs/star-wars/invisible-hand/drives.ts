import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, up } from "../cruiser/mesh";
import { contour, rail } from "./loft";
import type { Paint, Skin } from "./skin";

/** Shafts use a common socket plane inside the transom. The middle engine sits
 * above and forward of the other two, leaving daylight under the dorsal cowl.
 */
type Shaft = readonly [x: number, y: number, radius: number, lip: number];
const shafts: readonly Shaft[] = [
  [-52, -3.2, 21, -480],
  [0, 4.6, 18.5, -459],
  [52, -3.2, 21, -480],
];
const socket = -374;
const tau = Math.PI * 2;

/** Travel is a fraction of the shaft length. Each finish covers the meridian
 * strip leading to this station. The last five rings return into the open bore.
 */
type Ring = readonly [travel: number, radius: number, metal: Paint, lastLevel: number];
const rings: readonly Ring[] = [
  [0, 0.92, "steel", 2],
  [0.085, 1.16, "trench", 2],
  [0.132, 1.16, "steel", 1],
  [0.164, 1.055, "slate", 0],
  [0.228, 1.06, "trench", 1],
  [0.317, 0.84, "carbon", 2],
  [0.387, 0.74, "trench", 1],
  [0.426, 0.8, "steel", 0],
  [0.493, 0.93, "dusk", 0],
  [0.556, 0.99, "dusk", 2],
  [0.613, 0.99, "dusk", 0],
  [0.642, 0.95, "steel", 1],
  [0.651, 1.035, "ash", 1],
  [0.691, 1.035, "slate", 2],
  [0.704, 0.905, "steel", 0],
  [0.737, 0.898, "trench", 1],
  [0.793, 0.952, "slate", 0],
  [0.901, 1.015, "ash", 2],
  [0.926, 1.022, "steel", 0],
  [0.94, 0.94, "trench", 0],
  [1, 0.899, "steel", 2],
  [1, 0.781, "trench", 2],
  [0.969, 0.743, "slate", 1],
  [0.925, 0.681, "carbon", 0],
  [0.912, 0.581, "steel", 2],
  [0.933, 0.548, "ion", 0],
  [0.933, 0.292, "ion", 2],
];

/** @param shaft - Local axis, radius and lip plane. @param ray - Unit transverse direction.
 * @param t - Travel from socket to mouth. @param r - Radius in nominal shaft radii.
 * @returns Point on the turned casing. Both scales follow the common mesh writer.
 */
function turn(shaft: Shaft, ray: readonly [number, number], t: number, r: number): Vec3 {
  const [x, y, radius, lip] = shaft;
  return [x + radius * r * ray[0], y + radius * r * ray[1], socket + (lip - socket) * t];
}

/** @param a - Start. @param b - End. @param t - Fraction along the segment. @returns Interpolated corner. */
function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** @param m - Target assembly. @param shaft - Shaft frame. @param angle - Azimuth of a heat shield.
 * A tapered metal shoe stands proud of the last casing. A mortise and its offset latch
 * stay visible in profile and leave a castellated silhouette around the rolled bell.
 */
function shoe(m: Skin, shaft: Shaft, angle: number): void {
  const normal: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
  const span = 0.206;
  const l = angle - span,
    r = angle + span;
  const at = (bearing: number, t: number, radius: number): Vec3 =>
    turn(shaft, [Math.cos(bearing), Math.sin(bearing)], t, radius);
  const a = at(l, 0.742, 0.902),
    b = at(r, 0.742, 0.902);
  const c = at(r, 0.988, 0.925),
    d = at(l, 0.988, 0.925);
  const h = at(l, 0.787, 1.04),
    i = at(r, 0.787, 1.04);
  const j = at(r, 0.974, 1.04),
    k = at(l, 0.974, 1.04);
  m.face("steel", bow, a, b, i, h);
  m.face("slate", aft, d, c, j, k);
  m.face("trench", [Math.sin(l), -Math.cos(l), 0], a, d, k, h);
  m.face("trench", [-Math.sin(r), Math.cos(r), 0], b, c, j, i);

  const slot = (u: number, v: number): Vec3 => mix(mix(h, i, u), mix(k, j, u), v);
  const p = slot(0.26, 0.2),
    q = slot(0.69, 0.2);
  const s = slot(0.26, 0.79),
    t = slot(0.69, 0.79);
  m.face("slate", normal, h, i, q, p);
  m.face("steel", normal, i, j, t, q);
  m.face("slate", normal, j, k, s, t);
  m.face("steel", normal, k, h, p, s);
  m.face("carbon", normal, p, q, t, s);
  // Seat the latch on the local chord plane, so only the latch head casts a bright glint.
  const pin = (u: number, v: number): Vec3 => {
    const point = slot(u, v);
    return [point[0] + normal[0] * 0.18, point[1] + normal[1] * 0.18, point[2]];
  };
  m.face("ash", normal, pin(0.37, 0.26), pin(0.6, 0.26), pin(0.6, 0.39), pin(0.37, 0.39));
}

/** @param m - Target assembly. @param shaft - Axis, outside radius and mouth plane.
 * @param profile - Ordered meridian from the buried socket into the open bore.
 * @param count - Number of radial samples. @param flutes - Number of channels milled
 * into the compressor. Zero leaves a smooth conduit. @param disc - Finish at the back of the bore.
 */
function revolve(
  m: Skin,
  shaft: Shaft,
  profile: readonly Ring[],
  count: number,
  flutes: number,
  disc: Paint,
): void {
  const [first, ...courses] = profile.filter((ring) => ring[3] >= m.level);
  if (!first) throw new RangeError("Missing shaft socket");
  const step = tau / count;
  for (let i = 0; i < count; i++) {
    const a = i * step,
      b = ((i + 1) % count) * step,
      angle = a + step * 0.5;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const rayL = [Math.cos(a), Math.sin(a)] as const,
      rayR = [Math.cos(b), Math.sin(b)] as const;
    // Measure the repeated groove once per bearing. It ends flush with the annular collar.
    const groove = (theta: number): number =>
      flutes > 0 && m.level < 2 ? 0.065 * Math.max(0, Math.cos(flutes * theta)) ** 6 : 0;
    const leftGroove = groove(a),
      rightGroove = groove(b);
    const shadow = flutes > 0 && m.level < 2 && Math.cos(flutes * angle) > 0.5;
    let left = turn(shaft, rayL, first[0], first[1]),
      right = turn(shaft, rayR, first[0], first[1]);
    let radius = first[1];
    for (const [t, r, metal] of courses) {
      const drum = t > 0.387 && t < 0.642;
      const u = turn(shaft, rayL, t, drum ? r - leftGroove : r),
        v = turn(shaft, rayR, t, drum ? r - rightGroove : r);
      const dz = left[2] - u[2];
      const normal: Vec3 = [dz * dx, dz * dy, (r - radius) * shaft[2]];
      m.face(metal === "dusk" && shadow ? "steel" : metal, normal, left, right, v, u);
      left = u;
      right = v;
      radius = r;
    }
    m.face(disc, aft, left, right, [shaft[0], shaft[1], left[2] - (flutes > 0 ? 0.5 : 0)]);
  }
}

/** @param m - Target assembly. @param shaft - Shaft frame. Runtime LOD drops small
 * coupling rings but keeps the gimbal, fluted compressor, flare and inset throat.
 * The recessed central engine has a smaller apparent diameter at every range.
 */
function nozzle(m: Skin, shaft: Shaft): void {
  const central = shaft[0] === 0;
  const count = m.level === 0 ? (central ? 32 : 40) : m.level === 1 ? (central ? 16 : 24) : 12;
  revolve(m, shaft, rings, count, 8, "core");
  if (m.level === 2) return;
  const at = (angle: number, t: number, r: number): Vec3 =>
    turn(shaft, [Math.cos(angle), Math.sin(angle)], t, r);
  for (let i = 0; i < 8; i++) {
    const angle = (tau * i) / 8;
    if (m.level === 0) shoe(m, shaft, angle);
    // Eight narrow guide vanes seat in the liner. Their tips twist slightly
    // ahead of the amber emitter, leaving the central hot disc uninterrupted.
    const l = at(angle - 0.07, 0.95, 0.718),
      r = at(angle + 0.07, 0.95, 0.718);
    const h = at(angle - 0.015, 0.94, 0.57),
      k = at(angle + 0.092, 0.94, 0.57);
    m.face("slate", aft, l, r, k, h);
    m.face("trench", aft, h, k, at(angle + 0.12, 0.939, 0.48), at(angle + 0.055, 0.939, 0.48));
  }
}

const conduit: readonly Ring[] = [
  [0.03, 1.25, "steel", 1],
  [0.34, 1.16, "trench", 1],
  [0.37, 1.32, "slate", 0],
  [0.405, 1.32, "steel", 0],
  [0.421, 0.89, "steel", 1],
  [0.84, 0.89, "trench", 1],
  [0.855, 1.19, "slate", 0],
  [0.89, 1.19, "steel", 0],
  [0.905, 1.03, "trench", 1],
  [1, 1.03, "steel", 1],
  [1, 0.71, "slate", 1],
  [0.97, 0.64, "carbon", 1],
];

/** @param m - Target assembly. @param side - Side of the keel. The two slim feed
 * conduits pass below the inner quadrants of the large engines. Each has its own
 * collar and return bore, separated from the amber throat above it.
 */
function feed(m: Skin, side: number): void {
  const pipe: Shaft = [side * 34, -19.5, 3.3, -472];
  revolve(m, pipe, conduit, m.level === 0 ? 12 : 8, 0, "carbon");
  // The flattened ends pierce the underside of the casing and the top of the conduit.
  for (const z of [-419, -452]) {
    const x = side * 37.1;
    m.box("steel", [x - 2, -19, z - 1.8], [x + 2, -14.7, z + 1.8]);
  }
}

/** A longitudinal cowl ring. Positive rake brings the outer corners forward of
 * the centre of the lip in plan. Fall measures camber toward the engine bay.
 */
type CowlRing = readonly [
  z: number,
  width: number,
  y: number,
  fall: number,
  depth: number,
  rake: number,
  lastLevel: number,
];
const roof: readonly CowlRing[] = [
  [-358, 70.4, 46, 20.5, 12, 0, 2],
  [-382, 78 * 0.877, 44, 20, 12, 0, 2],
  [-396, 68.6, 40.3, 16.2, 11, 1.2, 1],
  [-412, 68, 36.9, 12.4, 9.1, 2.3, 2],
  [-429, 66.8, 33.8, 9.4, 7.4, 3.8, 0],
  [-446, 65.1, 30.9, 7.3, 6.3, 5.3, 1],
  [-462, 63, 28.1, 5.3, 5.2, 6.8, 2],
  [-475, 60.7, 25.7, 3.8, 4.3, 8.5, 0],
  [-487, 57.7, 23.6, 2.3, 3.7, 10.5, 1],
  [-495, 54, 21.8, 1.4, 3.2, 12.4, 1],
  [-500, 49.6, 20, 0.9, 3, 14, 2],
];
const keel: readonly CowlRing[] = [
  [-358, 75, -45.4, 23.2, 12, 0, 2],
  [-382, 78 * 0.947, -45, 25, 12, 0, 2],
  [-391, 71.2, -46.0, 16.5, 10.5, 0.8, 1],
  [-402, 66.4, -46.1, 10.1, 7.9, 1.4, 2],
  [-412, 62.3, -45.6, 5.8, 5.2, 2.8, 0],
  [-425, 56.9, -45.3, 2.7, 3.8, 4.4, 1],
  [-434, 51.1, -45.5, 1.5, 3.1, 6.3, 1],
  [-439, 46, -45.7, 0.9, 2.9, 7.8, 2],
];

/** @param upper - Select crown or belly. @param level - Detail representation.
 * @returns The actual section of the hull, normalized from centreline to shoulder.
 * Omitting intermediate samples at distance keeps the cowl welded to the same
 * end station as the ship. The field's ratios also shape the swept trailing lip.
 */
function crossSection(upper: boolean, level: number): readonly (readonly [number, number])[] {
  const profile = contour(-382);
  const rows = upper
    ? level === 2
      ? [0, 2, 4, 6, 7]
      : [0, 1, 2, 3, 4, 5, 6, 7]
    : level === 2
      ? [26, 23, 21]
      : level === 1
        ? [26, 24, 23, 21]
        : [26, 25, 24, 23, 22, 21];
  const origin = rail(profile, upper ? 0 : 26),
    end = rail(profile, upper ? 7 : 21);
  return rows.map((row) => {
    const point = rail(profile, row);
    return [point[0] / end[0], (point[1] - origin[1]) / (end[1] - origin[1])];
  });
}

/** @param f - Cowl station. @param u - Signed fraction of transverse span.
 * @param fall - Measured fraction of the crown-to-shoulder descent. @param sign - Dorsal or ventral.
 * @param inner - Engine-facing surface. @returns Corresponding end of a longitudinal strip.
 */
function shellPoint(f: CowlRing, u: number, fall: number, sign: number, inner: boolean): Vec3 {
  const t = u * u;
  const depth = inner ? f[4] * (1 - t) + 1.9 * t : 0;
  return [f[1] * u, f[2] - sign * (f[3] * fall + depth), f[0] + f[5] * t * t];
}

/** @param m - Target assembly. @param metal - Skin finish. @param n - Exterior direction.
 * @param a - Forward inboard corner. @param b - Forward outboard. @param c - Aft outboard.
 * @param d - Aft inboard. @param slotted - Replace the joint with a recessed six-slat vent.
 */
function panel(
  m: Skin,
  metal: Paint,
  n: Vec3,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  slotted: boolean,
): void {
  if (m.level > 0) {
    m.face(metal, n, a, b, c, d);
    return;
  }
  const at = (u: number, v: number, depth: number): Vec3 => {
    const p = mix(mix(a, b, u), mix(d, c, u), v);
    return [p[0], p[1] + n[1] * depth, p[2]];
  };
  const l = slotted ? 0.23 : 0.014,
    r = slotted ? 0.69 : 0.986;
  const front = slotted ? 0.17 : 0.019,
    back = slotted ? 0.84 : 0.981;
  const lift = slotted ? 0 : 0.1;
  const p = at(l, front, lift),
    q = at(r, front, lift);
  const s = at(l, back, lift),
    t = at(r, back, lift);
  const border = slotted ? metal : "ash";
  m.face(border, n, a, b, q, p);
  m.face(border, n, b, c, t, q);
  m.face(border, n, c, d, s, t);
  m.face(border, n, d, a, p, s);
  if (!slotted) {
    m.face(metal, n, p, q, t, s);
    return;
  }
  const h = at(l + 0.03, front + 0.03, -0.8),
    i = at(r - 0.03, front + 0.03, -0.8);
  const j = at(r - 0.03, back - 0.03, -0.8),
    k = at(l + 0.03, back - 0.03, -0.8);
  m.face("steel", n, p, q, i, h);
  m.face("trench", n, q, t, j, i);
  m.face("steel", n, t, s, k, j);
  m.face("trench", n, s, p, h, k);
  m.face("carbon", n, h, i, j, k);
  for (let blade = 0; blade < 6; blade++) {
    const v = front + 0.05 + blade * 0.096;
    m.face(
      "slate",
      n,
      at(l + 0.04, v, -0.71),
      at(r - 0.04, v, -0.71),
      at(r - 0.04, v + 0.043, -0.22),
      at(l + 0.04, v + 0.043, -0.22),
    );
  }
}

/** @param m - Target assembly. @param upper - Dorsal overhang or the shorter
 * ventral scoop. All four faces of the rear lip remain visible between the
 * shafts, including the curved, dark pressure skin facing the engine room.
 */
function cowl(m: Skin, upper: boolean): void {
  const frames = (upper ? roof : keel).filter((ring) => ring[6] >= m.level);
  const section = crossSection(upper, m.level);
  const sign = upper ? 1 : -1,
    outside = upper ? up : down,
    inside = upper ? down : up;
  for (const side of [-1, 1]) {
    for (const [i, f] of frames.entries()) {
      const fore = frames[i - 1];
      if (!fore) continue;
      for (const [j, [u, fall]] of section.entries()) {
        const prev = section[j - 1];
        if (!prev) continue;
        const [v, dip] = prev;
        const a = shellPoint(fore, v * side, dip, sign, false),
          b = shellPoint(fore, u * side, fall, sign, false);
        const c = shellPoint(f, u * side, fall, sign, false),
          d = shellPoint(f, v * side, dip, sign, false);
        const h = shellPoint(fore, v * side, dip, sign, true),
          k = shellPoint(fore, u * side, fall, sign, true);
        const l = shellPoint(f, u * side, fall, sign, true),
          p = shellPoint(f, v * side, dip, sign, true);
        const seam = (i * 5 + j * 3) % 9;
        const colour: Paint = seam === 1 ? "pale" : seam === 4 || u > 0.98 ? "dusk" : "shell";
        const slotted = upper && ((f[0] === -412 && j === 4) || (f[0] === -462 && j === 5));
        // The buried sleeve and the uninterrupted plates of the lower scoop need no machined bevel.
        if (f[0] < -382 && (upper || seam < 3)) panel(m, colour, outside, a, b, c, d, slotted);
        else m.face(colour, outside, a, b, c, d);
        m.face(i < 3 ? "steel" : j % 3 === 0 ? "slate" : "ash", inside, h, k, l, p);
        if (j === section.length - 1) m.face("ash", [side, 0, -0.15], b, c, l, k);
        if (i === frames.length - 1) m.face("dusk", aft, d, c, l, p);
      }
    }
  }
}

/** Sweep the small stabilizer aft as it rises. The root follows the crown's rake
 * while the top edge is nearly level. The rounded leading edge and thin trailing
 * edge share one airfoil section, so axial and lateral views agree on its width.
 * @param m - Target assembly.
 */
function stabilizer(m: Skin): void {
  type Foil = readonly [fore: number, aft: number, yFore: number, yAft: number, width: number];
  const levels: readonly Foil[] = [
    [-411, -460, 35.4, 27.0, 6.4],
    [-415, -460.8, 37.4, 30.1, 6.1],
    [-423.2, -464.1, 42.9, 38.7, 4.7],
    [-434.4, -468.2, 49.2, 47.9, 3.15],
    [-438.1, -470.7, 50.7, 51.4, 2.25],
  ];
  const section = [
    [0, 0],
    [0.09, 0.63],
    [0.27, 1],
    [0.59, 0.87],
    [0.85, 0.48],
    [1, 0],
  ] as const;
  const at = ([f, z, h, y, w]: Foil, t: number, width: number): Vec3 => [
    w * width,
    h + (y - h) * t,
    f + (z - f) * t,
  ];
  for (const side of [-1, 1]) {
    for (const [i, row] of levels.entries()) {
      const old = levels[i - 1];
      if (!old) continue;
      for (const [j, [u, w]] of section.entries()) {
        const prev = section[j - 1];
        if (!prev) continue;
        const [v, s] = prev;
        const a = at(old, v, s * side),
          b = at(old, u, w * side);
        const c = at(row, u, w * side),
          d = at(row, v, s * side);
        const metal = i === 1 ? "dusk" : j === 2 && i === 3 ? "ash" : i === 4 ? "pale" : "shell";
        m.face(metal, [side, 0.15, 0], a, b, c, d);
        if (i === levels.length - 1) {
          const h = at(row, v, 0),
            k = at(row, u, 0);
          if (s === 0) m.face("pale", up, d, c, k);
          else if (w === 0) m.face("pale", up, d, c, h);
          else m.face("pale", up, d, c, k, h);
        }
      }
    }
  }
}

/** @param m - Complete propulsion assembly. The matched crown and belly roots
 * emerge from the pressure hull around three independent, recessed emitters.
 */
export function engineBank(m: Skin): void {
  cowl(m, true);
  cowl(m, false);
  stabilizer(m);
  for (const shaft of shafts) nozzle(m, shaft);
  if (m.level < 2) {
    feed(m, -1);
    feed(m, 1);
  }
}
