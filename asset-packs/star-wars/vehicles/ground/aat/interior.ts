import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { fore, side } from "../../../shared/deck-vehicle/skin";
import { local, type Kit } from "./shell";
import { cushion } from "./upholstery";

/** The section drawing is approximate. Fit each chair to the *inside*
 * of the surveyed shell. An observer chair has less headroom than a pilot
 * chair and uses a shorter seat pan and back rather than scaling a prop.
 * @param m - Local material writer. @param name - Semantic stem.
 * @param x - Lateral centre. @param floor - Tread height. @param z - Fore/aft
 * centre. @param width - Pan width. @param rise - Clear space to cushion.
 * @param back - Back shell above the cushion. @param detail - Pad trim.
 * @param steps - Rolled edge samples. */
function chair(
  m: Kit,
  name: string,
  x: number,
  floor: number,
  z: number,
  width: number,
  rise: number,
  back: number,
  detail: boolean,
  steps: number,
) {
  const id = "cabin." + name;
  const y = floor + rise;
  m.partId(id, "chair");
  m.box(local(x, floor + rise / 2, z), [width * 0.47, rise, 0.21], "dark");
  m.box(local(x, floor + 0.023, z), [width * 0.86, 0.046, 0.304], "gloss");
  m.box(local(x, y, z), [width, 0.06, 0.36], "strut");
  m.box(local(x, y + back / 2, z - 0.178), [width, back + 0.036, 0.06], "strut");
  m.partId(id + ".squab", "pad");
  cushion(m, local(x, y + 0.053, z + 0.018), [width * 0.91, 0.074, 0.319], 0.029, steps);
  m.partId(id + ".back", "pad");
  cushion(
    m,
    local(x, y + back * 0.51, z - 0.126),
    [width * 0.91, back * 0.83, 0.061],
    0.026,
    steps,
  );
  if (m.lod === 2) return;
  for (const k of [-1, 1]) {
    if (m.p.armrests) {
      m.partId(id + (k === 1 ? ".right" : ".left"), "rest");
      const dx = x + k * (width / 2 - 0.014);
      m.box(local(dx, y + 0.087, z - 0.024), [0.045, 0.155, 0.055], "gloss");
      cushion(m, local(dx, y + 0.177, z + 0.02), [0.052, 0.037, 0.251], 0.018, steps);
    }
    if (!detail) continue;
    m.partId(id + (k === 1 ? ".rightSeam" : ".leftSeam"), "seam");
    m.box(
      local(x + k * width * 0.296, y + back * 0.6, z - 0.094),
      [0.01, back * 0.61, 0.01],
      "joint",
    );
  }
  if (detail) {
    m.partId(id + ".head", "pad");
    cushion(m, local(x, y + back * 0.93, z - 0.102), [width * 0.62, 0.077, 0.075], 0.028, steps);
    m.partId(id + ".welt", "seam");
    m.box(local(x, y + 0.055, z + 0.178), [width * 0.82, 0.009, 0.005], "joint");
  }
}

/** @param m - Current vehicle. @param path - Unique instrument enclosure.
 * @param x - Across. @param y - Centre elevation. @param z - Front plane.
 * @param width - Unit breadth. @param h - Full height. @param detail -
 * Fine segmentation. Generic light bars, raised buttons and separate
 * brows. The panel faces the seat, not an exterior observer. */
function dash(
  m: Kit,
  path: string,
  x: number,
  y: number,
  z: number,
  width: number,
  h: number,
  detail: boolean,
) {
  const id = "cabin." + path;
  m.partId(id, "dash");
  m.box(local(x, y, z + 0.055), [width, h, 0.124], "strut");
  m.box(local(x, y + h * 0.464, z - 0.007), [width * 1.03, h * 0.14, 0.081], "gloss");
  m.partId(id + ".screen", "display");
  m.box(local(x, y, z - 0.014), [width * 0.92, h * 0.73, 0.025], "joint");
  m.partId(id + ".status", "eye");
  const count = m.lod === 2 ? 1 : m.p.lamps;
  for (let i = 0; i < count; i++) {
    const dx = x + width * ((i + 0.5) / count - 0.5) * 0.804;
    const a = 0.135 + 0.25 * (0.5 + 0.5 * Math.sin(1.81 * i + m.p.seed));
    m.box(
      local(dx, y + h * (a * 0.5 - 0.121), z - 0.031),
      [(width * 0.55) / count, h * a, 0.015],
      "light",
    );
  }
  if (!detail) return;
  m.partId(id + ".buttons", "panel");
  for (let j = 0; j < 8; j++) {
    const swatch = j % 3 === 1 ? "trim" : "gloss";
    m.box(
      local(x + ((j - 3.5) * width) / 10, y - 0.262 * h, z - 0.039),
      [width / 14, 0.126 * h, 0.027],
      swatch,
    );
  }
}

