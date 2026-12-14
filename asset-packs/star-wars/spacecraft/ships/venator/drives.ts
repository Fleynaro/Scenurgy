import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, up } from "../cruiser/mesh";
import { plate, section, trim } from "./loft";
import type { Paint, Skin } from "./skin";

/** A shaft axis parallel to the keel. Coordinates are in the 1,000-unit hull drawing. */
interface Drive {
  /** Transverse offset, reflected across the keel for the opposite bank. */
  readonly x: number;
  /** Height of the shaft above the hull datum. */
  readonly y: number;
  /** Maximum outside radius, measured at the bell's retaining hoop. */
  readonly radius: number;
  /** Aft plane of the rolled exhaust lip. */
  readonly end: number;
}

const halfBank: readonly Drive[] = [
  { x: 49, y: -21, radius: 26.5, end: -500 },
  { x: 107, y: -4, radius: 25, end: -443 },
  { x: 40, y: 23, radius: 10.75, end: -451 },
  { x: 85, y: 24, radius: 9, end: -396 },
];

/** The same eight shaft axes and lip planes feed the drawing and the picking proxies. */
export const drives: readonly Drive[] = halfBank.flatMap((d) => [d, { ...d, x: -d.x }]);

/** Stable draw/support ownership follows authored shaft order, not PBR batching. */
export const driveParts = [
  "starboardMainDrive",
  "portMainDrive",
  "starboardOuterDrive",
  "portOuterDrive",
  "starboardInboardAux",
  "portInboardAux",
  "starboardOuterAux",
  "portOuterAux",
] as const;

/** All sockets extend four units into the rear bulkhead so flange tessellation cannot open a seam. */
const seat = -351;
const tau = Math.PI * 2;
type Ray = readonly [x: number, y: number];
type Course = readonly [travel: number, radius: number, finish: Paint, lastLevel: number];

// Travel runs from the bulkhead to the lip. Short steps model the coupling bands
// on each side of the narrow waist and the heavy hoop holding the dark bell petals.
// Coarser outlines connect existing profile stations so the lip stays on its plane.
const casing: readonly Course[] = [
  [0, 0.59, "slate", 2],
  [0.038, 0.87, "steel", 0],
  [0.082, 0.87, "slate", 1],
  [0.114, 0.73, "trench", 2],
  [0.14, 0.686, "steel", 0],
  [0.239, 0.701, "slate", 0],
  [0.253, 0.786, "steel", 0],
  [0.267, 0.786, "trench", 0],
  [0.28, 0.699, "steel", 0],
  [0.37, 0.704, "slate", 1],
  [0.396, 0.75, "steel", 0],
  [0.426, 0.75, "slate", 0],
  [0.445, 0.645, "trench", 2],
  [0.474, 0.645, "carbon", 0],
  [0.493, 0.705, "steel", 0],
  [0.52, 0.705, "trench", 1],
  [0.55, 0.815, "slate", 2],
  [0.578, 0.84, "trench", 0],
  [0.591, 0.91, "steel", 1],
  [0.62, 0.91, "trench", 0],
  [0.631, 0.85, "steel", 1],
  [0.676, 0.904, "slate", 0],
  [0.704, 1, "slate", 2],
  [0.725, 1, "steel", 0],
  [0.754, 1, "carbon", 1],
  [0.767, 0.945, "steel", 1],
  [0.956, 0.905, "slate", 2],
  [0.975, 0.885, "carbon", 0],
  [1, 0.863, "steel", 2],
];

/** @param theta - Angle in radians about the drive axis. @returns Unit radial direction. */
function radial(theta: number): Ray {
  return [Math.cos(theta), Math.sin(theta)];
}

/** @param d - Shaft frame. @param ray - Unit radial direction. @param r - Radius in shaft radii.
 * @param z - Absolute axial drawing coordinate. @returns A point on the circular section.
 */
function point(d: Drive, ray: Ray, r: number, z: number): Vec3 {
  return [d.x + d.radius * r * ray[0], d.y + d.radius * r * ray[1], z];
}

/** Stamp a raised longitudinal rib onto a tapered casing. The crest ends short of
 * both roots to give its end caps a real ramp and catch grazing light.
 * @param m - Target skin. @param d - Shaft frame. @param angle - Radial centre in radians.
 * @param arc - Half-angle of the rib. @param start - Root travel and radius at the forward end.
 * @param end - Root travel and radius at the aft end. @param height - Crest height in shaft radii.
 * @param paint - Exposed crest metal.
 */
