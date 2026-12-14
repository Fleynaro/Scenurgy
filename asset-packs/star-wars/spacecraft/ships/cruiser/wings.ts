import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "./materials";
import { aft, bow, down, inside, out, up } from "./mesh";
import type { Plating } from "./mesh";

/** Design stations about +Z. Each forms a sloping roof and inverted chine separated
 * by a recessed service belt. The kink around the aft shoulder is a cut in the silhouette.
 */
type Station = readonly [z: number, root: number, tip: number, crown: number];
export const stations: readonly Station[] = [
  [-445, 163, 201, 22],
  [-400, 92, 263, 32],
  [-330, 59, 265, 39],
  [-246, 54, 236, 38],
  [-213, 54, 195, 36],
  [-158, 54, 181, 34],
  [-139, 54, 211, 33],
  [-61, 54, 187, 31],
  [85, 54, 146, 31],
  [211, 54, 113, 30],
  [276, 32, 97, 28],
  [380, 23, 78, 23],
  [468, 19, 56, 17],
  // The forward light lenses add 0.15 m to the steel tip at reference length.
  [499.85, 23, 42, 14],
];

/** @param a - Start scalar. @param b - End scalar. @param t - Interval coordinate. @returns Linear interpolation. */
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** @param a - Aft edge. @param b - Forward edge. @param t - Longitudinal fraction. @returns Exact intermediate station. */
export function between(a: Station, b: Station, t: number): Station {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)];
}

/** @param seed - Recipe key. @param address - Local site independent of job, side and LOD.
 * @returns A deterministic unit sample. Independent addressing keeps the same weathering on retained plates.
 */
