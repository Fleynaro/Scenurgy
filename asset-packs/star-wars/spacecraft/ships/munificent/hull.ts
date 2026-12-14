import type { Vec3 } from "@scenurgy/contracts";
import { bow, aft } from "../cruiser/mesh";
import type { AddPart } from "./features";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";

// Each section records Z, horizontal half-width, bottom Y and top Y. The
// central box girder touches the command spine at 28, then falls well below
// the two curling leaves. It stops before the tips so light can pass through.
type Frame = readonly [z: number, half: number, floor: number, roof: number];
const girder: readonly Frame[] = [
  [-16, 34, -21, 28],
  [8, 63, -24, 28],
  [47, 97, -24, 28],
  [128, 109, -23, 28],
  [210, 95, -23, 28],
  [272, 70, -21, 28],
  [324, 42, -18, 28],
  [344, 34, -15, 28],
  [378, 24, -11, 18],
  [397, 11, -7, 10],
  [407, 3, -4, 3],
];
// Digitized from the side profile. The lower shell recedes upwards to a thin
// blade. Its trailing notch opens below the exposed rows of service conduits.
const blade: readonly Frame[] = [
  [67, 50, -42, -36],
  [89, 65, -56, -36],
  [155, 68, -56, -36],
  [251, 58, -53, -36],
  [312, 43, -50, -36],
  [365, 26, -44, -36],
  [418, 3, -37, -35],
];
// A second, shorter lip continues the row of eight boxes under the waist.
const chin: readonly Frame[] = [
  [0, 22, -70, -46],
  [38, 33, -70, -46],
  [66, 26, -65, -47],
  [86, 6, -51, -48],
];
// In section two bevels remove the hard corners from an otherwise planar
// girder. The signs of the normals come from the winding of this perimeter.
const edge: readonly (readonly [number, number])[] = [
  [-0.72, 1],
  [0.72, 1],
  [1, 0.7],
  [1, 0.23],
  [0.78, 0],
  [-0.78, 0],
  [-1, 0.23],
  [-1, 0.7],
];

/**
 * @param m - Forebody writer.
 * @param rows - Ordered longitudinal frames of a single, closed shell.
 * @param top - Paint seen through the slot.
 * @param flank - Recessed edge finish.
 * @param belly - Bottom armour, exposed when the ship banks.
 */
function loft(m: Skin, rows: readonly Frame[], top: Paint, flank: Paint, belly: Paint): void {
  const point = ([z, w, y, h]: Frame, [u, v]: readonly [number, number]): Vec3 => [
    u * w,
    y + (h - y) * v,
    z,
  ];
  for (const [i, a] of rows.entries()) {
    const b = rows[i + 1];
    if (!b) break;
    for (const [j, v] of edge.entries()) {
      const w = edge[(j + 1) % edge.length];
      if (!w) throw new RangeError("Missing girder edge");
      // Clockwise XY outline. Its left perpendicular is outside the solid.
      const n: Vec3 = [v[1] - w[1], w[0] - v[0], 0];
      const colour = j === 0 ? top : j === 4 ? belly : j % 2 === 0 ? flank : "steel";
      m.face(colour, n, point(a, v), point(a, w), point(b, w), point(b, v));
      if (!i) m.face(flank, aft, point(a, v), point(a, w), [0, (a[2] + a[3]) / 2, a[0]]);
      if (i === rows.length - 2)
        m.face(flank, bow, point(b, v), point(b, w), [0, (b[2] + b[3]) / 2, b[0]]);
    }
  }
}

// These datums correspond to physical breaks in the side elevation. The
// three forward pairs remain as visible connections through the keel gap.
const feet = [23, 55, 103, 161, 221, 277];
const sideName = (s: number) => (s < 0 ? "port" : "starboard");

/** @param add - Declare hardpoints and exposed equipment before any tessellation. */
export function hullParts(add: AddPart): void {
  add("hull.bay", "ForedeckRecess", [0, 30, 320], ["carbon", "trench", "steel", "slate"]);
  for (const s of [-1, 1])
    add(
      "hull.bay." + sideName(s),
      "ForeRail",
      [s * 9, 37, 358],
      ["steel", "slate", "ash", "trench"],
    );
  add(
    "hull.keel",
    "ServiceKeel",
    [0, -46, 180],
    ["steel", "ash", "slate", "trench", "carbon", "dusk"],
  );
  add("hull.keel.dock", "ServiceCollar", [0, -58, 145], ["steel", "ash", "trench", "window"]);
  add("hull.chin", "VentralFairing", [0, -56, 40], ["steel", "ash", "slate", "carbon"]);
  for (const [i, z] of feet.entries())
    add("hull.web" + String(i), "KeelWeb", [0, -31, z], ["steel", "ash", "slate", "trench"]);
  for (const s of [-1, 1]) {
    const key = "hull." + sideName(s);
    add(
      key,
      "LongitudinalGirder",
      [s * 87, -3, 134],
      ["steel", "trench", "slate", "window", "ash", "carbon", "dusk"],
    );
    add(
      key + ".hub",
      "OutboardHub",
      [s * 72, -14, 262],
      ["ash", "slate", "steel", "carbon", "trench"],
    );
    for (let i = 0; i < 2; i++)
      add(
        key + ".rail" + String(i),
        "ForeRail",
        [s * 55, 2 - i * 18, 307],
        ["steel", "ash", "slate", "trench"],
      );
  }
}