function rib(
  m: Skin,
  d: Drive,
  angle: number,
  arc: number,
  start: Ray,
  end: Ray,
  height: number,
  paint: Paint,
): void {
  const l = radial(angle - arc),
    r = radial(angle + arc),
    normal = radial(angle);
  const z0 = seat + (d.end - seat) * start[0],
    z1 = seat + (d.end - seat) * end[0];
  const bevel = Math.min((z0 - z1) / 5, d.radius * 0.14);
  const a = point(d, l, start[1], z0),
    b = point(d, r, start[1], z0);
  const c = point(d, r, end[1], z1),
    e = point(d, l, end[1], z1);
  const h = point(d, l, start[1] + height, z0 - bevel),
    i = point(d, r, start[1] + height, z0 - bevel);
  const j = point(d, r, end[1] + height, z1 + bevel),
    k = point(d, l, end[1] + height, z1 + bevel);
  m.face(paint, [normal[0], normal[1], 0], h, i, j, k);
  m.face("trench", [l[1], -l[0], 0], a, e, k, h);
  m.face("trench", [-r[1], r[0], 0], b, i, j, c);
  m.face("steel", bow, a, b, i, h);
  m.face("steel", aft, e, c, j, k);
}

/** Sweep a single shaft and its iris. The bore folds back inside the bell by a
 * fraction of its radius, so the inner and outer drives share an apparent lip depth.
 * @param m - Target skin. @param d - Common drawing and proxy dimensions.
 */
function nozzle(m: Skin, d: Drive): void {
  const main = d.radius > 20;
  const quality = Math.min(2, m.level + (main ? 0 : 1));
  const courses = casing.filter((station) => station[3] >= quality);
  const count = m.level === 0 ? (main ? 24 : 16) : m.level === 1 ? (main ? 16 : 10) : main ? 12 : 8;
  const step = tau / count;
  for (let i = 0; i < count; i++) {
    const angle = (i + 0.5) * step;
    const l = radial(i * step),
      r = radial(((i + 1) % count) * step),
      ray = radial(angle);
    // Retain bilateral finish and rib placement even on an axial shot.
    const sector = d.x > 0 ? i : (count + count / 2 - i - 1) % count;
    let back = seat,
      lastRadius = 0.59;
    let left = point(d, l, lastRadius, back),
      right = point(d, r, lastRadius, back);
    for (const [t, radius, paint] of courses) {
      if (t === 0) continue;
      const z = seat + (d.end - seat) * t;
      const nextL = point(d, l, radius, z),
        nextR = point(d, r, radius, z);
      const dz = back - z;
      // The meridian derivative tilts the normal forward on expanding flanges and aft on contractions.
      const normal: Vec3 = [dz * ray[0], dz * ray[1], (radius - lastRadius) * d.radius];
      const metal =
        paint === "slate" && sector % 5 === 0 && dz > d.radius * 0.35 ? "trench" : paint;
      m.face(metal, normal, left, right, nextR, nextL);
      left = nextL;
      right = nextR;
      lastRadius = radius;
      back = z;
    }

    const lipL = point(d, l, 0.79, d.end),
      lipR = point(d, r, 0.79, d.end);
    const irisZ = d.end + d.radius * 0.17;
    const irisL = point(d, l, 0.67, irisZ),
      irisR = point(d, r, 0.67, irisZ);
    m.face("trench", aft, left, right, lipR, lipL);
    m.face("ion", aft, lipL, lipR, irisR, irisL);
    const hub: Vec3 = [d.x, d.y, d.end + d.radius * 0.1];
    if (m.level === 0) {
      const ringZ = d.end + d.radius * 0.14;
      const ringL = point(d, l, 0.522, ringZ),
        ringR = point(d, r, 0.522, ringZ);
      const hubL = point(d, l, 0.493, ringZ),
        hubR = point(d, r, 0.493, ringZ);
      m.face("core", aft, irisL, irisR, ringR, ringL);
      m.face(sector % 4 < 2 ? "steel" : "ion", aft, ringL, ringR, hubR, hubL);
      m.face("core", aft, hubL, hubR, hub);
    } else {
      m.face("core", aft, irisL, irisR, hub);
    }
    if (m.level === 0 && sector % 2 === 0) {
      // Alternating tabs reach the inner emitter ring. Their taper leaves the white centre open.
      const first = radial(angle - step * 0.23),
        second = radial(angle + step * 0.23);
      const tip = sector % 4 === 0 ? 0.53 : 0.63;
      m.face(
        "trench",
        aft,
        point(d, first, 0.808, d.end),
        point(d, second, 0.808, d.end),
        point(d, radial(angle + step * 0.09), tip, d.end + d.radius * 0.11),
        point(d, radial(angle - step * 0.09), tip, d.end + d.radius * 0.11),
      );
      rib(
        m,
        d,
        angle,
        step * 0.3,
        [0.14, 0.715],
        [0.385, 0.72],
        0.075,
        sector % 4 ? "steel" : "slate",
      );
      if (main) {
        rib(m, d, angle, step * 0.37, [0.769, 0.943], [0.966, 0.896], 0.052, "trench");
        rib(m, d, angle, step * 0.21, [0.793, 0.986], [0.85, 0.971], 0.012, "steel");
        if (sector % 4 === 0)
          rib(
            m,
            d,
            angle + step * 0.84,
            step * 0.18,
            [0.416, 0.732],
            [0.567, 0.826],
            0.063,
            "slate",
          );
      }
    } else if (m.level === 1 && main && sector % 4 === 0) {
      rib(m, d, angle, step * 0.34, [0.14, 0.716], [0.375, 0.708], 0.08, "steel");
    }
  }
}