function sample(seed: number, address: number): number {
  let h = Math.imul(seed ^ address, 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** @param s - Section at this longitudinal location. @param u - Across the sloped armour, from ridge to edge.
 * @param sign - Positive above, negative below. @param lift - Offset away from the base skin.
 * @returns A point on the station, including the asymmetric depth of the underside.
 */
function skin([z, l, r, h]: Station, u: number, sign: number, lift = 0): Vec3 {
  return [mix(l + 3, r - 4, u), sign * (mix(h * (sign > 0 ? 1 : 0.84), 10, u) + lift), z];
}

/** @param m - Target wing. @param a - Aft seam. @param b - Forward seam.
 * @param side - Vertical half. @param key - Address of this strip. @param seed - Prepared sample key.
 * The bands are part of the shell. Small raised replacement panels have real returns;
 * painted identification bars share the same slope and cannot float off the deck.
 */
function armour(m: Plating, a: Station, b: Station, side: number, key: number, seed: number): void {
  const axis = side > 0 ? up : down;
  const span = b[0] - a[0];
  const rows = m.level === 2 ? 1 : Math.ceil(span / (m.level === 1 ? 75 : 24));
  const bands =
    m.level === 2
      ? [0, 0.15, 0.31, 0.345, 0.93, 1]
      : m.level === 1
        ? [0, 0.12, 0.15, 0.31, 0.345, 0.62, 0.93, 1]
        : [0, 0.12, 0.15, 0.31, 0.345, 0.52, 0.69, 0.83, 0.93, 1];
  for (let row = 0; row < rows; row++) {
    // Stagger the transverse joints between adjacent bands. Consecutive panels
    // on one band must ask for exactly the same coordinate at their common seam.
    for (const [i, u] of bands.entries()) {
      const v = bands[i + 1];
      if (v === undefined) break;
      const id = key * 10000 + row * 100 + i * 4;
      /** @param j - Joint ordinal. @returns A strictly ordered station within the band. */
      const seam = (j: number) =>
        between(
          a,
          b,
          (j +
            (j === 0 || j === rows
              ? 0
              : (sample(seed, key * 10000 + j * 100 + i * 4 + 3) - 0.5) * 0.65)) /
            rows,
        );
      const start = seam(row),
        end = seam(row + 1);
      const z = (start[0] + end[0]) / 2;
      const noise = sample(seed, id);
      // A continuous narrow pennant and two transverse cuffs survive the
      // removal of individual armour plates at fleet distances.
      const cuff = (a[0] === 380 || a[0] === -400) && u >= 0.345 && u < 0.92;
      const ribbon = u >= 0.14 && u < 0.31 && z < 468 && z > -330;
      const paint: Paint =
        cuff || ribbon
          ? "stripe"
          : u >= 0.92
            ? "ceramic"
            : u === 0
              ? "ash"
              : u === 0.12
                ? "trench"
                : noise < 0.13
                  ? "ash"
                  : noise > 0.87
                    ? "ceramic"
                    : "shell";
      const p = skin(start, u, side),
        q = skin(start, v, side),
        r = skin(end, v, side),
        s = skin(end, u, side);
      if (m.level === 2 || v - u < 0.05 || sample(seed, id + 1) * 100 >= m.params.panelDensity) {
        m.face(paint, axis, p, q, r, s);
        continue;
      }
      const top = sample(seed, id + 2);
      const elevation = 0.48 + top * 1.36;
      const left = u + 0.035 * (v - u),
        right = v - 0.035 * (v - u);
      const back = between(start, end, 0.032),
        front = between(start, end, 0.962);
      const p0 = skin(back, left, side, elevation),
        p1 = skin(back, right, side, elevation);
      const p2 = skin(front, right, side, elevation),
        p3 = skin(front, left, side, elevation);
      // The four genuine returns meet the neighbouring panels directly.
      // No redundant, hidden fifth quad is needed under the plate.
      const shade: Paint =
        paint === "stripe" ? "stripe" : top < 0.11 ? "ash" : top > 0.85 ? "ceramic" : paint;
      m.face(shade, axis, p0, p1, p2, p3);
      m.face("steel", aft, p0, p1, q, p);
      m.face("ash", out, p1, p2, r, q);
      m.face("steel", bow, p2, p3, s, r);
      m.face("ash", inside, p3, p0, p, s);
      if (m.level !== 0 || (right - left) * (start[2] - start[1]) < 9) continue;
      if (top > 0.14) {
        // Offset service hatches with stepped inset seam and paired catches.
        if (top < 0.49 || top > 0.8 || shade === "stripe") continue;
        /** @param x - Across panel. @param t - Along panel. @param lift - Finish offset above plating.
         * @returns Barycentric point on the actual indexed facet, retaining the diagonal at the crease.
         */
        function mark(x: number, t: number, lift: number): Vec3 {
          const corner = t > x ? p3 : p1;
          const a = 1 - Math.max(x, t),
            b = Math.abs(x - t),
            c = Math.min(x, t);
          return [
            a * p0[0] + b * corner[0] + c * p2[0],
            a * p0[1] + b * corner[1] + c * p2[1] + side * lift,
            a * p0[2] + b * corner[2] + c * p2[2],
          ];
        }
        m.face(
          "steel",
          axis,
          mark(0.14, 0.15, 0.12),
          mark(0.68, 0.15, 0.12),
          mark(0.68, 0.68, 0.12),
          mark(0.14, 0.68, 0.12),
        );
        m.face(
          "ash",
          axis,
          mark(0.18, 0.19, 0.24),
          mark(0.64, 0.19, 0.24),
          mark(0.64, 0.64, 0.24),
          mark(0.18, 0.64, 0.24),
        );
        m.face(
          "ceramic",
          axis,
          mark(0.73, 0.16, 0.1),
          mark(0.83, 0.16, 0.1),
          mark(0.83, 0.42, 0.1),
          mark(0.73, 0.42, 0.1),
        );
        continue;
      }
      // Recessed thermal grille inserts, spaced along the local tangent.
      for (let bar = 0; bar < 5; bar++) {
        const low = between(back, front, 0.15 + bar * 0.14),
          high = between(back, front, 0.23 + bar * 0.14);
        const l = mix(left, right, 0.18),
          h = mix(left, right, 0.82);
        m.face(
          "trench",
          axis,
          skin(low, l, side, elevation + 0.16),
          skin(low, h, side, elevation + 0.16),
          skin(high, h, side, elevation + 0.16),
          skin(high, l, side, elevation + 0.16),
        );
      }
    }
  }
}

/** @param s - Drawing station. @returns Clockwise outline as seen in the bow view, starting at the inner roof. */
function section(s: Station): Vec3[] {
  const [z, l, r, h] = s;
  return [
    skin(s, 0, 1),
    skin(s, 1, 1),
    [r, 7.5, z],
    [r, 5.5, z],
    [r - 4, 5.5, z],
    [r - 4, -5.5, z],
    [r, -5.5, z],
    [r, -7.5, z],
    skin(s, 1, -1),
    skin(s, 0, -1),
    [l, -h * 0.46, z],
    [l, h * 0.56, z],
  ];
}

/** @param m - Wing draw. @param s - Terminal station. @param axis - Outward end normal.
 * Caps use convex bands because a single fan would span the inset service trench.
 */
function close(m: Plating, s: Station, axis: Vec3): void {
  const [z, l, r, h] = s;
  const ring = section(s);
  const centre: Vec3 = [(l + r - 4) / 2, 0, z];
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length];
    if (!b || (i >= 2 && i <= 6)) continue;
    m.face(i === 10 ? "steel" : "ash", axis, a, b, centre);
  }
  const upper: Vec3 = [r - 4, 7.5, z],
    lower: Vec3 = [r - 4, -7.5, z];
  m.face("trench", axis, upper, lower, centre);
  for (const sign of [-1, 1]) {
    const e: Vec3 = [r - 4, sign * 7.5, z],
      f: Vec3 = [r, sign * 7.5, z];
    m.face("ash", axis, e, f, centre);
    m.face("shell", axis, e, f, [r, sign * 5.5, z], [r - 4, sign * 5.5, z]);
  }
  const x = l + 0.35 * (r - l - 4);
  // The lens frame extrudes to the navigation light instead of leaving a
  // disconnected sheet a fraction of a metre beyond the terminal bulkhead.
  const faceZ = z + axis[2] * 0.15;
  for (const y of [-1, 1])
    m.face("steel", [0, y, 0], [x, y, z], [r - 6, y, z], [r - 6, y, faceZ], [x, y, faceZ]);
  for (const k of [x, r - 6])
    m.face("steel", k === x ? inside : out, [k, -1, z], [k, 1, z], [k, 1, faceZ], [k, -1, faceZ]);
  m.face(
    "window",
    axis,
    [x, -1, z + axis[2] * 0.15],
    [r - 6, -1, z + axis[2] * 0.15],
    [r - 6, 1, z + axis[2] * 0.15],
    [x, 1, z + axis[2] * 0.15],
  );
  if (h > 18)
    m.face(
      "stripe",
      axis,
      [l + 3, 7, z + axis[2] * 0.15],
      [x, 7, z + axis[2] * 0.15],
      [x, 10, z + axis[2] * 0.15],
      [l + 3, 10, z + axis[2] * 0.15],
    );
}