/**
 * @param m - Current writer.
 * @param id - Stable side path.
 * @param s - Reflection about the centreline.
 * The wheel-like outer covers sit just below the lip near the forward break
 * of the spine. Concentric faces use one ring of vertices per radius step.
 */
function hub(m: Skin, id: string, s: number): void {
  m.pick(id + ".hub");
  const steps = m.level === 0 ? 24 : m.level === 1 ? 12 : 8;
  const axis: Vec3 = [s, 0, 0];
  // From the buried hub to the inner dark plug. Differences in axial height
  // create a narrow highlight without an extra cylinder hidden behind it.
  const profile: readonly (readonly [number, number, Paint])[] = [
    [48, 20, "steel"],
    [76, 20, "slate"],
    [81, 18, "ash"],
    [81, 15, "trench"],
    [78, 14, "steel"],
    [78, 8, "slate"],
    [82, 6, "carbon"],
  ];
  for (let j = 0; j < steps; j++) {
    const p = (x: number, r: number, i: number): Vec3 => {
      const t = (i * Math.PI * 2) / steps;
      return [x * s, -14 + r * Math.cos(t), 262 + r * Math.sin(t)];
    };
    for (const [k, [x, r, colour]] of profile.entries()) {
      const end = profile[k + 1];
      if (!end) {
        m.face(colour, axis, p(x, r, j), p(x, r, j + 1), p(x, 0, 0));
        continue;
      }
      const [a, b] = end;
      // When the axial coordinate decreases the wall faces the cavity.
      const t = ((j + 0.5) * Math.PI * 2) / steps;
      m.face(
        colour,
        [s * (r - b), (a - x) * Math.cos(t), (a - x) * Math.sin(t)],
        p(x, r, j),
        p(x, r, j + 1),
        p(a, b, j + 1),
        p(a, b, j),
      );
    }
  }
}

/**
 * @param m - Writer of the low, exposed layers.
 * @param s - Port or starboard reflection.
 * @param seed - Local variation key for service access covers.
 */
function side(m: Skin, s: number, seed: number): void {
  const id = "hull." + sideName(s);
  m.pick(id);
  // Keep all station distances positive in the drawing. Swap interval ends
  // when reflecting a box so the writer sees increasing bounds on both sides.
  const stock = (
    colour: Paint,
    x: number,
    w: number,
    y: number,
    h: number,
    z: number,
    f: number,
  ) => {
    m.box(colour, [s * x - w, y, z], [s * x + w, h, f]);
  };
  stock("trench", 95, 17, -12, 9, 5, 217);
  stock("steel", 79, 15, -12, 9, 177, 263);
  // Upper brackets meet the lining at the shoulders but stop inside the
  // decreasing beam. Their spacing also leaves a clear view down the slot.
  for (const z of [30, 78, 126, 179, 222, 274]) {
    const reach = z < 200 ? 126 : z < 250 ? 112 : 87;
    stock("steel", reach * 0.61, reach * 0.39, 6, 26, z, z + 8);
  }
  if (m.level < 2) {
    for (let i = 0; i < 3; i++) {
      const y = 6 - 7 * i;
      stock(i === 1 ? "carbon" : "slate", 113, 2.3, y - 2.5, y + 1, 9, 216);
    }
    for (let i = 0; i < 14; i++) {
      const z = 11 + 14 * i;
      stock("steel", 114, 3, -11, 9, z, z + 3);
      const x = s * 115.6;
      m.face(
        "window",
        [s, 0, 0],
        [x, -2, z + 4],
        [x, -2, z + 10],
        [x, 0.1, z + 10],
        [x, 0.1, z + 4],
      );
      if (m.level || 100 * sample(seed, 32 + i) >= m.params.panelDensity) continue;
      stock(i % 2 ? "ash" : "slate", 116, 2, -8, 7, z, z + 1.5);
      stock("trench", 117, 2, -5, 3, z - 0.7, z + 2.8);
    }
  }
  hub(m, id, s);
  // Twin horizontal rails terminate short of the forward blade. Both belong
  // to the same broadside but keep their own hit ranges through all LODs.
  for (let i = 0; i < 2; i++) {
    m.pick(id + ".rail" + String(i));
    const y = 2 - i * 18;
    stock("steel", 55, 4, y - 3, y + 3, 257, 356);
    if (m.level === 2) continue;
    stock("ash", 55, 3.5, y + 2, y + 4, 263, 353);
    for (let j = 0; j < 5; j++) {
      const z = 275 + 18 * j;
      stock(j % 2 ? "slate" : "trench", 55, 5, y - 4, y + 4, z, z + 4);
    }
  }
}