/** @param m - Current occurrence. @param detail - Extra shoulder fittings.
 * @param steps - Rolled edge samples for the upper cushion.
 * The upper deck is a U, not one slab across the hatchway. Its 0.58 m
 * passage is aligned to the same Z=-4.96…-4.37 planes as the survey cut.
 * Tread Y=3.075 is slightly proud of the underlying 3.042 m belt. */
function gallery(m: Kit, detail: boolean, steps: number) {
  m.partId("cabin.upper", "deck");
  m.box(local(0, 3.052, -5.412), [1.36, 0.046, 0.904], "strut", true);
  for (const k of [-1, 1]) {
    const sideKey = k === 1 ? "right" : "left";
    m.partId("cabin.upper." + sideKey, "deck");
    m.box(local(k * 0.485, 3.052, -4.665), [0.39, 0.046, 0.59], "strut", true);
    m.partId("cabin.upper." + sideKey + ".sill", "frame");
    m.box(local(k * 0.313, 3.085, -4.665), [0.044, 0.024, 0.59], "gloss");
    // Separate instrument pods sit *beside* the downward opening.
    m.partId("cabin.upper." + sideKey + ".base", "case");
    m.box(local(k * 0.506, 3.207, -4.882), [0.268, 0.29, 0.404], "dark");
    dash(m, "upper." + sideKey + ".pod", k * 0.503, 3.43, -4.972, 0.264, 0.188, detail);
    if (m.lod !== 2) {
      m.partId("cabin.upper." + sideKey + ".grab", "rail");
      m.box(local(k * 0.383, 3.501, -4.79), [0.026, 0.239, 0.026], "gloss");
      m.box(local(k * 0.383, 3.62, -4.86), [0.026, 0.029, 0.171], "strut");
    }
  }
  m.partId("cabin.upper.aft", "lining");
  m.box(local(0, 3.365, -5.81), [1.15, 0.589, 0.081], "strut");
  if (m.lod !== 2) {
    m.partId("cabin.upper.rows", "grille");
    for (let i = 0; i < 6; i++)
      m.box(local(0, 3.247 + i * 0.058, -5.761), [0.93, 0.016, 0.022], "joint");
  }
  chair(m, "observer", 0, 3.075, -5.287, m.p.seatWidth, 0.171, 0.36, detail, steps);
}

/** @param m - Native occurrence. @param detail - Fine wall conduits.
 * Narrowing aft floor follows the rise in the source skin. The stepped
 * passage avoids both a flat floor poking through the underside and a
 * false upper room disconnected from the lower deck. */
function passage(m: Kit, detail: boolean) {
  m.partId("cabin.floor", "deck");
  m.box(local(0, 1.297, -1.021), [1.17, 0.087, 1.676], "strut", true);
  m.box(local(0, 1.485, -2.0), [1.632, 0.082, 0.866], "strut", true);
  m.partId("cabin.foreStep", "stair");
  m.box(local(0, 1.39, -1.506), [0.835, 0.11, 0.161], "detail", true);
  for (let i = 0; i < 6; i++) {
    const z = -2.556 - i * 0.253,
      y = 1.598 + 0.099 * i;
    m.partId("cabin.step" + String(i), "stair");
    m.box(local(0, y - 0.0495, z), [0.843, 0.099, 0.254], "strut", true);
    if (m.lod !== 2) m.box(local(0, y + 0.002, z + 0.092), [0.766, 0.008, 0.034], "joint");
  }
  m.partId("cabin.passage", "lining");
  for (const k of [-1, 1]) {
    if (m.p.section && k === 1) continue;
    const wall = k === 1 ? "right" : "left";
    const path = "cabin.passage." + wall;
    m.partId(path, "lining");
    for (let i = 0; i < 4; i++) {
      // A stepped insulated lining follows tread height. It skirts a
      // flared skin and stops before the upper deck's rectangular throat.
      const z = -2.82 - 0.35 * i;
      const y = 2.141 + 0.14 * i;
      m.box(local(k * 0.485, y, z), [0.038, 0.82, 0.347], "strut");
      if (m.lod === 2) continue;
      m.partId(path + ".joint" + String(i), "frame");
      m.box(local(k * 0.456, y + 0.132, z), [0.024, 0.043, 0.347], "dark");
      if (detail) {
        m.partId(path + ".treadLight" + String(i), "eye");
        m.box(local(k * 0.442, y - 0.17, z + 0.031), [0.008, 0.017, 0.12], "light");
      }
      m.partId(path, "lining");
    }
  }
  m.partId("cabin.landing", "deck");
  m.box(local(0, 2.047, -4.62), [0.859, 0.092, 1.338], "strut", true);
  m.partId("cabin.landing.back", "lining");
  m.box(local(0, 2.487, -5.156), [0.845, 0.817, 0.044], "dark");
  for (const k of [-1, 1]) {
    m.partId("cabin.landing." + (k === 1 ? "right" : "left"), "rail");
    m.box(local(k * 0.232, 2.543, -4.917), [0.027, 0.93, 0.041], "gloss");
  }
  for (let i = 0; i < 5; i++) {
    m.partId("cabin.rung" + String(i), "stair");
    m.box(local(0, 2.206 + i * 0.194, -4.906), [0.491, 0.031, 0.044], "gloss");
  }
  if (!detail) return;
  m.partId("cabin.landing.strips", "eye");
  for (const k of [-1, 1]) m.box(local(k * 0.335, 2.616, -5.126), [0.019, 0.383, 0.031], "light");
}