const transom = section(-355);

/** @param x - Signed transverse position on the engine-room bulkhead.
 * @param side - Positive for crown, negative for keel. @returns Fitting height limit.
 * The mounted hardware follows the same roof and belly rakes as the sponsons.
 */
function wallHeight(x: number, side: number): number {
  const u = Math.max(transom[1], Math.min(transom[2] - trim(transom), Math.abs(x)));
  return plate(transom, u, side)[1] - side * 1.8;
}

/** Key the circular nozzle into an octagonal mounting casting. The lower corners
 * of the inboard flange flatten to clear the belly without flattening the bell.
 * @param m - Drive assembly. @param d - Shaft frame.
 */
function mountingFlange(m: Skin, d: Drive): void {
  const main = d.radius > 20;
  const radius = d.radius * (main ? 1.33 : 1.55);
  const width = Math.min(radius, 139 - Math.abs(d.x));
  const shoulder = main ? -358 : -357.4,
    nose = shoulder - (main ? 3.2 : 2);
  /** @param theta - Bearing about the shaft. @param s - Fraction of the outside casting.
   * @param z - Axial drawing coordinate. @returns A vertex on a nested flange contour.
   */
  const at = (theta: number, s: number, z: number): Vec3 => {
    const ray = radial(theta),
      edgeX = d.x + width * ray[0];
    const sign = ray[1] > 0 ? 1 : -1;
    const clearance = Math.min(radius, Math.abs(wallHeight(edgeX, sign) - d.y));
    return [d.x + width * s * ray[0], d.y + clearance * s * ray[1], z];
  };
  for (let i = 0; i < 8; i++) {
    const start = ((i + 0.5) * tau) / 8,
      end = ((i + 1.5) * tau) / 8,
      ray = radial((start + end) / 2);
    const normal: Vec3 = [ray[0], ray[1], 0];
    const a = at(start, 1, -354.4),
      b = at(end, 1, -354.4);
    const c = at(end, 0.96, shoulder),
      e = at(start, 0.96, shoulder);
    const h = at(start, 0.83, shoulder),
      j = at(end, 0.83, shoulder);
    const k = at(start, 0.78, nose),
      l = at(end, 0.78, nose);
    const p = at(start, 0.48, nose),
      q = at(end, 0.48, nose);
    m.face("trench", normal, a, b, c, e);
    if (m.level === 0) {
      m.face(i % 3 === 0 ? "slate" : "steel", aft, e, c, j, h);
      m.face("trench", normal, h, j, l, k);
      const boltZ = shoulder - 0.22;
      const t0 = start + (end - start) * 0.39,
        t1 = start + (end - start) * 0.57;
      m.face(
        "ash",
        aft,
        at(t0, 0.855, boltZ),
        at(t1, 0.855, boltZ),
        at(t1, 0.9, boltZ),
        at(t0, 0.9, boltZ),
      );
    } else {
      m.face("steel", aft, e, c, l, k);
    }
    m.face("steel", aft, k, l, q, p);
  }
}

