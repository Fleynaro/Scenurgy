import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, inside, out, up } from "../cruiser/mesh";
import type { Paint, Skin } from "./skin";
import { pairedBridgeDatum } from "./mounts";
import { pairedFlankCollar, pairedVisorCollar } from "./pod-bridge";
import { joinPodRims, rimMix, roundedPodRim, visorNose, type PodRim } from "./pod-nose";

/** A ruled skin patch. The U and V axes follow its first and last edges. */
type Quad = readonly [Vec3, Vec3, Vec3, Vec3];
type Drawing = Pick<Skin, "level" | "face">;

/** @param m - Drawing destination. @param side - Which half of the island to fabricate.
 * All stations meet the same hull deck at Y=44. Stretching about this plane preserves
 * contact at both slider limits. The skin writer resolves winding after reflection.
 */
function drawing(m: Skin, side: number): Drawing {
  const scale = m.params.bridgeHeight / 100;
  const point = ([x, y, z]: Vec3): Vec3 => [side * x, 44 + scale * (y - 44), z];
  return {
    level: m.level,
    face: (paint, axis, a, b, c, d) => {
      m.face(
        paint,
        [side * axis[0], axis[1], axis[2]],
        point(a),
        point(b),
        point(c),
        d && point(d),
      );
    },
  };
}

/** @param q - Supporting patch. @param u - Coordinate along the first edge.
 * @param v - Coordinate along the last edge. @param axis - Unit extrusion direction.
 * @param lift - Distance clear of the skin. Interpolation follows the indexed A–C
 * diagonal, which keeps small appliqués on the surface even on twisted station strips.
 */
function on(q: Quad, u: number, v: number, axis: Vec3, lift: number): Vec3 {
  const corner = u > v ? q[1] : q[3];
  const a = 1 - Math.max(u, v),
    b = Math.abs(u - v),
    c = Math.min(u, v);
  return [
    a * q[0][0] + b * corner[0] + c * q[2][0] + axis[0] * lift,
    a * q[0][1] + b * corner[1] + c * q[2][1] + axis[1] * lift,
    a * q[0][2] + b * corner[2] + c * q[2][2] + axis[2] * lift,
  ];
}

/** @param q - Supporting ruled panel. @param axis - Exterior direction.
 * @param u0 - First rail. @param u1 - Last rail. @param v0 - First frame.
 * @param v1 - Last frame. @param lift - Offset of the inset or raised plate.
 */
function patch(
  q: Quad,
  axis: Vec3,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  lift: number,
): Quad {
  return [
    on(q, u0, v0, axis, lift),
    on(q, u1, v0, axis, lift),
    on(q, u1, v1, axis, lift),
    on(q, u0, v1, axis, lift),
  ];
}

/** @param d - Reflected drawing. @param paint - Plate finish. @param axis - Exterior.
 * @param q - Backing skin. @param u0 - First rail. @param u1 - Last rail.
 * @param v0 - First frame. @param v1 - Last frame. @param lift - Normal offset.
 */
function mark(
  d: Drawing,
  paint: Paint,
  axis: Vec3,
  q: Quad,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  lift = 0.25,
): void {
  d.face(paint, axis, ...patch(q, axis, u0, u1, v0, v1, lift));
}

/** @param a - Far endpoint. @param b - Near endpoint. @returns Direction toward A. */
function difference(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/** Give a coaming four metal returns. The faces below it already belong to its backing.
 * @param d - Target. @param q - Footprint. @param axis - Extrusion direction.
 * @param rise - Thickness. @param paint - Crown finish. @returns Top for its fittings.
 */
function coaming(d: Drawing, q: Quad, axis: Vec3, rise: number, paint: Paint): Quad {
  const top = patch(q, axis, 0, 1, 0, 1, rise);
  d.face(paint, axis, ...top);
  d.face("dusk", difference(q[0], q[3]), q[0], q[1], top[1], top[0]);
  d.face("ash", difference(q[1], q[0]), q[1], q[2], top[2], top[1]);
  d.face("dusk", difference(q[3], q[0]), q[2], q[3], top[3], top[2]);
  d.face("ash", difference(q[0], q[1]), q[3], q[0], top[0], top[3]);
  return top;
}

/** Half sections along the low, arrowhead-shaped foundation. Each raised sill is seated
 * on the hull. The forward end runs down to a shallow, broad lip ahead of the towers. */
type Plinth = readonly [z: number, beam: number, eaveY: number, roofY: number];
const foundation: readonly Plinth[] = [
  [-345, 22, 47, 49],
  [-312, 47, 50, 57],
  [-270, 65, 53, 64],
  [-236, 68, 53.5, 67],
  [-194, 63, 52.5, 66],
  [-150, 54, 51, 62],
  [-98, 43, 49.5, 56],
  [-56, 30, 47.8, 51],
  [-25, 20, 46, 48],
];

/** @param section - Longitudinal foundation station. @returns Sill-to-centre half section. */
function sill([z, w, eave, roof]: Plinth): readonly [Vec3, Vec3, Vec3, Vec3, Vec3] {
  return [
    [w - 1.5, 44, z],
    [w, eave - 1, z],
    [w - 1.2, eave, z],
    [w - 6.5, roof, z],
    [0, roof, z],
  ];
}

/** @param d - One side of the foundation. @param a - Aft station. @param b - Bow station.
 * @param index - Structural bay index, shared at all LODs. The narrow shadow below the
 * armoured shoulder continues around the nose while the roof tapers into the flight deck.
 */
function foundationBay(d: Drawing, a: Plinth, b: Plinth, index: number): void {
  const l = sill(a),
    r = sill(b);
  const skirt: Quad = [l[0], r[0], r[1], l[1]];
  const bevel: Quad = [l[2], r[2], r[3], l[3]];
  const roof: Quad = [l[3], r[3], r[4], l[4]];
  d.face("ash", out, ...skirt);
  d.face("dusk", out, l[1], r[1], r[2], l[2]);
  d.face("shell", out, ...bevel);
  d.face("pale", up, ...roof);
  if (d.level === 2) return;
  mark(d, "slate", out, bevel, 0.035, 0.966, 0.18, 0.38);
  const count = d.level === 0 ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const u = i / count,
      end = (i + 1) / count;
    mark(
      d,
      i === 1 && index % 3 === 0 ? "ash" : "pale",
      out,
      bevel,
      u + 0.014,
      end - 0.012,
      0.45,
      0.94,
      0.35,
    );
    mark(d, i === 2 ? "ceramic" : "shell", up, roof, u + 0.015, end - 0.014, 0.02, 0.21);
    if (d.level === 0) {
      mark(d, "dusk", out, skirt, u + 0.023, u + 0.061, 0.2, 0.85);
      mark(d, "dusk", up, roof, u + 0.037, u + 0.095, 0.05, 0.078, 0.45);
    }
  }
  if (index === 2 || index === 4 || index === 6) {
    // Local machinery rooms interrupt the pale sill. An opaque eyebrow separates
    // the emissive status panes from the black cooling slots below them.
    const room = patch(bevel, out, 0.18, 0.77, 0.1, 0.85, 0.45);
    d.face("slate", out, ...room);
    mark(d, "trench", out, room, 0.035, 0.96, 0.16, 0.75, 0.18);
    const bars = d.level === 0 ? 9 : 4;
    for (let j = 0; j < bars; j++) {
      const u = (j + 0.32) / bars;
      mark(d, "ash", out, room, u, u + 0.23 / bars, 0.16, 0.72, 0.42);
      if (j % 4 === 0)
        mark(d, "window", out, room, u + 0.25 / bars, u + 0.44 / bars, 0.51, 0.67, 0.39);
    }
  }
}

