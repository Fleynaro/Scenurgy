import type { Vec3 } from "@scenurgy/contracts";
import { bow } from "../cruiser/mesh";
import { centre, deck, hub, surface } from "./profile";
import { Plate, well } from "./prow-plates";
import { sample } from "./skin";
import type { Skin } from "./skin";

// The unswept inner lip establishes the cargo gap. The outer lip only starts
// sweeping once the fork is well inside the disc. Units use the 1000-unit profile.
const gap = 44,
  tip = 500,
  shoulder = 95,
  slope = 194 / (tip - shoulder);
/** @param z - Fore station. @returns Outboard boundary of the armour. */
const edge = (z: number): number => Math.min(284, 90 + (tip - z) * slope);
/** @param z - Fore station. @returns Height of one skin above the common midplane. */
const depth = (z: number): number => 14 + (6 * (tip - z)) / (tip - 35);

/** Seat the four openings in both faces of one arm without a spanning back plate.
 * @param s - Top or bottom surface. @param side - Reflected arm identity.
 * @param seed - Independent grain for secondary scoring and worn paint. */
function armour(s: Plate, side: number, seed: number): void {
  const { m, normal, point: p } = s;
  const bays = [
    [154, 251],
    [106, 342],
  ] as const;
  let cursor = shoulder;
  s.patch("dusk", gap, 284, 35, shoulder);
  for (const [x, z] of bays) {
    const a = z - 29,
      b = z + 29,
      r = x + 29;
    m.face("shell", normal, p(gap, cursor), p(edge(cursor), cursor), p(edge(a), a), p(gap, a));
    s.patch("shell", gap, x - 29, a, b);
    m.face("dusk", normal, p(r, a), p(edge(a), a), p(edge(b), b), p(r, b));
    well(s, x, z, side > 0 ? "open" : z === 251 ? "along" : "across");
    cursor = b;
  }
  m.face("shell", normal, p(gap, cursor), p(edge(cursor), cursor), p(edge(tip), tip), p(gap, tip));

  // The inner runner retains its service stripe and parallel rails in distant views.
  s.patch("slate", 49, 72, 221, 482, 0.38);
  s.patch("steel", 53, 57, 222, 481, 0.78);
  s.patch("steel", 64, 67, 222, 481, 0.78);
  s.patch("dusk", edge(154) - 12, edge(154) - 1, 154, 495, 0.32, -341 * slope);
  s.patch("steel", edge(154) - 13, edge(154) - 11, 154, 480, 0.6, -326 * slope);
  if (side > 0) {
    s.patch("stripe", 53, 104, 210, 277, 0.53);
    s.patch("faded", 72, 104, 259, 277, 0.76);
    s.patch("stripe", 78, 82, 449, 454, 0.91);
  }
  if (m.level === 2) return;
  for (const x of [54, 65]) {
    s.pad("slate", x - 1.7, x + 1.7, 221, 478, 2.2, 0.42);
    s.patch("ash", x - 0.7, x + 0.4, 225, 477, 2.8);
    for (const z of [272, 343, 413, 473]) s.patch("ash", x - 2.5, x + 2.5, z, z + 2.1, 3);
  }
  // The pale armour breaks across the centre of the two pits. The cut ends
  // follow the diagonal outer seam rather than continuing through a recess.
  for (const [a, b, z] of [
    [74, 128, 251],
    [180, edge(251) - 12, 251],
    [73, 81, 342],
    [130, edge(342) - 12, 342],
    [73, edge(422) - 12, 422],
    [73, edge(466) - 12, 466],
  ] as const)
    s.patch("slate", a, b, z, z + 1, 0.92);
  s.patch("ash", 103, 105, 185, 317, 0.89);
  s.patch("slate", 154, 155.4, 275, 321, 0.74, -30);
  s.patch("ash", 109, 111, 366, 418, 0.75, -31);
  s.patch("dusk", 81, 102, 374, 414, 0.45, -6);
  s.patch("pale", 97, 120, 382, 412, 0.5, -12);
  s.patch("dusk", 78, 99, 425, 465, 0.5, -11);
  s.patch("ash", 176, 187, 285, 315, 0.61, -30 * slope);
  s.patch("slate", 100, 102, 210, 314, 0.85);
  s.pad("dusk", 47, 72, 474, 496, 2.9);
  s.pad("ash", 65, 79, 475, 486, 3.4);
  s.patch("steel", 49, 73, 487, 489, 3.16);
  s.pad("ash", 119, 124, 280, 314, 1.6);
  if (m.level !== 0) return;
  // Faint scorches run aft from a joint. Their addressing is independent of
  // plate omissions and of which way round the two halves were emitted.
  for (let i = 0; i < 26; i++) {
    const t = sample(seed, i);
    if (100 * sample(seed, 50 + i) >= m.params.panelDensity) continue;
    const z = i < 13 ? 438 + 26 * t : 289 + 24 * t,
      x = 77 + (edge(z) - 96) * sample(seed, 100 + i);
    const length = 5 + 19 * sample(seed, 150 + i);
    m.face(
      i % 4 ? "dusk" : "ash",
      normal,
      p(x, z, 0.97),
      p(x + 1 + t * 2, z, 0.97),
      p(x + 2, z - length, 0.97),
    );
  }
  for (let i = 0; i < 24; i++) {
    const z = 175 + i * 13,
      x = edge(z) - 9;
    s.patch("ash", x, x + 3, z, z + 1.4, 0.65);
    if (i % 3 === 0) s.patch("steel", x - 4, x + 8, z - 2, z - 1.1, 0.89);
  }
  if (side > 0) {
    for (let i = 0; i < 16; i++) {
      const x = 75 + sample(seed, 210 + i) * 26,
        z = 237 + sample(seed, 250 + i) * 38;
      s.patch(
        i % 3 ? "faded" : "dusk",
        x,
        x + 1 + sample(seed, 290 + i) * 3,
        z,
        z + 1.8,
        0.98 + i * 0.01,
      );
    }
  } else {
    s.pad("ash", 75, 79, 362, 408, 2);
    s.patch("steel", 76, 77, 364, 403, 2.16);
  }
  for (const x of [67, 73]) for (const z of [476, 481]) s.patch("steel", x, x + 2, z, z + 2, 3.61);
  s.patch("pale", 138, 158, 281, 298, 0.49, -13);
  s.patch("ash", 137, 139, 279, 303, 0.8, -17);
  s.patch("slate", 208, 211, 181, 220, 0.8, -21);
  s.patch("dusk", 199, 223, 183, 210, 0.58, -13);
}