/** Back the drives with stepped service doors and narrow transverse frames. The
 * open dark lengths between flanges expose pipe clamps and radiator slats.
 * @param m - Drive bank sharing the hull's terminal bulkhead.
 */
function bulkhead(m: Skin): void {
  const stations = [22, 46, 69, 86, 106, 125, 138];
  for (const side of [-1, 1]) {
    for (const [i, right] of stations.entries()) {
      const left = stations[i - 1];
      if (left === undefined) continue;
      const rows = m.level === 0 ? 3 : 1;
      /** @param u - Transverse panel fraction. @param v - Signed fraction of hull depth.
       * @param depth - Projection astern of the skin. @returns A bulkhead fitting corner.
       */
      const at = (u: number, v: number, depth: number): Vec3 => {
        const x = side * (left + (right - left) * u);
        return [x, Math.abs(v) * wallHeight(x, v < 0 ? -1 : 1), -355 - depth];
      };
      /** @param paint - Fitting metal. @param u - Left. @param r - Right. @param b - Bottom.
       * @param t - Top. @param depth - Distance behind the transom.
       */
      const panel = (
        paint: Paint,
        u: number,
        r: number,
        b: number,
        t: number,
        depth: number,
      ): void => {
        m.face(paint, aft, at(u, b, depth), at(r, b, depth), at(r, t, depth), at(u, t, depth));
      };
      for (let j = 0; j < rows; j++) {
        const low = -0.95 + (1.9 * j) / rows,
          high = low + 1.9 / rows;
        panel("trench", 0.04, 0.94, low, high - 0.04, 0.55);
        panel((i + j) % 3 === 0 ? "slate" : "steel", 0.12, 0.86, low + 0.055, high - 0.09, 0.9);
        if (m.level === 0) {
          panel("carbon", 0.18, 0.73, low + 0.12, low + 0.27, 1.13);
          for (let k = 0; k < 4; k++)
            panel("slate", 0.22 + k * 0.13, 0.255 + k * 0.13, low + 0.135, low + 0.257, 1.4);
        }
      }
      panel("slate", 0, 0.04, -0.96, 0.96, 1.32);
    }
  }
  for (const drive of drives) mountingFlange(m, drive);
}

/** Top and lower stations use separate axial coordinates to rake the armoured aft face. */
type Yoke = readonly [topZ: number, bottomZ: number, width: number, top: number, bottom: number];
const yokes: readonly Yoke[] = [
  [-342, -344, 30, 42, -8],
  [-361, -361, 27.5, 40, -9],
  [-381, -382, 25, 34, -12],
  [-404, -405, 23.5, 31.7, -13],
  [-447, -447, 22, 30, -13],
  [-463, -463, 21.2, 29, -12],
  [-476, -490, 19.5, 25, -12],
];

/** @param f - Axial station. @param x - Crosswise drawing offset. @param y - Height.
 * @returns A point on the raked plane, with depth interpolated between keel and roof.
 */
function framePoint(f: Yoke, x: number, y: number): Vec3 {
  return [x, y, f[1] + ((f[0] - f[1]) * (y - f[4])) / (f[3] - f[4])];
}

/** @param a - First point. @param b - Second point. @param t - Edge fraction.
 * @returns Point on the edge in drawing units.
 */
function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Divide a structural face into a visible seam and a raised fitted plate. Both
 * share their sampled edges with the next piece, including on the raked stern cover.
 * @param m - Target skin. @param paint - Plate finish. @param n - Outward unit normal.
 * @param a - Near left. @param b - Near right. @param c - Far right. @param d - Far left.
 */