/** The commanding central ridge has a steep aft rise, a saddle between the two towers,
 * and a much longer forward descent. Front shoulders carry uninterrupted elevated ribs.
 * The lower edge is slightly buried in the plinth roof throughout its length. */
type Ridge = readonly [z: number, foot: number, footY: number, crest: number, crestY: number];
const ridge: readonly Ridge[] = [
  [-337, 14, 47, 7, 50],
  [-298, 35, 52, 18, 65],
  [-265, 51, 57, 32, 86],
  [-231, 54, 58, 36, 103],
  [-196, 50, 57, 34, 106],
  [-167, 45, 55, 29, 95],
  [-116, 35, 52, 22, 75],
  [-67, 26, 48, 15, 59],
  [-31, 16, 46, 9, 50],
];

/** @param d - One half. @param a - Aft ridge station. @param b - Forward station.
 * @param index - Permanent bay index. Pitched armour courses, raised stringers and
 * intermittent markings follow the actual longitudinal and transverse incline.
 */
function ridgeBay(d: Drawing, a: Ridge, b: Ridge, index: number): void {
  const back: Vec3 = [a[3], a[4], a[0]],
    front: Vec3 = [b[3], b[4], b[0]];
  const web: Quad = [[a[1], a[2], a[0]], [b[1], b[2], b[0]], front, back];
  const roof: Quad = [back, front, [0, b[4], b[0]], [0, a[4], a[0]]];
  d.face("shell", out, ...web);
  d.face("pale", up, ...roof);
  if (d.level === 2) return;
  const count = d.level === 0 ? 4 : 2;
  for (let n = 0; n < count; n++) {
    const lo = n / count + 0.011,
      hi = (n + 1) / count - 0.012;
    mark(d, (n + index * 2) % 6 === 0 ? "ash" : "pale", out, web, lo, hi, 0.27, 0.66);
    mark(d, "shell", up, roof, lo, hi, 0.17, 0.74);
    if (d.level === 0) {
      mark(d, "dusk", out, web, lo + 0.026, hi - 0.045, 0.565, 0.593, 0.55);
      mark(d, "ash", up, roof, lo + 0.025, hi, 0.83, 0.93);
    }
  }
  // A flush dark channel behind a raised continuous wale makes a crisp shadow
  // under the long leading buttress in profile and a pale highlight from above.
  mark(d, "slate", out, web, 0, 1, 0.69, 0.86, 0.4);
  const wale = coaming(d, patch(web, out, 0.006, 0.995, 0.8, 0.94, 0.18), out, 1.35, "shell");
  if (d.level === 0) {
    mark(d, "ceramic", out, wale, 0.015, 0.96, 0.75, 0.92, 0.12);
    for (let j = 0; j < 4; j++)
      mark(d, "steel", out, wale, 0.15 + j * 0.215, 0.171 + j * 0.215, 0.12, 0.57);
  }
}

/** Auxiliary gallery along the forward shoulder. Its outer wall steps under a pale
 * overhang; its inboard edge runs into the pitched centre web. The two separate
 * terraces leave the central ramp visible all the way down to the hangar doors.
 */
type Gallery = readonly [z: number, inner: number, outer: number, foot: number, crown: number];
const terraces: readonly Gallery[] = [
  [-239, 38, 44, 62, 90],
  [-212, 38.5, 54, 63, 91],
  [-193, 37, 57.3, 61, 85.5],
  [-167, 34, 54, 57, 78],
  [-143, 31, 48.5, 55, 72],
  [-113, 27, 42, 53, 66],
  [-83, 23, 33.5, 50, 59.5],
  [-61, 19.5, 26, 47.8, 53.5],
  [-55, 19, 23.8, 47.6, 51.2],
];

