import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow } from "../cruiser/mesh";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";
import type { AddPart } from "./features";

/**
 * Both construction and fabrication count stations from the stern. These are
 * physical positions in the 1,000-unit drawing, independent of buffer order.
 * Look along X at the elevation, using +Z for forward and +Y for up. The
 * bearing line at Y = 0 divides the upper table from the hanging boxes.
 * A reference span of 1,136 pixels represents the full 1,000 units here.
 * The side elevation places the first and last hub at Z = -149 and -35.4.
 * Dividing the 113.6 span into four equal intervals gives a 28.4 pitch. The
 * eight lower boxes start 9 units further aft and span 152.6 in seven steps.
 */
const links = Array.from({ length: 5 }, (_, i) => ({
  id: "waist.link" + String(i + 1),
  z: -149 + i * 28.4,
}));
const boxes = Array.from({ length: 8 }, (_, i) => ({
  id: "waist.stringer.housing" + String(i + 1),
  z: -158 + i * 21.8,
  // These addresses deliberately skip the 4100 series of dorsal hatches.
  site: 4200 + i,
}));

// Seven straps share the 124-unit wing seat, leaving a two-unit blank margin
// and a 1.4-unit gap between 16-unit plates. The narrow spine carries twelve
// independent 12-unit bays, each with 0.8 of seam open to the dark substrate.
const straps = Array.from({ length: 7 }, (_, i) => ({
  index: i + 1,
  z: -152 + i * 17.4,
  site: 4100 + i,
}));
const lids = Array.from({ length: 12 }, (_, i) => ({
  id: "waist.saddle.lid" + String(i + 1),
  z: -160 + i * 12,
}));

/** @param s - The sign of X, with +Z towards the bow and +Y up.
 * @returns Side of the occurrence on this full-width assembly. */
function sideName(s: number): string {
  return s < 0 ? "port" : "starboard";
}

/**
 * @param add - Construction sink accepting absolute drawing positions. The
 * parent transform is subtracted there, once, after length and beam scaling.
 * Each link has one structural web but two distinct exposed bearings. The
 * housings retain their identities at distance while their disappearing
 * grilles have no hit ranges beyond the intermediate representation.
 */
export function waistParts(add: AddPart): void {
  add("waist.saddle", "WingSaddle", [0, 29, -92], ["steel", "slate", "trench"]);
  for (const s of [-1, 1]) {
    const prefix = "waist.saddle." + sideName(s);
    add(prefix + "Duct", "ServiceDuct", [s * 15, 39, -87], ["steel", "trench"], 1);
    for (const { index, z } of straps)
      add(
        prefix + "Strap" + String(index),
        "WingStrap",
        [s * 34, 38.4, z + 8],
        ["steel", "slate", "trench", "ash"],
        1,
      );
  }
  for (const { id, z } of lids)
    add(id, "AccessPanel", [0, 40.7, z + 5.6], ["steel", "slate", "trench"], 1);
  for (const { id, z } of links) {
    add(id, "ArticulationLink", [0, 0, z], ["trench", "steel"]);
    // X = 36.2 is the exposed thrust face at full resolution.
    for (const s of [-1, 1])
      add(
        id + "." + sideName(s),
        "Bearing",
        [s * 36.2, 0, z],
        ["trench", "steel", "ash", "slate", "carbon"],
      );
  }
  add("waist.stringer", "HullStringer", [0, -23.5, -80.5], ["trench", "steel"]);
  for (const { id, z } of boxes) {
    add(id, "VentralHousing", [0, -49, z], ["steel", "slate", "trench", "carbon"]);
    for (const s of [-1, 1])
      add(
        id + "." + sideName(s),
        "VentGrille",
        [s * 28.2, -50, z],
        ["carbon", "steel", "slate", "trench", "gold"],
        1,
      );
  }
}

/** Looking along X, both arms of each link lean towards the bow. The outer
 * edges flare into the two stringers at Y = ±20.2. Their return edges tuck
 * behind the hub, leaving a thin diagonal slit to the next link even at the
 * narrowest point. Offsets here are (forward, up) from the bearing axis.
 * The web's flats are 25.2 units apart, reserving 3.2 of the pitch for air.
 * Their ten-unit height tracks the hub flats. The 45-degree return starts
 * two units above each flat and broadens to a 21.4-unit mounting flange.
 * Both arms penetrate their stringers by at least two drawing units. */
const link: readonly (readonly [dz: number, y: number])[] = [
  [-12.6, -5],
  [-12.6, 5],
  [2.6, 20.2],
  [24, 20.2],
  [10.8, 7],
  [12.6, 5],
  [12.6, -5],
  [10.8, -7],
  [24, -20.2],
  [2.6, -20.2],
];