function armour(m: Skin, paint: Paint, n: Vec3, a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
  if (m.level === 2) {
    m.face(paint, n, a, b, c, d);
    return;
  }
  const corners = [a, b, c, d] as const;
  const middle = mix(mix(a, c, 0.5), mix(b, d, 0.5), 0.5);
  const inset = corners.map((p): Vec3 => {
    // The removable stern lids have a broad frame around their twin inclined plates.
    const v = mix(p, middle, n === aft ? 0.145 : 0.052);
    return [v[0] + n[0] * 0.24, v[1] + n[1] * 0.24, v[2] + n[2] * 0.24];
  });
  const [h, i, j, k] = inset;
  if (!h || !i || !j || !k) throw new RangeError("Incomplete tail armour panel");
  const seam = n === aft ? "slate" : "dusk";
  m.face(seam, n, a, b, i, h);
  m.face(seam, n, b, c, j, i);
  m.face(seam, n, c, d, k, j);
  m.face(seam, n, d, a, h, k);
  m.face(paint, n, h, i, j, k);
}

/** Press a recessed louvre into an existing quadrilateral. The rim, bevel, floor
 * and individual overlapping slats replace that plate so the pocket has real depth.
 * @param m - Target assembly. @param paint - Sheet surrounding the opening.
 * @param n - Outward unit normal. @param a - First corner. @param b - End of the repeated slats.
 * @param c - Opposite corner. @param d - Last corner. @param count - Number of physical slats.
 * @param depth - Drawing distance recessed along the inward normal.
 */
function grille(
  m: Skin,
  paint: Paint,
  n: Vec3,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  count: number,
  depth: number,
): void {
  /** @param u - Fraction along the array. @param v - Fraction across the slats.
   * @param t - Normal lift in drawing units. @returns Point in the local ruled panel.
   */
  const at = (u: number, v: number, t: number): Vec3 => {
    const p = mix(mix(a, b, u), mix(d, c, u), v);
    return [p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t];
  };
  const h = at(0.08, 0.24, 0),
    i = at(0.92, 0.24, 0),
    j = at(0.92, 0.65, 0),
    k = at(0.08, 0.65, 0);
  m.face(paint, n, a, b, i, h);
  m.face(paint, n, b, c, j, i);
  m.face(paint, n, c, d, k, j);
  m.face(paint, n, d, a, h, k);
  const p = at(0.12, 0.28, -depth),
    q = at(0.88, 0.28, -depth);
  const r = at(0.88, 0.61, -depth),
    s = at(0.12, 0.61, -depth);
  m.face("steel", n, h, i, q, p);
  m.face("trench", n, i, j, r, q);
  m.face("slate", n, j, k, s, r);
  m.face("trench", n, k, h, p, s);
  m.face("carbon", n, p, q, r, s);
  for (let index = 0; index < count; index++) {
    const u = 0.12 + (0.76 * (index + 0.14)) / count,
      end = u + (0.76 * 0.43) / count;
    m.face(
      "slate",
      n,
      at(u, 0.28, -depth),
      at(end, 0.28, -depth * 0.38),
      at(end, 0.61, -depth * 0.38),
      at(u, 0.61, -depth),
    );
  }
}

/** @param z - Axial coordinate of a dorsal fitting. @returns Deck height for a fitting's foot. */
function roof(z: number): number {
  for (const [index, aftFrame] of yokes.entries()) {
    const fore = yokes[index - 1];
    if (fore && z <= fore[0] && z >= aftFrame[0])
      return fore[3] + ((aftFrame[3] - fore[3]) * (z - fore[0])) / (aftFrame[0] - fore[0]);
  }
  throw new RangeError("Tail fitting outside the armoured spine");
}

/** A low bevelled housing follows the deck slope at both feet. It gives equipment
 * on the long stern spine an attached base even where the top steps down.
 * @param m - Target skin. @param x - Crosswise centre. @param w - Half-width.
 * @param z0 - Aft edge. @param z1 - Forward edge. @param height - Rise above the deck.
 * @param paint - Cover metal.
 */
function housing(
  m: Skin,
  x: number,
  w: number,
  z0: number,
  z1: number,
  height: number,
  paint: Paint,
): void {
  const y0 = roof(z0),
    y1 = roof(z1);
  const a: Vec3 = [x - w, y0, z0],
    b: Vec3 = [x + w, y0, z0];
  const c: Vec3 = [x + w, y1, z1],
    d: Vec3 = [x - w, y1, z1];
  const h: Vec3 = [x - w * 0.83, y0 + height, z0 + 1],
    i: Vec3 = [x + w * 0.83, y0 + height, z0 + 1];
  const j: Vec3 = [x + w * 0.83, y1 + height, z1 - 1],
    k: Vec3 = [x - w * 0.83, y1 + height, z1 - 1];
  if (m.level === 0 && w > 6) {
    grille(m, paint, up, h, k, j, i, Math.ceil((z1 - z0) / 3.2), Math.min(height / 2, 1.4));
  } else {
    m.face(paint, up, h, i, j, k);
  }
  m.face("slate", aft, a, b, i, h);
  m.face("dusk", bow, c, d, k, j);
  m.face("ash", [-1, 0.2, 0], a, d, k, h);
  m.face("ash", [1, 0.2, 0], b, c, j, i);
}