/** @param s - Shoulder station. @returns Ridge seam, outer eyebrow, underside,
 * recessed glazing wall, its sill and the foot buried in the underlying hull.
 */
function gallerySection([z, inner, outer, foot, crown]: Gallery): readonly [
  Vec3,
  Vec3,
  Vec3,
  Vec3,
  Vec3,
  Vec3,
] {
  const h = crown - foot,
    lip = Math.min(1.8, (outer - inner) * 0.16);
  return [
    [inner, crown + 0.7, z],
    [outer - lip, crown - 0.2, z],
    [outer, crown - h * 0.2, z],
    [outer - lip * 0.88, crown - h * 0.24, z],
    [outer - lip * 0.88, crown - h * 0.55, z],
    [outer - lip * 2, foot, z],
  ];
}

/** @param d - Side of the command island. The recessed longitudinal vents stop at
 * transverse piers and have an actual overhanging brow. A panelled forward shoulder
 * abuts the next tier while its aft service hatch sits behind a raised surround.
 */
function shoulderGallery(d: Drawing): void {
  // At fleet distance the intermediate buttress remains as five ruled spans. Its
  // change of profile is still visible above the common sill from the bow and sides.
  const stations = d.level === 2 ? terraces.filter((_, i) => i % 2 === 0) : terraces;
  for (const [i, section] of stations.entries()) {
    const previous = stations[i - 1],
      b = gallerySection(section);
    if (i === 0 || i === stations.length - 1) {
      const axis = i === 0 ? aft : bow;
      d.face("shell", axis, b[0], b[1], b[2]);
      d.face("dusk", axis, b[0], b[2], b[3]);
      d.face("slate", axis, b[0], b[3], b[4]);
      d.face("ash", axis, b[0], b[4], b[5]);
    }
    if (!previous) continue;
    const a = gallerySection(previous);
    const roof: Quad = [a[0], b[0], b[1], a[1]],
      slot: Quad = [a[4], b[4], b[3], a[3]];
    d.face("pale", up, ...roof);
    d.face("shell", out, a[1], b[1], b[2], a[2]);
    d.face("steel", down, a[2], b[2], b[3], a[3]);
    d.face("trench", out, ...slot);
    d.face("ash", out, a[4], b[4], b[5], a[5]);
    if (d.level === 2) continue;
    const frames = d.level === 0 ? 5 : 3;
    for (let j = 0; j < frames; j++) {
      const u = j / frames;
      mark(
        d,
        j % 4 === 0 ? "ash" : "shell",
        up,
        roof,
        u + 0.014,
        u + 0.95 / frames,
        0.08,
        0.83,
        0.32,
      );
      mark(d, "slate", out, slot, u + 0.015, u + 0.78 / frames, 0.18, 0.79);
      mark(d, "ash", out, slot, u + 0.82 / frames, u + 0.99 / frames, 0.02, 0.98, 0.62);
      if ((j + i) % 3 === 1)
        mark(d, "window", out, slot, u + 0.25 / frames, u + 0.55 / frames, 0.5, 0.66, 0.44);
    }
    if (d.level === 0 && (i === 2 || i === 4 || i === 6)) {
      const grille = coaming(d, patch(roof, up, 0.18, 0.77, 0.3, 0.81, 0.38), up, 0.72, "steel");
      mark(d, "carbon", up, grille, 0.06, 0.95, 0.08, 0.89, 0.12);
      for (let j = 0; j < 6; j++)
        mark(d, "ash", up, grille, 0.12 + j * 0.14, 0.17 + j * 0.14, 0.14, 0.84, 0.48);
    }
  }
}

/** Eight corresponding corners give the long command pods clipped ends, and
 * let inclined tower walls flare naturally into the swept lower island. */
type Deck = readonly [
  y: number,
  x: number,
  halfWidth: number,
  aftZ: number,
  foreZ: number,
  clip: number,
];
function corners([y, x, w, b, f, c]: Deck): readonly [
  Vec3,
  Vec3,
  Vec3,
  Vec3,
  Vec3,
  Vec3,
  Vec3,
  Vec3,
] {
  return [
    [x - w + c, y, b],
    [x + w - c, y, b],
    [x + w, y, b + c],
    [x + w, y, f - c],
    [x + w - c, y, f],
    [x - w + c, y, f],
    [x - w, y, f - c],
    [x - w, y, b + c],
  ];
}

/** Surface directions match the stations' octagonal correspondence. */
const diagonal = Math.SQRT1_2;
const direction = [
  aft,
  [diagonal, 0, -diagonal],
  out,
  [diagonal, 0, diagonal],
  bow,
  [-diagonal, 0, diagonal],
  inside,
  [-diagonal, 0, -diagonal],
] as const;

/** @param d - Target tower. @param lower - Beginning rail. @param upper - Ending rail.
 * @param paint - Skin finish. @param detail - Optional face dressing in its own UV frame.
 * @param aperture - Substitute the forward wall with an actual open visor frame.
 * @param skip - Courses reserved for a fitted visor's real surround.
 */