/** Close each rolled lip against the sunken equipment wall and span its
 * underside. The side track is set back six units from the armour.
 * @param m - Fork assembly. @param sign - Inboard (-1) or outboard (+1).
 * @param seed - Independent distribution of projecting parts in each trench. */
function track(m: Skin, sign: number, seed: number): void {
  const x = sign > 0 ? edge : () => gap;
  const normal: Vec3 = [sign, 0, sign > 0 ? slope : 0];
  const wall = new Plate(m, normal, (y, z, h = 0) => [x(z) + sign * (h - 6), y, z]);
  for (const [z, f] of [
    [35, shoulder],
    [shoulder, 496],
  ] as const) {
    const l = depth(z) - 2.6,
      r = depth(f) - 2.6;
    const p = wall.point;
    m.face("carbon", normal, p(-l, z), p(-r, f), p(r, f), p(l, z));
    for (const k of [-1, 1]) {
      m.face(
        "ash",
        normal,
        p(k * depth(z), z, 6),
        p(k * depth(f), f, 6),
        p(k * r, f, 6),
        p(k * l, z, 6),
      );
      m.face("steel", [0, -k, 0], p(k * l, z, 6), p(k * r, f, 6), p(k * r, f), p(k * l, z));
    }
  }
  if (m.level === 2) return;
  const n = m.level ? 8 : 15;
  for (let i = 0; i < n; i++) {
    const z = 168 + (i * 325) / n,
      f = 168 + ((i + 1) * 325) / n;
    const y = sample(seed, 350 + i) * 7 - 3.5;
    wall.pad("steel", -6 + y, 5 + y, z + 1, f - 2, 2.3);
    wall.patch("trench", y - 4, y + 1, z + 4, f - 5, 2.58);
    wall.patch("slate", -11, 10, z, z + 1.8, 2.7);
    if (m.level === 1) continue;
    wall.pad("slate", -10.4, 10.4, z, z + 2.2, 4);
    wall.pad("trench", y + 0.8, y + 3.8, z + 5, f - 4, 1.2, 2.3, "slate");
    wall.pad(i % 4 === 1 ? "ash" : "slate", -6 + y, 2 + y, z + 4, z + 10, 2.2, 2.3);
    wall.patch("steel", y - 4, y - 1, z + 5.4, z + 8.5, 4.8);
    wall.pad("slate", -9, -7, z + 2, f, 2.9);
    if (sample(seed, 390 + i) * 100 >= m.params.panelDensity) continue;
    wall.pad("steel", 6, 10, z + 2, z + 13, 2);
    for (let j = 0; j < 3; j++) wall.patch("trench", 6.6, 9.3, z + 3 + j * 3, z + 4 + j * 3, 2.2);
    wall.patch(i % 5 === 1 ? "faded" : "ash", y + 2, y + 3, z + 6, z + 9, 3.8);
  }
  wall.pad("slate", -6, -4.5, 178, 491, 1, 3.7);
  wall.pad("steel", 7, 8.5, 185, 478, 1, 3.6);
  // A projecting clamp breaks the very long outer silhouette on the reference.
  if (sign > 0) {
    wall.pad("ash", -16, 16, 271, 305, 10);
    wall.pad("dusk", -11, 11, 278, 298, 2, 10);
    wall.patch("steel", -6, 6, 280, 296, 12.3);
  }
}