/** Join the transom to the raked centreline boom between the long inboard nozzles.
 * @param m - Target drive-bank skin.
 */
function tail(m: Skin): void {
  const frames = m.level === 2 ? yokes.filter((_, i) => i % 2 === 0) : yokes;
  for (const side of [-1, 1]) {
    const sideNormal: Vec3 = [side, 0, 0];
    let previous: readonly Vec3[] = [];
    for (const [index, f] of frames.entries()) {
      const w = side * f[2],
        top = f[3],
        floor = f[4];
      const a = framePoint(f, 0, top),
        b = framePoint(f, w * 0.82, top);
      const c = framePoint(f, w, top - 4.5),
        d = framePoint(f, w, floor + 4.5);
      const e = framePoint(f, w * 0.81, floor),
        g = framePoint(f, 0, floor);
      const [oldA, oldB, oldC, oldD, oldE, oldG] = previous;
      if (oldA && oldB && oldC && oldD && oldE && oldG) {
        const topFinish = index % 3 === 0 ? "pale" : "shell";
        armour(m, topFinish, up, oldA, oldB, b, a);
        m.face("pale", [side, 1, 0], oldB, oldC, c, b);
        if (m.level < 2 && (index === 3 || index === 4)) {
          const count = Math.ceil((oldC[2] - c[2]) / (m.level === 0 ? 4.3 : 9));
          grille(m, "ash", sideNormal, oldC, c, d, oldD, count, 3);
        } else {
          armour(m, index % 3 === 1 ? "dusk" : "ash", sideNormal, oldC, oldD, d, c);
        }
        m.face("slate", [side, -1, 0], oldD, oldE, e, d);
        m.face("dusk", down, oldE, oldG, g, e);
      }
      if (index === frames.length - 1) {
        const high = framePoint(f, 0, c[1]),
          low = framePoint(f, 0, d[1]);
        m.face("ash", aft, a, b, c, high);
        armour(m, "pale", aft, high, c, d, low);
        m.face("dusk", aft, low, d, e, g);
      }
      previous = [a, b, c, d, e, g];
    }
  }
  if (m.level < 2) {
    housing(m, 0, 14, -378, -347, 4.3, "pale");
    housing(m, 0, 11.8, -399, -380, 4, "ash");
    housing(m, 0, 7.4, -429, -403, 2.7, "shell");
    if (m.level === 0) housing(m, 0, 4.5, -466, -449, 1.2, "ash");
    for (const side of [-1, 1]) {
      housing(m, side * 12.7, 2.1, -446, -404, 1.45, "ash");
      housing(m, side * 9.2, 2, -472, -450, 1.2, "dusk");
      if (m.level === 0)
        for (let i = 0; i < 5; i++)
          housing(m, side * 17.8, 1.6, -380 + i * 4.8, -377 + i * 4.8, 1.45, "steel");
    }
  }
}

/** @param m - Complete engine assembly in drawing coordinates. Draw all eight
 * connected shafts and their armoured spine at the selected representation only.
 * @param own - Models-only surface binding. A yoke has its own physical
 * connection to the transom; it is neither a nozzle nor a fascia over one.
 * The archived World writer deliberately keeps its original single owner.
 */
export function inspectionEngineBank(
  m: Skin,
  own?: (part: (typeof driveParts)[number] | "sternYoke") => void,
): void {
  if (m.level < 2) bulkhead(m);
  for (const [i, drive] of drives.entries()) {
    const part = driveParts[i];
    if (!part) throw new RangeError("Missing drive owner");
    own?.(part);
    nozzle(m, drive);
  }
  own?.("sternYoke");
  tail(m);
}

/** Original signed provider entry point: no inspection surface bindings. */
export function engineBank(m: Skin): void {
  inspectionEngineBank(m);
}