function tier(
  d: Drawing,
  lower: Deck,
  upper: Deck,
  paint: Paint,
  detail?: (wall: Quad, axis: Vec3, i: number) => void,
  aperture?: (wall: Quad) => void,
  skip?: ReadonlySet<number>,
): void {
  const bottom = corners(lower),
    top = corners(upper);
  for (const [i, axis] of direction.entries()) {
    if (skip?.has(i)) continue;
    const j = (i + 1) % 8;
    const a = bottom[i],
      b = bottom[j],
      c = top[j],
      e = top[i];
    if (!a || !b || !c || !e) throw new RangeError("Missing Venator bridge corner");
    const q: Quad = [a, b, c, e];
    if (i === 4 && aperture) {
      aperture(q);
      continue;
    }
    d.face(paint, axis, ...q);
    detail?.(q, axis, i);
  }
}

/** @param d - One reflected pod. @param deck - Deck whose horizontal plate is visible.
 * @param paint - Roof finish. Split the clipped outline into a rectangle and two
 * trapezoidal end plates with a common edge and no overlapping roof facets.
 * @param normal - +Y for the weather deck; -Y for an occupied pod's undertray.
 */
function roofCap(d: Drawing, deck: Deck, paint: Paint, normal: Vec3 = up): void {
  const [a, b, c, e, f, g, h, i] = corners(deck);
  d.face(paint, normal, i, c, e, h);
  d.face(paint, normal, a, b, c, i);
  d.face(paint, normal, h, e, f, g);
}

/** @param d - One pylon. @param q - Inclined outer wall. @param axis - Face normal hint.
 * @param i - Perimeter edge index. @param layer - Armour course. Transverse aft ribs
 * read as a ladder on the swept rear face; the long side walls have vertical stiles.
 */
function towerPlates(d: Drawing, q: Quad, axis: Vec3, i: number, layer: number): void {
  if (d.level === 2 || i % 2 !== 0) return;
  if (i === 0 || i === 4) {
    mark(d, i === 0 ? "slate" : "dusk", axis, q, 0.16, 0.84, 0.025, 0.97);
    mark(d, "pale", axis, q, 0.04, 0.14, 0.01, 0.98, 0.38);
    mark(d, "pale", axis, q, 0.86, 0.96, 0.01, 0.98, 0.38);
    const ribs = d.level === 0 ? 5 : 3;
    for (let j = 0; j < ribs; j++) {
      const v = (j + 0.24) / ribs;
      const rung = patch(q, axis, 0.21, 0.79, v, v + 0.49 / ribs, 0.39);
      if (d.level === 0 && i === 0) coaming(d, rung, axis, 0.85, "shell");
      else d.face(i === 0 ? "shell" : "ash", axis, ...rung);
      if (d.level === 0) {
        mark(
          d,
          i === 0 ? "trench" : "slate",
          axis,
          q,
          0.25,
          0.75,
          v + 0.52 / ribs,
          v + 0.69 / ribs,
          0.62,
        );
        if (i === 0 && j % 2 === 0) mark(d, "dusk", axis, rung, 0.12, 0.87, 0.45, 0.65, 1.05);
      }
    }
    return;
  }
  const bays = d.level === 0 ? 6 : 3;
  for (let j = 0; j < bays; j++) {
    const l = j / bays + 0.008,
      r = (j + 1) / bays - 0.012;
    mark(d, (j + 2 * layer) % 7 === 0 ? "ash" : "shell", axis, q, l, r, 0.045, 0.94, 0.36);
    mark(d, "pale", axis, q, l, l + 0.14 / bays, 0.025, 0.98, 0.8);
    if (d.level === 0) {
      mark(d, "dusk", axis, q, l + 0.12 / bays, r - 0.06 / bays, 0.68, 0.714, 0.67);
      mark(d, "ash", axis, q, l + 0.08 / bays, r - 0.2 / bays, 0.1, 0.32, 0.57);
      if ((j + layer) % 3 === 0)
        mark(d, "slate", axis, q, l + 0.23 / bays, r - 0.18 / bays, 0.81, 0.84, 0.66);
    }
  }
  if (layer === 2 || (layer === 0 && i === 2)) {
    // These long shuttered mezzanines turn with the raked supporting wall. Their
    // smaller lit spaces sit behind separate piers under the command deck.
    const recess = coaming(d, patch(q, axis, 0.13, 0.82, 0.68, 0.88, 0.54), axis, 0.95, "slate");
    mark(d, "trench", axis, recess, 0.04, 0.96, 0.21, 0.79, 0.17);
    const panes = d.level === 0 ? 12 : 5;
    for (let j = 0; j < panes; j++) {
      const u = (j + 0.55) / panes;
      mark(d, "ash", axis, recess, u, u + 0.19 / panes, 0.11, 0.9, 0.42);
      if (j % 3 === 1)
        mark(d, "window", axis, recess, u + 0.23 / panes, u + 0.45 / panes, 0.46, 0.63, 0.4);
    }
  }
}

/** @param d - One command tower. Pylons merge inside the common saddle below the
 * observation decks. Their upper necks remain completely separated across the centre.
 */
function pylon(d: Drawing): void {
  const foot: Deck = [62, 27, 19.6, -318, -114, 8],
    knee: Deck = [89, 26, 16.2, -283, -151, 6];
  const shoulder: Deck = [110, 24.5, 13.5, -261, -178, 4.5],
    neck: Deck = [148.5, 24, 10.2, -248, -195, 3.5];
  tier(d, [44, 24, 17.5, -323, -105, 9], foot, "dusk");
  tier(d, foot, knee, "ash", (q, n, i) => {
    towerPlates(d, q, n, i, 0);
  });
  tier(d, knee, shoulder, "dusk", (q, n, i) => {
    towerPlates(d, q, n, i, 1);
  });
  tier(d, shoulder, neck, "ash", (q, n, i) => {
    towerPlates(d, q, n, i, 2);
  });
  tier(d, neck, [151, 24, 11, -249, -194, 4], "slate");
}

