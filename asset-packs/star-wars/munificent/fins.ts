import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow } from "../cruiser/mesh";
import type { AddPart } from "./features";
import type { MunificentParameters } from "./parameters";
import { sample, type Paint, type Skin } from "./skin";

// The exposed roots have slightly different datums in the side elevation.
// A positive pole climbs toward the dorsal tip. A negative one descends.
// At full scale their extremes are therefore 55+83=138 and -54-83=-137.
const blades = [
  ["fins.upper", 1, 55],
  ["fins.lower", -1, 54],
] as const;
type Blade = (typeof blades)[number];

/** @param p - Validated height in percent of the nominal 83-unit projection.
 * @param blade - Stable ID, outward direction and unsigned root height.
 * @returns A map from local drawing height to signed ship Y, used for both
 * component poses and triangle positions. Only the exposed section stretches.
 * Scaling the foot would pull it out of the engine room on tall variants.
 */
function elevation(p: MunificentParameters, blade: Blade) {
  const [, pole, datum] = blade;
  const stretch = p.finHeight / 100;
  /** @param h - Signed drawing height from the root, positive outside.
   * @returns Ship-space Y before the common length conversion.
   */
  return (h: number) => pole * (datum + (h > 0 ? h * stretch : h));
}

// Four evenly spaced dark bands fit the 38-unit neck, leaving two units for
// the lower joint. Each end follows its own rake. The slight negative shift
// tracks the station changes (-1 aft, -4 forward) over a 9/38 span. The
// aft ends start just inside the edge at -263, while the forward ends stop
// short of the eight-unit spar. Reserve one address for each of eight studs.
const ribs = Array.from({ length: 4 }, (_, row) => ({
  suffix: ".rib" + String(row),
  h: 15 + 9 * row,
  start: -262.8 - row * 0.23,
  end: -217.5 - row * 0.94,
  address: 45000 + row * 8,
}));
// The six small projections on the leading edge follow the spacing of the
// reference. A slope of -0.1 approximates the spar's -4/38 rake. The two
// units of extra length on the buried side ensure contact even where the
// angle changes. The highest tab is three units shorter to clear the rim.
const tabs = [10, 20, 31, 42, 50, 74].map((h, i) => ({
  suffix: ".tab" + String(i),
  h,
  z: -207.5 - 0.1 * h,
  reach: h === 74 ? 6 : 9,
}));

/** @param add - Parent-aware construction writer, before conversion to metres.
 * @param p - Exact assignment, including the height shared by both blades.
 * @returns Nothing. Declares stable positions in the actual scaled drawing.
 * Each rib retains a flush surface at distance. The thin independent tabs
 * end at middle range, so distant rays can only hit the plate behind them.
 */
export function finParts(add: AddPart, p: MunificentParameters): void {
  for (const blade of blades) {
    const [id] = blade;
    const y = elevation(p, blade);
    // The root and crown pivots are inside their respective masses in
    // broadside. The rib and tab origins use half their local thickness
    // (5.8 and 1.28) and the midpoint of their individual chord limits.
    add(id, "TailFin", [0, y(29), -237], ["steel", "slate", "trench", "carbon", "ash"]);
    add(
      id + ".crown",
      "FinCrown",
      [0, y(67), -242],
      ["ash", "steel", "slate", "gold", "dusk", "shell", "ceramic", "pale"],
    );
    for (const { suffix, h, start, end } of ribs) {
      add(
        id + suffix,
        "FinRib",
        [0, y(h + 2.9), (start + end) / 2],
        ["slate", "steel", "ash", "trench", "dusk"],
      );
    }
    for (const { suffix, h, z, reach } of tabs) {
      add(id + suffix, "FinVane", [0, y(h + 0.64), z + (reach - 2) / 2], ["steel"], 1);
    }
  }
}

/** A fin section in the unscaled side elevation. The plate chord runs along Z.
 * Heights are distances from the exposed root, including on the lower fin.
 * A negative height is a buried mounting surface and stays fixed to its deck.
 */
type Station = readonly [height: number, halfWidth: number, trailing: number, leading: number];

/** @param m - Fin assembly, already scaled to the ship by the mesh writer.
 * @param frame - Upper or lower centreline frame from the side elevation.
 * @param seed - Prepared variation, used only for optional cover plates.
 * @returns Nothing. Adds one stepped fin and its fixed mounting foot.
 */