/** @param m - Fork writer. Recess the grating between two overhanging tip plates. */
function endPlate(m: Skin): void {
  const s = new Plate(m, bow, (x, y, h = 0) => [x, y, 496 + h]);
  const h = depth(496) - 2.6;
  s.patch("carbon", 50, edge(496) - 6, -h, h);
  for (const k of [-1, 1]) {
    const p = (x: number, z: number, lip = 0): Vec3 => [x, k * (depth(z) - lip), z];
    const a = p(44, 496, 2.6),
      b = p(edge(496), 496, 2.6),
      c = p(90, 500, 2.6),
      d = p(44, 500, 2.6);
    m.face("steel", [0, -k, 0], a, b, c, d);
    m.face("ash", bow, c, d, p(44, 500), p(90, 500));
    m.face("dusk", [-1, 0, 0], a, d, p(44, 500), p(44, 496));
    m.face("dusk", [1, 0, 0], b, c, p(90, 500), p(edge(496), 496));
  }
  s.pad("slate", 50, 85, -10, 10, 2);
  s.patch("ash", 51, 84, -7, -1, 2.3);
  s.patch("dusk", 51, 84, 1, 7, 2.3);
  if (m.level === 2) return;
  for (let i = 0; i < 7; i++) {
    const x = 52 + i * 4.6;
    s.patch("steel", x, x + 2, -6, -3, 2.55);
    s.patch("steel", x, x + 1.4, 2, 6, 2.55);
  }
}

/** One complete jaw, including its ventral counterpart and both equipment walls.
 * @param m - Local writer that owns the X reflection. @param seed - Prepared variation.
 * @param side - Arm identity, used for wear and asymmetric inspection covers only. */
export function mandible(m: Skin, seed: number, side: number): void {
  for (const k of [-1, 1]) {
    const s = new Plate(m, [0, k, 0], (x, z, h = 0) => [x, k * (depth(z) + h), z]);
    armour(s, side, seed ^ (side * 1337) ^ (k * 157));
    track(m, k, seed ^ (side * 1733) ^ (k * 31));
  }
  endPlate(m);
}