/** @param d - One command gallery. @param q - Recessed visor. @param axis - Glazing normal.
 * @param i - Perimeter segment. Groups of individual panes are separated by broad opaque
 * piers. Only scattered cabins are lit, preserving the narrow dark belt around each pod.
 */
function glazing(d: Drawing, q: Quad, axis: Vec3, i: number): void {
  if (d.level === 2 || i % 2 !== 0) return;
  const side = i === 2 || i === 6;
  const groups = side ? (d.level === 0 ? 11 : 7) : d.level === 0 ? 3 : 2;
  for (let k = 0; k < groups; k++) {
    const start = (k + 0.11) / groups;
    mark(d, "steel", axis, q, start, (k + 0.8) / groups, 0.22, 0.78);
    if ((k + i) % 3 === 0 || !side)
      mark(d, "window", axis, q, start + 0.04 / groups, start + 0.23 / groups, 0.35, 0.65, 0.42);
    if (d.level === 0) {
      mark(
        d,
        (k + i) % 5 === 0 ? "window" : "dusk",
        axis,
        q,
        start + 0.32 / groups,
        start + 0.59 / groups,
        0.36,
        0.65,
        0.41,
      );
      mark(d, "ash", axis, q, (k + 0.83) / groups, (k + 0.91) / groups, 0.02, 0.97, 0.35);
    }
  }
}

/** @param x - Half-model centre coordinate. @param y - Roof elevation. @param w - Half width.
 * @param a - Aft station. @param f - Bow station. @returns Horizontal equipment footprint.
 */
function flat(x: number, y: number, w: number, a: number, f: number): Quad {
  return [
    [x - w, y, a],
    [x + w, y, a],
    [x + w, y, f],
    [x - w, y, f],
  ];
}

/** @param d - One roof. @param z - Hatch centre. @param rx - Cross-ship radius.
 * @param rz - Fore/aft radius. @param grilled - Fit louvres or a closed pressurised cover.
 * Concentric returns give each opening an actual edge. Individual slats are chords of
 * the same ellipse and stop inside its rim at either end.
 */
function roofHatch(d: Drawing, z: number, rx: number, rz: number, grilled: boolean): void {
  const segments = d.level === 0 ? 20 : 12;
  const ring = (j: number, r: number, h: number): Vec3 => {
    const angle = (2 * Math.PI * j) / segments;
    return [24 + rx * r * Math.cos(angle), h, z + rz * r * Math.sin(angle)];
  };
  for (let j = 0; j < segments; j++) {
    const a = ring(j, 1, 168.4),
      b = ring(j + 1, 1, 168.4),
      c = ring(j + 1, 0.96, 169.45),
      e = ring(j, 0.96, 169.45);
    d.face("slate", difference(a, [24, 168.4, z]), a, b, c, e);
    const p = ring(j, 0.84, 169.48),
      q = ring(j + 1, 0.84, 169.48);
    d.face(grilled ? "ash" : j % 7 === 0 ? "gold" : "shell", up, e, c, q, p);
    d.face(grilled ? "trench" : "pale", up, p, q, [24, 169.48, z]);
  }
  if (!grilled || d.level !== 0) return;
  for (let j = 0; j < 7; j++) {
    const t = (j - 3) / 4.3,
      w = rx * 0.76 * Math.sqrt(1 - t * t),
      pos = z + t * rz * 0.8;
    d.face("slate", up, ...flat(24, 169.63, w, pos - 0.25, pos + 0.25));
  }
}

/** @param d - One bridge roof. The aft equipment trunks have a few high shoulders,
 * a lower instrument deck amidships, and two access covers at the forward end. The
 * cap at Y=175 fixes the maximum height at all representation levels and slider values.
 */
function roofFittings(d: Drawing, shortenedCap = false): void {
  if (d.level === 2) {
    coaming(d, flat(24, 168.4, 9.5, -256, -236), up, 6.6, "shell");
    return;
  }
  const bed = coaming(d, flat(24, 168.4, 12.4, -263, -233), up, 1.3, "dusk");
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const u = i * 0.483 + 0.03,
        v = j * 0.44 + 0.07,
        high = j === 0 ? 3.9 : 3.2;
      const lid = coaming(d, patch(bed, up, u, u + 0.44, v, v + 0.4, 0), up, high, "ash");
      const grille = coaming(d, patch(lid, up, 0.04, 0.96, 0.04, 0.96, 0), up, 0.65, "slate");
      const bar = coaming(d, patch(grille, up, 0.07, 0.93, 0.12, 0.42, 0), up, 0.75, "pale");
      d.face("shell", up, ...patch(grille, up, 0.07, 0.93, 0.65, 0.9, 0.66));
      if (d.level === 0) {
        mark(d, "trench", up, grille, 0.12, 0.89, 0.49, 0.61, 0.15);
        if (j === 1) mark(d, "ash", up, bar, 0.42, 0.54, 0.1, 0.91, 0.16);
      }
    }
  const service = flat(24, 168.4, 10.2, -228, -190);
  const covers = coaming(d, service, up, 0.95, "dusk");
  const panels = d.level === 0 ? 5 : 3;
  for (let i = 0; i < panels; i++) {
    const v = i / panels;
    mark(
      d,
      i % 3 === 1 ? "pale" : "ceramic",
      up,
      covers,
      0.045,
      0.59,
      v + 0.024,
      v + 0.93 / panels,
    );
    mark(d, i % 3 === 2 ? "dusk" : "ash", up, covers, 0.65, 0.92, v + 0.035, v + 0.9 / panels);
    if (d.level === 0)
      mark(d, "slate", up, covers, 0.7, 0.86, v + 0.52 / panels, v + 0.62 / panels, 0.44);
  }
  for (const v of [0.19, 0.64]) {
    const vent = coaming(d, patch(covers, up, 0.4, 0.8, v, v + 0.17, 0.37), up, 0.58, "steel");
    mark(d, "carbon", up, vent, 0.06, 0.92, 0.1, 0.89, 0.15);
    if (d.level === 0)
      for (let s = 0; s < 4; s++)
        mark(d, "ash", up, vent, 0.13 + s * 0.21, 0.19 + s * 0.21, 0.13, 0.85, 0.38);
  }
  roofHatch(d, -178, 6.8, 6.6, true);
  // That old wide lid projected across the panel we now remove to leave
  // a distinct curved capsule at the fore end. Do not retain it floating
  // over the new stepped visor. The aft maintenance hatch remains native.
  if (!shortenedCap) roofHatch(d, -157.3, 10.4, 7.6, false);
  const ribs = d.level === 0 ? 6 : 3;
  for (let j = 0; j < ribs; j++) {
    const z = -275 + (j * 10.5) / ribs;
    d.face(j % 3 === 1 ? "ash" : "pale", up, ...flat(24, 168.72, 11.7, z, z + 6.6 / ribs));
  }
  for (const x of [11.2, 36.8]) {
    const rail = flat(x, 168.4, 0.63, -270, -155);
    coaming(d, rail, up, 0.6, "ash");
    if (d.level === 0)
      for (let j = 0; j < 11; j++) {
        const v = j / 11;
        mark(d, "pale", up, rail, 0.1, 0.9, v + 0.012, v + 0.072, 0.8);
      }
  }
}