function blade(m: Skin, frame: Blade, seed: number): void {
  const [id, pole] = frame;
  const y = elevation(m.params, frame);
  const tip: Vec3 = [0, pole, 0];

  /** @param metal - Visible finish of the strip.
   * @param root - Section nearer the ship. @param end - Section nearer the tip.
   * @returns Nothing. Join corresponding corners without internal caps. The explicit outward
   * references let the writer reverse the lower fin without reflecting its Z rake.
   */
  function course(metal: Paint, root: Station, end: Station): void {
    const [h, w, a, b] = root,
      [k, v, c, d] = end;
    for (const s of [-1, 1]) {
      m.face(
        metal,
        [s, 0, 0],
        [s * w, y(h), a],
        [s * w, y(h), b],
        [s * v, y(k), d],
        [s * v, y(k), c],
      );
    }
    m.face("steel", aft, [-w, y(h), a], [w, y(h), a], [v, y(k), c], [-v, y(k), c]);
    m.face("slate", bow, [-w, y(h), b], [w, y(h), b], [v, y(k), d], [-v, y(k), d]);
  }

  // The shoulder steps are real changes in section. In broadside the narrow
  // dark throat and the abrupt overhang above it distinguish these plates from
  // ordinary swept wings, even after the individual service panels disappear.
  // The wider 29-unit mounting block clears the 38-unit hood gap. The upper
  // foot beds 24 units below its root into the pedestal. Eleven suffice for
  // the lower keel plate. In elevation the fairing narrows at 12, the waist
  // extends to 51, and the crown spans the last 31 units. The short steps
  // either side of those transitions and the rim bevel are artistic relief.
  // The side view establishes the chord. The buried 75-unit chord tapers
  // to 64 at the deck and roughly 54 aloft. Thickness comes from the aft
  // view, with about two units removed per face to recess the ribbed waist.
  const foot: Station = [pole > 0 ? -24 : -11, 14.5, -276, -201];
  const root: Station = [0, 14.5, -271, -207];
  const collar: Station = [12, 11, -263.6, -208];
  const throat: Station = [13, 8.6, -263, -209];
  const lintel: Station = [51, 8.6, -264, -213];
  const shoulder: Station = [52, 10.6, -266, -213];
  const crown: Station = [80, 10.6, -270, -215];
  const rim: Station = [81.4, 11, -270.4, -215];
  const cap: Station = [83, 10, -270, -215.4];
  m.pick("fins");
  course("steel", foot, root);
  m.pick(id);
  course("ash", root, collar);
  course("trench", collar, throat);
  course("carbon", throat, lintel);
  course("steel", lintel, shoulder);
  m.pick(id + ".crown");
  course("ash", shoulder, crown);
  course("slate", crown, rim);
  course("steel", rim, cap);
  // Keep the gold end plate on the actual tip plane. Two units of each side
  // form the dark rails. Painting adjacent rectangles avoids coplanar overlays
  // and keeps the declared height exact at the shortest and tallest settings.
  if (m.level === 2) m.tile("gold", y(83), -10, 10, -270, -215.4, tip);
  else {
    m.tile("steel", y(83), -10, -8, -270, -215.4, tip);
    m.tile("steel", y(83), 8, 10, -270, -215.4, tip);
    m.tile("gold", y(83), -8, 8, -270, -243, tip);
    m.tile("ash", y(83), -8, 8, -243, -241, tip);
    m.tile("gold", y(83), -8, 8, -241, -215.4, tip);
  }

  /** @param metal - Panel finish. @param x - Unsigned offset from the median plane.
   * @param h - Bottom of the panel. @param k - Top of the panel.
   * @param a - Trailing edge at the bottom. @param b - Leading edge at the bottom.
   * @param rake - Shift of the upper edge in Z.
   * @returns Nothing. Replicate on the two visible faces.
   * Use only on the constant-width parts, where one offset fits both ends.
   */
  function panel(
    metal: Paint,
    x: number,
    h: number,
    k: number,
    a: number,
    b: number,
    rake = 0,
  ): void {
    for (const s of [-1, 1]) {
      const u = s * x;
      m.face(
        metal,
        [s, 0, 0],
        [u, y(h), a],
        [u, y(h), b],
        [u, y(k), b + rake],
        [u, y(k), a + rake],
      );
    }
  }

  // The leading spar bridges the waist. Its broad, uninterrupted light edge
  // ties the two wide ends together even when viewed nearly along the beam.
  // Offsets of 0.21–0.24 beyond the 8.6 half-width separate the finishes
  // from the throat. A 5.8 band leaves 3.2 of every nine units in shadow.
  m.pick(id);
  panel("ash", 8.84, 13, 51, -217, -209, -4);
  for (const { suffix, h, start, end } of ribs) {
    m.pick(id + suffix);
    // At distance keep the alternating values, dispensing with the upstands.
    panel("slate", 8.81, h, h + 5.8, start, end, -0.24);
  }
  if (m.level === 2) return;

  // Three 16-unit panels leave half-unit joints on each face of the cap.
  // Their two rows approximate the small backward sweep of the chord ends.
  // The 0.7-unit lower margin, 0.6 seam and 0.7 upper margin leave space
  // for a shallow strip and a taller field. A single forward ceramic plate
  // catches the highlight. All six stay 0.16 above the 10.6 half-width.
  m.pick(id + ".crown");
  for (let col = 0; col < 3; col++) {
    const a = -265 + 16.5 * col;
    panel(col === 1 ? "dusk" : "shell", 10.76, 52.7, 62, a, a + 16, -0.8);
    panel(col === 2 ? "ceramic" : "shell", 10.76, 62.6, 79.3, a - 0.8, a + 15.2, -1.4);
  }
  // The small extensions face forward on both plates, an important cue
  // when the vessel is viewed end-on. Keep their roots in the tapered edge.
  for (const { suffix, h, z, reach } of tabs) {
    m.pick(id + suffix);
    // A 1.28-unit tab still has a positive thickness after the minimum
    // 65 percent stretch. Six units across keeps it narrower than the
    // leading edge. Sort both Y endpoints for the reflected blade.
    const a = y(h),
      b = y(h + 1.28);
    m.box("steel", [-3, Math.min(a, b), z - 2], [3, Math.max(a, b), z + reach]);
  }
  if (m.level === 1) return;

  // At close range the ribs wrap around the aft edge. Only the projecting
  // stock needs closed sides, while the thin inset grilles are single facets.
  // Each 1.5-unit ledge projects 1.15 beyond the throat, with its light
  // edge another 0.16 above that. The dark grille and its bright centreline
  // sit inside the 5.8 band, behind the fasteners at 9.18. The forward
  // inset follows the spar's slope over 6.9 units (6.9 * -4/38 ≈ -0.73).
  const density = m.params.panelDensity / 100;
  for (const { suffix, h, start, end, address } of ribs) {
    m.pick(id + suffix);
    const a = y(h - 1.2),
      b = y(h + 0.3);
    m.box("steel", [-9.75, Math.min(a, b), start - 1.5], [9.75, Math.max(a, b), end]);
    panel("ash", 9.91, h - 0.95, h - 0.2, start - 0.85, end - 1.2);
    panel("trench", 8.99, h + 1.45, h + 3.87, start + 1.35, end - 0.9);
    panel("steel", 9.03, h + 2.7, h + 3.42, start + 2.1, end - 1.4);
    panel("dusk", 9.06, h + 0.3, h + 7.2, end + 1.4, end + 6.5, -0.73);
    // Address the fasteners in physical row order. Removing one cannot
    // reshuffle the others between the count and fabrication passes. Eight
    // narrow heads at five-unit pitch leave both ends of the grille clear.
    for (let i = 0; i < 8; i++) {
      if (sample(seed, address + i) >= density) continue;
      const z = start + 3.4 + i * 5;
      panel(i % 3 ? "slate" : "ash", 9.18, h + 1, h + 4.45, z, z + 0.86);
    }
  }
  // One continuous rail beside the recess and two engraved lines across the
  // tapered crown. A shifted edge follows the slight aft lean of the cap.
  // The paired engraved lines occupy a 1.32-unit band at mid-height.
  m.pick(id);
  panel("steel", 9.24, 13.3, 50.7, -216.8, -215.8, -3.9);
  m.pick(id + ".crown");
  panel("slate", 10.94, 67.3, 67.87, -267.5, -214.8);
  panel("pale", 10.94, 68, 68.62, -267.5, -214.8);
  // Nine small repair plates fit the cap with a 0.61-unit seam between
  // neighbours. Their address range starts above the last waist fastener.
  // The raised 0.74-unit catch stays inside its own three-unit cover.
  for (let i = 0; i < 9; i++) {
    if (sample(seed, 45100 + i) >= density) continue;
    const z = -266.3 + 5.47 * i;
    panel(i % 3 ? "ash" : "dusk", 10.97, 75.6, 78.6, z, z + 4.86, -0.31);
    panel("steel", 11.12, 76, 76.74, z + 0.52, z + 2.6);
  }
}

/** @param m - Whole centreline fin assembly. @param seed - Prepared detail key.
 * @returns Nothing. Both feet keep their own attachment height across all LODs.
 * The independent panel addresses let one fin retain a repair the other lacks.
 */
export function fins(m: Skin, seed: number): void {
  blade(m, blades[0], seed);
  // A fixed nonzero salt changes the lower repair pattern independently
  // of the drawing order. It has no effect on station or component IDs.
  blade(m, blades[1], seed ^ 0x5ea3);
}