// The outer walls flare towards the circular hull, but the flat crown keeps
// a constant pitch so the continuous conduits track it all the way to the nose.
/** @param z - Longitudinal station. @returns Half width at the base of the passage. */
const width = (z: number): number => 64 - (z + 30) / 18;
/** @param z - Longitudinal station. @returns Height of the passage crown. */
const roof = (z: number): number => deck(hub) + 12 - 0.145 * (z - centre - hub);

/** @param m - Centreline writer. @param k - Dorsal or ventral sign.
 * The floor bites into the conical hull on either side of the hub. It bends
 * at the rim so the section cantilevers above the open cargo gap. */
function passage(m: Skin, k: number): void {
  const side = (x: number, y: number, z: number): Vec3 => [x, k * y, z];
  const floor = (z: number): number =>
    z <= 250 ? surface(width(z), z) - 1 : surface(width(250), 250) - 1 - 0.085 * (z - 250);
  const panel = new Plate(m, [0, k, 0], (x, z, h = 0) => side(x, roof(z) + h, z));
  const a = -30,
    b = 330;
  m.face(
    "dusk",
    panel.normal,
    panel.point(-58, a),
    panel.point(58, a),
    panel.point(38, b),
    panel.point(-38, b),
  );
  for (const z of [a, b]) {
    const nose = z === b,
      axis: Vec3 = [0, 0, nose ? 1 : -1],
      w = width(z),
      h = roof(z),
      y = floor(z);
    m.face("slate", axis, side(-w, y, z), side(w, y, z), side(w, h - 6, z), side(-w, h - 6, z));
    m.face(
      "ash",
      axis,
      side(-w, h - 6, z),
      side(w, h - 6, z),
      side(w - 6, h, z),
      side(6 - w, h, z),
    );
  }
  const stations = m.level === 2 ? [a, 250, b] : [a, 38, 125, 195, 250, b];
  for (const [i, z] of stations.entries()) {
    const f = stations[i + 1];
    if (f === undefined) break;
    const y = floor(z),
      t = floor(f),
      l = width(z),
      r = width(f);
    m.face("trench", [0, -k, 0], side(-l, y, z), side(l, y, z), side(r, t, f), side(-r, t, f));
    for (const d of [-1, 1]) {
      const edge: Vec3 = [d, 0, 0],
        u = d * l,
        v = d * r;
      m.face(
        "steel",
        edge,
        side(u, y, z),
        side(v, t, f),
        side(v, roof(f) - 6, f),
        side(u, roof(z) - 6, z),
      );
      m.face(
        "ash",
        edge,
        side(u, roof(z) - 6, z),
        side(v, roof(f) - 6, f),
        panel.point(v - d * 6, f),
        panel.point(u - d * 6, z),
      );
    }
  }
  for (const d of [-1, 1]) {
    const wall = new Plate(m, [d, 0, 0], (height, z, h = 0) =>
      side(d * (width(z) + h), roof(z) + height, z),
    );
    wall.patch("trench", -13, -6, 47, 324, 0.3);
    const n = m.level === 2 ? 3 : m.level === 1 ? 9 : 18;
    for (let i = 0; i < n; i++) {
      const z = 64 + (i * 257) / n;
      wall.patch(i % 5 === 2 ? "ash" : "slate", -14, -6.5, z, z + 257 / n - 1, 0.63);
      if (m.level === 0) wall.pad("slate", -14, -6.5, z, z + 2, 1.4);
    }
  }
  crown(panel);
}

/** @param s - Centreline roof. Parallel pipe runs, transverse elbows and
 * inspection hatches bridge the break between saucer and fork. */