/**
 * @param m - Central full-width assembly.
 * @param seed - Key used only for free surface details.
 * The deck and two ventral lips stay separate. Filling the space between
 * them with a single hull would erase the deep shadow under the nose.
 */
export function hull(m: Skin, seed: number): void {
  loft(m, girder, "steel", "trench", "carbon");
  forebay(m);
  m.pick("hull.keel");
  loft(m, blade, "trench", "steel", "slate");
  if (m.level < 2) {
    for (const s of [-1, 1]) {
      // Independent armour skids under the flat portion of the keel.
      const x = 31 * s;
      m.box("steel", [x - 9, -57, 94], [x + 9, -48, 238]);
      for (let i = 0; i < 12; i++) {
        const z = 97 + i * 11;
        m.tile(i % 4 ? "slate" : "ash", -57.3, x - 8, x + 8, z, z + 9);
      }
    }
  }
  m.pick("hull.keel.dock");
  // The clear face at -60 is a real attachment surface shared across levels.
  m.box("steel", [-18, -59, 126], [18, -53, 164]);
  m.box("ash", [-14, -60, 131], [14, -58, 159]);
  if (!m.level) {
    for (const x of [-16, 16])
      for (let i = 0; i < 6; i++) {
        const z = 130 + i * 5;
        m.tile("window", -59.15, x - 1, x + 1, z, z + 2.4);
      }
  }
  m.pick("hull.chin");
  loft(m, chin, "carbon", "steel", "ash");
  for (const [i, z] of feet.entries()) {
    m.pick("hull.web" + String(i));
    const bottom = z < 70 ? -50 : -40;
    const width = z < 70 ? 19 : 37;
    m.box("steel", [-width, bottom, z - 5], [width, -14, z + 5]);
    if (m.level === 2) continue;
    m.box("slate", [-width - 2, bottom + 2, z - 6], [width + 2, bottom + 6, z + 6]);
    if (!m.level)
      for (const s of [-1, 1]) {
        const x = s * (width + 1);
        m.box("ash", [x - 1, bottom + 4, z - 4], [x + 1, -16, z + 1]);
      }
  }
  side(m, -1, seed);
  side(m, 1, seed ^ 0x3294);
}

/**
 * @param m - Forebody writer with an already closed girder.
 *
 * Equipment below the observation deck is visible from ahead, particularly
 * through the gap between the tips. A dark recess and paired rails follow
 * the falling roof. Lifting a horizontal box here would leave its forward
 * end suspended in space when the roof drops from +28 to +18.
 */
function forebay(m: Skin): void {
  m.pick("hull.bay");
  m.box("trench", [-19, 26, 294], [19, 32, 344]);
  m.tile("carbon", 32.15, -15, 15, 300, 341);
  if (m.level < 2) {
    // The sill stops before the taper of the girder's next cross section.
    // Recessed louvers occupy a single finish batch with the side fittings.
    for (let i = 0; i < 8; i++) {
      const z = 302 + i * 5;
      m.box("steel", [-14, 32, z], [14, 34.5, z + 2.5]);
      if (!m.level) m.tile("slate", 34.6, -12, 12, z + 0.2, z + 0.9);
    }
  }
  // Pair a dark panel with a light rib on the slope. A small standoff at
  // the point farthest from the eye prevents the two metals from flickering.
  for (const s of [-1, 1]) {
    const x = s * 9;
    const ramp = (coat: Paint, w: number, lift: number) => {
      m.face(
        coat,
        [0, 1, 0],
        [x - w, 28 + lift, 344],
        [x + w, 28 + lift, 344],
        [x + w, 18 + lift, 378],
        [x - w, 18 + lift, 378],
      );
    };
    ramp("carbon", 6, 0.25);
    ramp("slate", 1.4, 0.55);
    m.pick("hull.bay." + sideName(s));
    // The two elevated runners are silhouette details. Attach both to the
    // rear pedestal and let the narrow tips continue above the roof break.
    m.box("steel", [x - 3, 29, 300], [x + 3, 40, 334]);
    m.box("slate", [x - 1.35, 36, 330], [x + 1.35, 39, 404]);
    if (m.level < 2) {
      m.box("ash", [x - 1, 39, 331], [x + 1, 39.5, 400]);
      for (let i = 0; i < 4; i++) {
        const z = 331 + 9 * i;
        m.box("trench", [x - 2.3, 35.2, z], [x + 2.3, 40.2, z + 3.4]);
      }
    }
    m.pick("hull.bay");
  }
}