/** An exposed axle in the middle of a link. Each pair gives a distance from
 * the centre plane and a circumradius, followed by the finish of the surface
 * leading to it. Reversing the X step forms a real recess for the dark seal. */
type Shoulder = readonly [x: number, radius: number, finish: Paint];
// The broad thrust face steps down by 4 radial units for the dark slots,
// then sinks 0.9 in X before the bright bearing liner turns out again. The
// 6.4-radius stub projects 2.7 beyond that liner. Medium distance retains
// the outer diameter, shaft reach and black centre but drops the two seals.
const shoulders: readonly Shoulder[] = [
  [35, 13.4, "trench"],
  [36.2, 12.3, "slate"],
  [36.2, 8.3, "steel"],
  [35.3, 7.5, "carbon"],
  [36.7, 6.4, "ash"],
  [39.4, 6.4, "trench"],
  [40.2, 5, "slate"],
  [40.2, 3.7, "steel"],
];
const reduced: readonly Shoulder[] = [
  [36, 13.4, "trench"],
  [36, 7.5, "steel"],
  [40.2, 5, "slate"],
];

/**
 * Wrap concentric octagons around one end of the through axle.
 * @param m - Mechanical waist owner, with both sides in one drawing.
 * @param z - Centre of rotation in the 1,000-unit ship frame.
 * @param side - Sign of the exposed end in X.
 */
function bearing(m: Skin, z: number, side: number): void {
  const out: Vec3 = [side, 0, 0];
  for (let i = 0; i < 8; i++) {
    // Rotate a half sector so the octagon has vertical flats at each end.
    // Its 13.4 radius projects to 12.38 on Z and sits inside the 12.6 web.
    const theta = (i * Math.PI) / 4;
    /** @param x - Distance outboard. @param r - Radius to a corner.
     * @param turn - Signed half-sector. @returns A point on the current rim. */
    const corner = (x: number, r: number, turn: number): Vec3 => {
      const angle = theta + (turn * Math.PI) / 8;
      return [side * x, r * Math.sin(angle), z + r * Math.cos(angle)];
    };
    // At fleet scale retain the dark centre against the light link. Nothing
    // about the visual depth of the bearing affects the open space around it.
    // The radius-seven patch approximates the axle plus its liner. Set it
    // 0.25 outside the X = 32 face rather than sharing the web's depth.
    if (m.level === 2) {
      m.face("carbon", out, [side * 32.25, 0, z], corner(32.25, 7, -1), corner(32.25, 7, 1));
      continue;
    }
    const radial: Vec3 = [0, Math.sin(theta), Math.cos(theta)];
    let a = corner(32, 13.4, -1),
      b = corner(32, 13.4, 1),
      radius = 13.4;
    for (const [x, r, paint] of m.level === 0 ? shoulders : reduced) {
      const c = corner(x, r, 1),
        d = corner(x, r, -1);
      // A decreasing radius always exposes a face towards the viewer, even
      // on the bevel leading inwards. A straight barrel points radially out.
      m.face(paint, r < radius ? out : radial, a, b, c, d);
      a = d;
      b = c;
      radius = r;
    }
    m.face("carbon", out, [side * 40.2, 0, z], a, b);
    if (m.level) continue;
    // One dark slot per flat, entirely within the annular plate. Its radial
    // limits 9 and 10.9 clear both shoulders. Use the central 21 percent of
    // the sector and offset 0.18 above the face to stop depth flicker.
    m.face(
      "trench",
      out,
      corner(36.38, 9, -0.21),
      corner(36.38, 9, 0.21),
      corner(36.38, 10.9, 0.21),
      corner(36.38, 10.9, -0.21),
    );
  }
}

/**
 * @param m - Waist writer. @param id - Link path shared with construction.
 * @param z - Bearing axis in drawing units.
 * Extrude the complete link across X. This keeps actual sky visible between
 * successive links from oblique directions as well as in a side elevation.
 */
function articulation(m: Skin, id: string, z: number): void {
  m.pick(id);
  // At X = ±32 the crosspiece fits between both rails, just one unit
  // inboard of the lower stringer. Both axle ends share that flat seat.
  for (const [i, [u, y]] of link.entries()) {
    const next = link[(i + 1) % link.length];
    if (!next) throw new RangeError("Incomplete articulation outline");
    const [v, h] = next;
    // The contour winds clockwise in the (Z,Y) plane. Its left normal
    // therefore points outwards. The common axle centre can see every
    // edge, including the two concave returns, so a triangle fan is valid.
    m.face(
      "trench",
      [0, v - u, y - h],
      [-32, y, z + u],
      [32, y, z + u],
      [32, h, z + v],
      [-32, h, z + v],
    );
    for (const x of [-32, 32]) m.face("steel", [x, 0, 0], [x, 0, z], [x, y, z + u], [x, h, z + v]);
  }
  for (const side of [-1, 1]) {
    m.pick(id + "." + sideName(side));
    bearing(m, z, side);
  }
}