/** @param m - Active skin. @param quality - Independent device budget.
 * Occupant stations are deliberately empty. The forward seat and two
 * staggered crew chairs read differently from the low upper perch. */
export function cabin(m: Kit, quality: GalleryGeometryQuality) {
  const detail = m.lod === 0 && quality !== "eco";
  const roll = m.lod === 2 ? 0 : m.lod === 1 ? 1 : quality === "ultra" ? 3 : 2;
  m.partId("cabin", "lining");
  gallery(m, detail, roll);
  passage(m, detail);
  chair(m, "pilot", 0, 1.341, -1.068, m.p.seatWidth, 0.273, 0.614, detail, roll);
  dash(m, "pilot.console", 0, 1.941, -0.609, 0.747, 0.362, detail);
  m.partId("cabin.pilot.pedestal", "frame");
  m.box(local(0, 1.555, -0.581), [0.47, 0.438, 0.179], "dark");
  for (const k of [-1, 1]) {
    const id = k === 1 ? "rightCrew" : "leftCrew";
    chair(m, id, k * 0.539, 1.526, -2.147, m.p.seatWidth * 0.85, 0.242, 0.478, detail, roll);
    dash(m, id + ".console", k * 0.539, 1.995, -1.817, 0.346, 0.209, detail);
    m.partId("cabin." + id + ".stand", "frame");
    m.box(local(k * 0.539, 1.713, -1.763), [0.296, 0.387, 0.114], "dark");
    if (m.p.section && k === 1) continue;
    m.partId("cabin." + id + ".wall", "lining");
    m.box(local(k * 0.847, 2.257, -1.924), [0.037, 0.864, 1.855], "strut");
    if (m.lod === 2) continue;
    for (let i = 0; i < m.p.ribs; i++) {
      m.partId("cabin." + id + ".rib" + String(i), "strut");
      const z = -2.79 + (1.72 * i) / (m.p.ribs - 1);
      m.box(local(k * 0.817, 2.286, z), [0.045, 0.81, 0.055], "gloss");
      if (detail) {
        const f = side(local(k * 0.791, 2.488, z), -k);
        m.disc("joint", f, 0.048, 0.008, 16);
        m.disc("gloss", f, 0.027, 0.012, 16);
      }
    }
    m.partId("cabin." + id + ".gutter", "rail");
    for (let j = 0; j < 3; j++)
      m.box(
        local(k * 0.802, 2.601 + 0.04 * j, -1.944),
        [0.028, 0.024, 1.766],
        j === 1 ? "inset" : "dark",
      );
  }
  m.partId("cabin.canopy", "lining");
  for (const x of [-0.32, 0.32]) {
    // Mount work lights well within the canopy's surveyed centre.
    // Geometry provides a real local emitter without a painted halo.
    if (m.p.section && x > 0) continue;
    const unit = x < 0 ? "cabin.canopy.left" : "cabin.canopy.right";
    m.partId(unit, "case");
    m.box(local(x, 2.667, -1.456), [0.108, 0.036, 0.33], "dark");
    m.partId(unit + ".lens", "eye");
    m.box(local(x, 2.644, -1.456), [0.067, 0.014, 0.24], "light");
  }
  if (!detail) return;
  // Segmented threshold and footwell: leave the narrow aisle unoccupied.
  m.partId("cabin.lowerGrate", "grille");
  for (let j = 0; j < 7; j++) m.box(local(0, 1.529, -1.72 - 0.1 * j), [0.48, 0.009, 0.031], "dark");
  const face = fore(local(0, 2.48, -5.112));
  m.partId("cabin.landing.hub", "collar");
  m.disc("joint", face, 0.139, 0.007, 24);
  m.disc("strut", face, 0.105, 0.015, 24);
}