// Only these five faces occupy the forward part of the old head. The
// aft plate and two stern bevels keep their position/material/pick identity.
const podBowCut = new Set([2, 3, 4, 5, 6]);

/** The old side and bevel panels near the nose must not point into angled
 * observation windows. Build only the original stern and trimmed straight
 * cheek stock; rounded surround skin replaces the omitted front segments.
 * @param d - One positive capsule reflected by its writer.
 * @param low - Registered sill tier. @param high - Registered header tier.
 * @param sill - Rounded outer sill. @param lid - Rounded outer header.
 */
function surveyedVisor(d: Drawing, low: Deck, high: Deck, sill: PodRim, lid: PodRim) {
  tier(d, low, high, "trench", (q, n, i) => glazing(d, q, n, i), undefined, podBowCut);
  const a = corners(low),
    b = corners(high);
  const z = pairedBridgeDatum.sideWindowAftZ;
  for (const i of [2, 6] as const) {
    // At i=2 the cheek runs aft→fore; at i=6 it runs in reverse.
    const j = i === 2 ? 3 : 7;
    const c = (p: Vec3): Vec3 => [p[0], p[1], z];
    const q: Quad = i === 2 ? [a[i], c(a[j]), c(b[j]), b[i]] : [c(a[i]), a[j], b[j], c(b[i])];
    const n = direction[i];
    d.face("trench", n, ...q);
    glazing(d, q, n, i);
    pairedFlankCollar(d, i === 2 ? 1 : -1, a[i][0], low[0], high[0]);
  }
  pairedVisorCollar(d, sill, lid);
}

interface RoundedCourse {
  /** Old section retained aft of this course. */ readonly deck: Deck;
  /** Bespoke open nose contour with the correct side endpoints. */ readonly rim: PodRim;
}

/** @param d - One positive half, mirrored by the factory.
 * @param low - Section below the new relief. @param high - Ending section.
 * @param body - Existing colour and shape of the stock aft of the new cap.
 * @param ribs - Turns of the sculpted forward plates, below to above.
 * @param decorate - Former straight-cheek dressing, after clipping it to
 * the actual joining seam. The side/aft heavy pod is not replaced.
 */
function roundedCourse(
  d: Drawing,
  low: RoundedCourse,
  high: RoundedCourse,
  body: Paint,
  ribs: readonly (readonly [rim: PodRim, incoming: Paint])[],
  decorate?: (q: Quad, axis: Vec3, i: number) => void,
) {
  tier(d, low.deck, high.deck, body, decorate, undefined, podBowCut);
  const a = corners(low.deck),
    b = corners(high.deck);
  const all = [low.rim, ...ribs.map(([rim]) => rim)];
  const lowY = low.deck[0],
    spanY = high.deck[0] - lowY;
  for (const i of [2, 6] as const) {
    // At right the old cheek precedes the new tip; at left the ring's
    // last position precedes the aft cheek. Traverse every different
    // shoulder setback to avoid a triangular gap beside the capsule.
    const k = i === 2 ? 0 : -1;
    const tail = i === 2 ? 2 : 7;
    const face = (r0: Vec3, r1: Vec3): Quad => {
      const t0 = rimMix(a[tail], b[tail], (r0[1] - lowY) / spanY);
      const t1 = rimMix(a[tail], b[tail], (r1[1] - lowY) / spanY);
      return i === 2 ? [t0, r0, r1, t1] : [r0, t0, t1, r1];
    };
    for (let j = 1; j < all.length; j++)
      d.face(body, direction[i], ...face(all[j - 1]!.at(k)!, all[j]!.at(k)!));
    if (decorate) {
      // Existing panels stay strictly aft of the deepest setback, not
      // suspended over the new indent even if the intermediate rim bends.
      const z = Math.min(...all.map((r) => r.at(k)![2]));
      const f = ([x, y]: Vec3): Vec3 => [x, y, z];
      decorate(face(f(low.rim.at(k)!), f(high.rim.at(k)!)), direction[i], i);
    }
  }

  let previous = low.rim;
  for (const [rim, paint] of ribs) {
    for (const [a, b, c, e] of joinPodRims(previous, rim, true)) {
      // The leading path moves clockwise right→left. Rotate its positive
      // XZ tangent by 90 degrees to point outside; the loft's own 3D cross
      // product then also includes the belly rake (not a flat dark decal).
      const axis: Vec3 = [b[2] - a[2], 0, a[0] - b[0]];
      d.face(paint, axis, a, b, c, e);
    }
    previous = rim;
  }
}