/**
 * @param m - Waist writer. @param z - Centre of a suspended housing.
 * @param side - X sign of its louvred face. @param key - Local cover variation.
 * The dark grille is set behind a proud metal rim. Its midrib and horizontal
 * bars are planar at inspection distance, with the surrounding ledges in relief.
 */
function grille(m: Skin, z: number, side: number, key: number): void {
  /** @param coat - Inset finish. @param x - Distance from centreline.
   * @param u - Aft edge relative to Z. @param v - Fore edge relative to Z.
   * @param y - Lower edge. @param h - Upper edge. */
  const strip = (coat: Paint, x: number, u: number, v: number, y: number, h: number) => {
    const d = side * x;
    m.face(coat, [side, 0, 0], [d, y, z + u], [d, y, z + v], [d, h, z + v], [d, h, z + u]);
  };
  // Inset the grille by 1.6 on each edge of the body. Stagger the raised
  // slats, centre rib and collar catch by tenths so their triangles do not
  // share a plane. Six bars on a 4.4 pitch fill the 26.8-unit recess.
  strip("carbon", 28.2, -7, 7, -63.7, -36.9);
  strip("steel", 28.44, -0.65, 0.65, -63.6, -37);
  strip("trench", 31.2, -6.5, 6.5, -33.7, -30.3);
  if (m.level) return;
  const x = side * 28;
  for (const u of [-7.55, 7.55])
    m.box("slate", [x - 0.95, -64.7, z + u - 0.56], [x + 0.95, -35.6, z + u + 0.56]);
  for (let i = 0; i < 6; i++) {
    const y = -61 + i * 4.4;
    strip("trench", 28.35, -6.94, 6.94, y, y + 0.9);
  }
  // Exposed brass on roughly one third of the catches breaks up the row.
  // Both sides of a manufactured housing use the same indexing key.
  strip(key < 0.35 ? "gold" : "steel", 31.4, -4.7, -1.3, -33, -31);
}

/**
 * @param m - Waist writer. @param id - Stable housing path.
 * @param z - Housing centre along the lower stringer.
 * @param key - Stable sample in [0,1) for this cover, independent of LOD.
 * Eight separate ventral ends are visible in silhouette. The underside turns
 * inwards along both axes, leaving a set of broad, flat removable covers.
 */
function housing(m: Skin, id: string, z: number, key: number): void {
  m.pick(id);
  if (m.level === 2) {
    // Preserve the pitch, negative space, total drop and mounting height.
    m.box("trench", [-28, -70, z - 8.6], [28, -27, z + 8.6]);
    return;
  }
  // The 18.5-unit collar seats 1.7 into the lower beam. The projecting
  // grille and the 17.2-wide body then step back together by three in X,
  // leaving a 4.6-unit gap between adjacent boxes for the bottom bevel.
  m.box("steel", [-31, -35, z - 9.25], [31, -27.3, z + 9.25]);
  m.box("steel", [-28, -65, z - 8.6], [28, -34, z + 8.6]);
  const covered = m.level === 0 && 100 * key < m.params.panelDensity,
    floor = covered ? -69.5 : -70;
  for (const s of [-1, 1]) {
    const a = s * 28,
      b = s * 23;
    m.face(
      "slate",
      [s, 0, 0],
      [a, -65, z - 8.6],
      [a, -65, z + 8.6],
      [b, floor, z + 7],
      [b, floor, z - 7],
    );
    m.face(
      "trench",
      s > 0 ? bow : aft,
      [-28, -65, z + s * 8.6],
      [28, -65, z + s * 8.6],
      [23, floor, z + s * 7],
      [-23, floor, z + s * 7],
    );
    m.pick(id + "." + sideName(s));
    grille(m, z, s, key);
    m.pick(id);
  }
  m.tile("trench", floor, -23, 23, z - 7, z + 7);
  if (!covered) return;
  // Reserve half a unit for the stack of panels above a recessed floor.
  // Even the lowest vent fins must stay within the same 70-unit drop.
  // Two 18-wide covers centred at ±12 leave a six-unit centre strip.
  // Each has a 12-wide aperture with five equal 2.4-unit louvre pitches.
  for (const s of [-1, 1]) {
    const x = s * 12;
    m.tile("steel", -69.68, x - 9, x + 9, z - 5.8, z + 5.8);
    m.tile("carbon", -69.84, x - 6, x + 6, z - 4.1, z + 4.1);
    for (let i = -2; i <= 2; i++)
      m.tile("slate", -70, x + 2.4 * i - 0.47, x + 2.4 * i + 0.47, z - 4, z + 4);
  }
}