function crown(s: Plate): void {
  const { m } = s;
  s.patch("shell", -24, 24, -14, 324, 0.32);
  s.patch("ceramic", -8, 7, 3, 214, 0.54);
  s.patch("slate", -19, -9, 21, 219, 0.73);
  s.patch("slate", 7, 23, 25, 226, 0.73);
  for (const d of [-1, 1]) {
    const x = d * 26;
    s.patch("steel", x - 1.1, x + 1.1, -8, 328, 0.8, -d * 3);
    s.patch("pale", d * 28, d * 39, 85, 241, 0.56, -d * 2);
    s.patch("ash", d * 39, d * 45, 5, 206, 0.78, -d * 6);
  }
  for (const x of [-16, -10, 10, 16, 21]) {
    if (m.level === 2) s.patch("steel", x - 1.4, x + 1.4, 27, 222, 0.91);
    else
      s.pad("steel", x - 1.5, x + 1.5, 22 + Math.abs(x) * 0.33, 219 + x * 0.32, 3, 0.35, "slate");
  }
  for (let i = 0; i < 4; i++) {
    const z = 32 + i * 44;
    s.patch("stripe", -3, 2, z, z + 2, 1);
    if (m.level === 2) continue;
    s.pad("slate", -5, -2, z + 11, z + 24, 1.9, 0.53);
    s.pad("steel", -4, 12, z + 22, z + 25, 2.4, 0.63);
    if (m.level === 0) {
      s.pad("ash", -19, -8, z + 29, z + 32, 1.8, 2.5);
      s.pad("ash", 8, 24, z + 29, z + 32, 1.8, 2.5);
      s.patch("trench", -21, 22, z + 34, z + 35, 1.1);
    }
  }
  s.patch("steel", -22, 22, 271, 275, 0.83);
  s.patch("slate", -22, 23, 319, 322, 0.87);
  s.patch("stripe", -5, 5, 323, 326, 0.94);
  if (m.level === 2) return;
  for (const z of [-14, 46, 91, 137, 184, 228, 272]) {
    const w = width(z) - 8;
    s.patch("steel", -w, w, z, z + 1.1, 0.75);
  }
  for (const d of [-1, 1]) {
    const x = d * 37;
    s.pad("ash", x - 8, x + 8, 1, 72, 3.1);
    s.pad("pale", x - 7, x + 7, 74, 135, 2.2);
    s.pad("dusk", x - 6, x + 6, 146, 241, 3.7);
    s.patch("slate", x - 4, x + 4, 157, 218, 3.95);
    s.patch("pale", x - 3, x + 3, 161, 209, 4.1);
    if (m.level === 0) {
      s.pad("slate", x - 6, x + 6, 0, 9, 3.6);
      s.pad("dusk", x - 5, x + 5, 11, 23, 1.7, 3);
      s.pad("slate", x - 2, x + 1, 29, 121, 2.1, 2.9);
      s.pad("steel", x - 4, x + 4, 222, 238, 2.7, 3.4);
      for (let i = 0; i < 6; i++) s.patch("ash", x - 3, x + 3, 223 + i * 2.4, 224 + i * 2.4, 6.35);
    }
  }
  s.pad("slate", -19, 17, -13, -4, 4);
  s.pad("ash", -8, 7, -20, 2, 5);
  s.pad("ash", -6, 7, 224, 240, 4);
  s.pad("slate", -9, 9, 252, 270, 2);
  s.pad("dusk", -6, 6, 255, 267, 1.8, 2);
  s.pad("ash", 1, 21, 275, 283, 2.5);
  s.pad("slate", -8, 9, 301, 311, 2.3);
  if (m.level !== 0) return;
  s.pad("steel", -17, 5, 211, 214, 3, 0.5);
  s.pad("slate", -17, -14, 202, 213, 1.8, 2.7);
  s.pad("steel", 18, 21, 275, 297, 1.8, 0.71);
  s.pad("steel", -5, 21, 295, 298, 1.8, 0.71);
  s.pad("ash", -12, -9, 280, 314, 2.2, 0.4);
  s.pad("slate", 2, 7, 241, 247, 1.7, 0.4);
  s.patch("gold", -2, 3, 306, 308, 2.52);
  for (const z of [16, 66, 127, 179, 257, 294]) {
    s.patch("slate", -22, -19, z, z + 3, 1.4);
    s.patch("ash", 17, 20, z + 9, z + 11, 1.4);
  }
}

/** @param m - Full-width hull writer. The two projecting corridors have
 * independent exposed floors, leaving the centre of the cargo slot open. */
export function spine(m: Skin): void {
  for (const k of [-1, 1]) passage(m, k);
}