/** Close one rounded shell diaphragm. The stock rectangle and chamfered
 * stern preserve their respective edges. A fan caps only the forward lobe.
 * @param d - Current command capsule drawing.
 * @param course - Hull perimeter and actual sculpted tip on one plane.
 * @param paint - Plate finish. @param normal - +Y crown or -Y undertray. */
function roundedCap(d: Drawing, course: RoundedCourse, paint: Paint, normal: Vec3) {
  const [a, b, c, , , , , tail] = corners(course.deck);
  const r = course.rim[0]!,
    l = course.rim.at(-1)!;
  const centre: Vec3 = [(r[0] + l[0]) / 2, r[1], r[2]];
  d.face(paint, normal, a, b, c, tail);
  d.face(paint, normal, tail, c, r, l);
  for (let j = 1; j < course.rim.length; j++)
    d.face(paint, normal, centre, course.rim[j - 1]!, course.rim[j]!);
}

/** @param d - One positive-half upper head drawing.
 * @param fit - The mounted pod's parts, sharing the existing material batches.
 * @param mount - Exact eight-edge section at the unmodified pylon neck.
 * @param shelf - Underside of the long command head. @param lower - Lower armour.
 * @param glassFoot - Unmodified glazing sill. @param visor - Unmodified glazing header.
 * @param cornice - Existing top ledge. @param roof - Existing deck and equipment datum.
 * @param dress - Existing side plate pattern, unrelated to the rounded forward band.
 * @remarks The reference is rounded only at the forward end. Three stacked
 * laminates are modeled as real lofts: rolled dark belly, exposed pressure
 * belt, and a stepped top ledge. No sheet is introduced across the room's
 * optical openings, and no aspect ratio or coordinate of the room changes.
 */
function roundedCommandPod(
  d: Drawing,
  fit: PodFit,
  mount: Deck,
  shelf: Deck,
  lower: Deck,
  glassFoot: Deck,
  visor: Deck,
  cornice: Deck,
  roof: Deck,
  dress: (q: Quad, n: Vec3, i: number) => void,
) {
  const old = corners(mount).slice(3, 7);
  const joinAtNeck = mount[4] - mount[5];
  const join = pairedBridgeDatum.openingAftZ;
  const at = (
    deck: Deck,
    tip: number,
    setback: number = join,
    radiusRatio = 0.52,
  ): RoundedCourse => ({
    deck,
    rim: roundedPodRim(
      { ...visorNose(deck[0], deck[1], deck[2], tip), join: setback, radiusRatio },
      d.level,
    ),
  });
  const bilge = (a: Deck, b: Deck, f: number, tip: number, setback: number, radiusRatio = 0.52) => {
    // Interpolate the cheek coordinate on the existing side plane. Adding
    // a relief turn must not move the long flank aft of the splice.
    return roundedPodRim(
      {
        y: a[0] + (b[0] - a[0]) * f,
        x: a[1] + (b[1] - a[1]) * f,
        cheek: a[2] + (b[2] - a[2]) * f,
        join: setback,
        tip,
        radiusRatio,
      },
      d.level,
    );
  };
  // The main rectangular shoulders stop well behind the circular
  // observation lip. Only the optical band itself retains the fixed
  // side cut, independently of the shorter cap above or belly below it.
  const lowerTray = at(shelf, -151.13, -157.3);
  // The cutback below floor level is real, but at the pressure floor
  // both side wings already widen. Hold the full-width cheek under them
  // until beyond their front wall, rather than bringing the shoulder's
  // ramp through the operator space. This only changes the join, never
  // the measured bow tip or the separate visor rails.
  const fascia = at(lower, -145.3, -152.19, 0.455);
  const sill = at(glassFoot, -145.86),
    header = at(visor, -145.94);
  const rim = at(cornice, -145.9, -156.2),
    top = at(roof, -154.3, -158.65);

  // The return starts at the old pylon outline, grows under the well but
  // stays below it, then rolls into a prominent dark belt below the windows.
  roundedCourse(d, { deck: mount, rim: old }, lowerTray, "slate", [
    [bilge(mount, shelf, 0.72, -160.6, joinAtNeck + 29), "steel"],
    [lowerTray.rim, "slate"],
  ]);
  roundedCourse(
    d,
    lowerTray,
    fascia,
    "ash",
    [
      // From this Y=157.21 shelf forward, the tip must reach past the
      // recessed pit at drawing Y=157.27; the undertray alone can retreat.
      [bilge(shelf, lower, 0.35, -145.42, -155.9), "dusk"],
      [bilge(shelf, lower, 0.78, -145.18, -152.32, 0.465), "steel"],
      [fascia.rim, "slate"],
    ],
    dress,
  );
  roundedCourse(d, fascia, sill, "shell", [
    [bilge(lower, glassFoot, 0.48, -145.48, -152.31, 0.49), "steel"],
    [sill.rim, "slate"],
  ]);
  // Nothing lofts from sill to lid in this segment: actual curved window
  // faces and the six flank panes surround the valid bridge aperture.
  fit.use("visor");
  surveyedVisor(d, glassFoot, visor, sill.rim, header.rim);
  fit.use("pod");
  roundedCourse(d, header, rim, "ash", [
    [bilge(visor, cornice, 0.24, -145.58, -153.8), "slate"],
    [bilge(visor, cornice, 0.49, -145.7, -155.8), "trench"],
    [bilge(visor, cornice, 0.7, -146.0, -156.2), "steel"],
    [rim.rim, "ash"],
  ]);
  roundedCourse(d, rim, top, "shell", [
    [bilge(cornice, roof, 0.18, -147.18, -157.8), "slate"],
    [bilge(cornice, roof, 0.5, -150.7, -158.45), "steel"],
    [top.rim, "ash"],
  ]);
  roundedCap(d, lowerTray, "slate", down);
  roundedCap(d, top, "pale", up);
  roofFittings(d, true);
}