/** @param m - Port or starboard drawing. @param seed - Immutable recipe variation.
 * Ruled cross-sections keep the chine and all maintenance strips coincident even at the waist.
 */
export function wing(m: Plating, seed: number): void {
  const bands: readonly [Paint, Vec3][] = [
    ["shell", up],
    ["ash", up],
    ["ceramic", out],
    ["steel", down],
    ["carbon", out],
    ["steel", up],
    ["ash", out],
    ["steel", down],
    ["shell", down],
    ["ash", down],
    ["trench", inside],
    ["shell", up],
  ];
  for (const [i, a] of stations.entries()) {
    const b = stations[i + 1];
    if (i === 0) close(m, a, aft);
    if (!b) {
      close(m, a, bow);
      break;
    }
    const start = section(a),
      end = section(b);
    for (const [j, [paint, axis]] of bands.entries()) {
      if (j === 0 || j === 8 || (j === 10 && a[0] >= 276 && m.level < 2)) continue;
      const k = (j + 1) % start.length,
        p = start[j],
        q = start[k],
        r = end[k],
        s = end[j];
      if (!p || !q || !r || !s) throw new Error("Incomplete chine");
      m.face(paint, axis, p, q, r, s);
    }
    armour(m, a, b, 1, i, seed);
    armour(m, a, b, -1, i + 32, seed);
    if (m.level === 2) continue;
    // Navigation strips and guide rails along the inside of the two forward booms.
    if (a[0] >= 276) {
      const cells = m.level === 0 ? Math.ceil((b[0] - a[0]) / 11) : 2;
      for (let j = 0; j < cells; j++) {
        const t = between(a, b, j / cells),
          u = between(a, b, (j + 0.79) / cells);
        // Cut the lights and rail directly into the inner wall. Offset sheets
        // here would make two spurious islands on a transverse hull section.
        const e = between(a, b, (j + 1) / cells);
        const point = (s: Station, y: number): Vec3 => [s[1], y, s[0]];
        m.face(
          "trench",
          inside,
          point(t, -t[3] * 0.46),
          point(e, -e[3] * 0.46),
          point(e, -4),
          point(t, -4),
        );
        m.face("steel", inside, point(t, -4), point(e, -4), point(e, -2), point(t, -2));
        m.face("trench", inside, point(t, -2), point(e, -2), point(e, 1), point(t, 1));
        m.face(
          j % 4 === 0 ? "signal" : "window",
          inside,
          point(t, 1),
          point(u, 1),
          point(u, 2.5),
          point(t, 2.5),
        );
        m.face("trench", inside, point(u, 1), point(e, 1), point(e, 2.5), point(u, 2.5));
        m.face(
          "trench",
          inside,
          point(t, 2.5),
          point(e, 2.5),
          point(e, e[3] * 0.56),
          point(t, t[3] * 0.56),
        );
      }
    }
    const count = Math.ceil((b[0] - a[0]) / (m.level === 0 ? 10 : 24));
    for (let j = 0; j < count; j++) {
      const start = between(a, b, j / count),
        end = between(a, b, (j + 1) / count);
      /** @param t - Along-strip location. @param y - Height. @param offset - Distance into the service recess. @returns Belt position. */
      const belt = (t: number, y: number, offset: number): Vec3 => [
        mix(start[2], end[2], t) - offset,
        y,
        mix(start[0], end[0], t),
      ];
      const rib = 1.2 + sample(seed, i * 1000 + j) * 1.7;
      m.face(
        "steel",
        out,
        belt(0, -5.5, rib),
        belt(0.33, -5.5, rib),
        belt(0.33, 5.5, rib),
        belt(0, 5.5, rib),
      );
      m.face(
        "ash",
        bow,
        belt(0.33, -5.5, rib),
        belt(0.33, -5.5, 4),
        belt(0.33, 5.5, 4),
        belt(0.33, 5.5, rib),
      );
      m.face(
        "trench",
        aft,
        belt(0, -5.5, rib),
        belt(0, -5.5, 4),
        belt(0, 5.5, 4),
        belt(0, 5.5, rib),
      );
      const lamp: Paint = j % 7 === 0 ? "signal" : j % 3 === 0 ? "steel" : "window";
      m.face(
        lamp,
        out,
        belt(0.44, 0, 3.7),
        belt(0.9, 0, 3.7),
        belt(0.9, 1.55, 3.7),
        belt(0.44, 1.55, 3.7),
      );
      if (m.level === 0)
        m.face(
          "ash",
          out,
          belt(0.42, -3, 3.6),
          belt(0.98, -3, 3.6),
          belt(0.98, -2, 3.6),
          belt(0.42, -2, 3.6),
        );
    }
  }
}