/**
 * @param m - Waist writer. @param seed - Prepared variation key.
 * The spar roots sit at X = ±42, each one unit inside the broad transverse
 * table. The central raised spine and two narrower ducts read from above,
 * where the plating of the large wings hides the mechanical links below.
 */
function table(m: Skin, seed: number): void {
  // The 70-wide central structural tongue is the waist itself. Extend it
  // past both end links to meet the engine block and forecastle. The saddle
  // overlaps the tongue from Y = 19 through 34 and both spar roots laterally.
  m.pick("waist");
  m.box("trench", [-35, 16, -168], [35, 34, -11]);
  m.pick("waist.saddle");
  m.box("steel", [-43, 19, -154], [43, 38, -30]);
  // Fit a 52-unit spine inside the central 70. Its 16-unit ridge leaves
  // two 18-unit shoulders for the ducts and their outboard access plates.
  // At fleet distance collapse lid thickness into the ridge below it.
  m.box("slate", [-26, 33, -165], [26, 39, -14]);
  m.box("trench", [-8, 38.5, -161], [8, m.level === 2 ? 41 : 40.5, -15]);
  if (m.level === 2) return;
  for (const s of [-1, 1]) {
    const x = 15 * s,
      prefix = "waist.saddle." + sideName(s);
    m.pick(prefix + "Duct");
    m.box("steel", [x - 3, 38, -157], [x + 3, 40.3, -17]);
    m.tile("trench", 40.5, x - 1.5, x + 1.5, -155, -18);
    // Cross straps sit above the wing seat but below the central ridge.
    // Each occupies 14.8 of the 17 units between spine and outer saddle
    // edge. The 10.6-wide inset leaves a 2.1-wide reveal on both sides.
    for (const [i, { index, z, site }] of straps.entries()) {
      m.pick(prefix + "Strap" + String(index));
      const key = sample(seed, site),
        cx = s * 34;
      m.box(i % 3 ? "slate" : "steel", [cx - 7.4, 37.7, z], [cx + 7.4, 39.1, z + 16]);
      m.tile("trench", 39.3, cx - 5.3, cx + 5.3, z + 2, z + 12);
      if (m.level || key * 100 >= m.params.panelDensity) continue;
      // The two wings share structural station numbers. Free panel work
      // on a station never changes the neighbouring straps or joints.
      // The 1.86 pitch leaves 0.6 of margin at either end of the vent.
      // The inboard cover can extend by up to five more units along Z
      // without crossing the next strap, even for a sample close to one.
      for (let j = 0; j < 5; j++) {
        const dz = z + 2.6 + 1.86 * j;
        m.tile("steel", 39.5, cx - 5, cx + 5, dz, dz + 0.72);
      }
      m.tile("ash", 39.4, cx - 6, cx + 6, z + 13.2, z + 14.1);
      const rail = 22 * s;
      m.box("steel", [rail - 2.9, 38.7, z + 2], [rail + 2.9, 40.2, z + 11 + key * 5]);
      m.tile("slate", 40.4, rail - 2, rail + 2, z + 4, z + 9);
    }
  }
  for (const [i, { id, z }] of lids.entries()) {
    m.pick(id);
    // The face reaches Y = 41 at all levels. With fine insets present the
    // backing steps down twice by 0.16 to make room for the lip and seal.
    m.tile(i % 4 ? "steel" : "slate", m.level ? 41 : 40.66, -7.3, 7.3, z, z + 11.2);
    if (m.level) continue;
    m.tile("trench", 40.82, -4.5, 4.5, z + 1.1, z + 8.5);
    m.tile("slate", 41, -3.8, 3.8, z + 1.7, z + 3.9);
  }
}

/**
 * Draw the full-width open neck joining the two armoured hulls.
 * @param m - This part's two-pass writer. Length and beam are applied there.
 * @param seed - Prepared key used only on local fittings.
 * The two rows have independent periods. The five load paths span the open
 * waist, while the eight lower boxes continue under the ends of both hulls.
 */
export function waist(m: Skin, seed: number): void {
  table(m, seed);
  // The beam runs from the aft hull overlap to seven units inside the
  // forebody. Its 11-unit depth gives each link and hanging box a seat.
  // At near and middle levels a 5.3-unit belt projects one unit each side.
  m.pick("waist.stringer");
  m.box("trench", [-33, -29, -168], [33, -18, 7]);
  if (m.level < 2) m.box("steel", [-34, -26, -166], [34, -20.7, 6]);
  for (const { id, z } of links) articulation(m, id, z);
  for (const { id, z, site } of boxes) housing(m, id, z, sample(seed, site));
}