/** @param d - One observation head.
 * @param fit - Optional semantic selection and glass interface for the installed pod.
 * At nominal scale, the 134-m deck overhangs its pylon both fore and aft.
 */
function commandPod(d: Drawing, fit?: PodFit): void {
  const mount: Deck = [151, 24, 11, -249, -194, 4],
    shelf: Deck = [pairedBridgeDatum.trayY, 24, 15.3, -278, -147, 4.6];
  const lower: Deck = [160, 24, 16.4, -280, -145.4, 5.0],
    glassFoot: Deck = [161.2, 24, 15.5, -279.3, -146, 4.8];
  const visor: Deck = [164.1, 24, 15.5, -279.3, -146, 4.8],
    cornice: Deck = [165.2, 24, 16.4, -280, -145.4, 5.0];
  const roof: Deck = [168.4, 24, 15.7, -279.5, -145.8, 4.5];
  const dress = (q: Quad, n: Vec3, i: number) => {
    if (d.level === 2 || (i !== 2 && i !== 6)) return;
    const count = d.level === 0 ? 14 : 6;
    for (let j = 0; j < count; j++) {
      mark(
        d,
        j % 6 === 3 ? "dusk" : "shell",
        n,
        q,
        (j + 0.04) / count,
        (j + 0.94) / count,
        0.1,
        0.95,
      );
      if (d.level === 0 && j % 4 === 0)
        mark(d, "steel", n, q, (j + 0.18) / count, (j + 0.72) / count, 0.48, 0.68, 0.48);
    }
  };
  if (fit?.paired) {
    roundedCommandPod(d, fit, mount, shelf, lower, glassFoot, visor, cornice, roof, dress);
    return;
  }
  tier(d, mount, shelf, "slate");
  tier(d, shelf, lower, "ash", dress);
  if (d.level < 2) tier(d, lower, glassFoot, "shell");
  fit?.use("visor");
  tier(
    d,
    d.level === 2 ? lower : glassFoot,
    visor,
    "trench",
    (q, n, i) => {
      glazing(d, q, n, i);
    },
    fit?.open
      ? (q) => {
          // Leave only the two side jambs. The existing glazing and its decorative
          // strips would otherwise hide the fitted module's actual forward panes.
          const margin = (q[0][0] - q[1][0] - fit.width) / (2 * (q[0][0] - q[1][0]));
          mark(d, "steel", bow, q, 0, margin, 0, 1, 0);
          mark(d, "steel", bow, q, 1 - margin, 1, 0, 1, 0);
        }
      : undefined,
  );
  fit?.use("pod");
  if (d.level < 2) tier(d, visor, cornice, "ash");
  tier(d, d.level === 2 ? visor : cornice, roof, "shell");
  roofCap(d, roof, "pale");
  roofFittings(d);
}

/** Build the dorsal Venator command island from the continuous foundation upward.
 * @param m - Single semantic bridge assembly. Both towers share finish batches
 * and retain the same pick identity when individual roof fittings drop out at distance.
 */
export function bridge(m: Skin): void {
  commandIsland(m);
}

interface PodFit {
  readonly open: boolean;
  readonly paired?: boolean;
  readonly width: number;
  readonly use: (component: "pod" | "visor" | "pylon" | "foundation") => void;
}

/** @param m - Shared paired island drawing.
 * @param fitPod - Optional per-tower inspection fittings. Leaving this out
 * preserves v1 geometry, surface grouping and construction identities.
 */
export function commandIsland(m: Skin, fitPod?: (side: number) => PodFit): void {
  for (const side of [-1, 1]) {
    const d = drawing(m, side);
    const fit = fitPod?.(side);
    fit?.use("foundation");
    for (const [i, b] of foundation.entries()) {
      const a = foundation[i - 1];
      if (a) foundationBay(d, a, b, i - 1);
      if (i === 0 || i === foundation.length - 1) {
        const [k, l, n, r, c] = sill(b),
          axis = i === 0 ? aft : bow;
        const p: Vec3 = [0, 44, b[0]];
        d.face("ash", axis, p, k, l);
        d.face("ash", axis, p, l, n);
        d.face("shell", axis, p, n, r, c);
      }
    }
    for (const [i, b] of ridge.entries()) {
      const a = ridge[i - 1];
      if (a) ridgeBay(d, a, b, i - 1);
      if (i === 0 || i === ridge.length - 1) {
        d.face(
          "pale",
          i === 0 ? aft : bow,
          [0, b[2], b[0]],
          [b[1], b[2], b[0]],
          [b[3], b[4], b[0]],
          [0, b[4], b[0]],
        );
      }
    }
    shoulderGallery(d);
    fit?.use("pylon");
    pylon(d);
    fit?.use("pod");
    commandPod(d, fit);
  }
}
