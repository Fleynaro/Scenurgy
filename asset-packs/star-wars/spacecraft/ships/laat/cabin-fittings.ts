import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { panelTrim } from "./console-trim";
import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, up, down } from "../cruiser/mesh";
import { rail, shift } from "./round";
import { Skin, type Paint } from "./skin";
import type { Part } from "./materials";
import type { InspectionControls, Station } from "./stations";

/** The old writer is still the default for the historical provider.
 * Models alone replaces the canopy stubs and cuts the dorsal return. */
export class CabinSkin extends Skin {
  public override get furnished(): boolean {
    return true;
  }
  /** @param part - Assembly. @param controls - Admitted drawing. @param level - Detail.
   * @param side - Wing handedness, not a mirror of the two seated observers. */
  public constructor(
    part: Part,
    readonly controls: InspectionControls,
    level: number,
    side: number,
  ) {
    super(part, controls, level, side);
  }
}

/** One contact frame can own several materials in a single indexed batch.
 * Omit individual switches at medium detail and collapse the chair to a
 * padded silhouette at distance. The physical port retains its full frame. */
export const fittings = {
  pane: { label: "Viewing pane", coats: ["glass", "clear"], through: 2 },
  seat: { label: "Seat pan", coats: ["steel", "olive", "trench"], through: 2 },
  back: { label: "Lumbar and shoulder support", coats: ["trench", "olive", "steel"], through: 2 },
  crown: { label: "Head pad", coats: ["steel", "olive", "trench"], through: 1 },
  frame: {
    label: "Seat rails and foot plates",
    coats: ["ash", "steel", "trench", "carbon"],
    through: 1,
  },
  console: {
    label: "Curved instrument binnacle",
    coats: ["trench", "steel", "carbon", "ash"],
    through: 2,
  },
  readout: {
    label: "Panel lamps and readouts",
    coats: ["window", "signal", "steel", "trench", "carbon"],
    through: 1,
  },
  leftGrip: { label: "Left handrest", coats: ["steel", "trench", "carbon", "gold"], through: 1 },
  rightGrip: { label: "Right handrest", coats: ["steel", "trench", "carbon", "gold"], through: 1 },
  restraint: {
    label: "Harness webbing and buckles",
    coats: ["gold", "seam", "steel", "trench"],
    through: 0,
  },
} as const;
export type Fitting = keyof typeof fittings;
type Point = (x: number, y: number, z: number) => Vec3;

/** Emit a chamfered pad rather than a cube. Its mounting face is buried
 * in the backing plate, so only the bevel and the top receive triangles.
 * @param m - Active writer. @param at - Translated position relative to
 * the seating datum. @param coat - Upholstery. @param w - Half width.
 * @param b - Lower edge. @param h - Upper edge. @param z - Front plane.
 * @param r - Rolled edge width in metres. */
function cushion(
  m: Skin,
  at: Point,
  coat: Paint,
  w: number,
  b: number,
  h: number,
  z: number,
  r: number,
) {
  const polygon = (d: number) => [
    at(-w + r, b + d, z - d),
    at(w - r, b + d, z - d),
    at(w - d, b + r, z - d),
    at(w - d, h - r, z - d),
    at(w - r, h - d, z - d),
    at(-w + r, h - d, z - d),
    at(-w + d, h - r, z - d),
    at(-w + d, b + r, z - d),
  ];
  const front = polygon(0),
    rim = polygon(-r * 0.63);
  // The fabric projects in +Z. Move the backing perimeter, not the front
  // corners, into the support so seams survive at grazing incidence.
  const centre = at(0, (b + h) * 0.5, z);
  for (const [i, a] of front.entries()) {
    const j = (i + 1) % front.length,
      c = front[j],
      u = rim[i],
      v = rim[j];
    if (!c || !u || !v) throw Error("Inconsistent pad perimeter");
    m.face(coat, bow, a, c, centre);
    m.face(coat, bow, a, shift(u, [0, 0, -2 * r]), shift(v, [0, 0, -2 * r]), c);
  }
}

/** @param m - Active writer. @param f - Datum plus fixed mounting point.
 * @param quality - Optional near inspection tier, never an authored input.
 * Every station is a physical seat, not a hidden pilot mesh. Nothing spans
 * the pad centre. A downward probe from the eye lands on the cushion itself. */
export function fitStation(m: CabinSkin, f: Station, quality: GalleryGeometryQuality = "standard") {
  const close = quality === "ultra" || quality === "high";
  const at: Point = (x, y, z) => shift(f.seat, [x, y, z]);
  const fixed: Point = (x, y, z) => shift(f.mount, [x, y, z]);
  const use = (role: Fitting) => {
    m.select(f.name + "." + role);
  };
  const w = m.controls.bolsterWidth / 200;
  const pod = f.pod;
  if (f.name === "upper") {
    // The riser remains structural even when the distant representation
    // drops the individual pedals, harness and transverse adjustment rods.
    m.box("trench", fixed(-0.488, 3.023 - f.mount[1], -0.546), fixed(0.488, -0.409, 0.889));
    m.box("steel", fixed(-0.488, -0.414, 0.833), fixed(0.488, 0.285, 0.89));
  }
  use("seat");
  m.box("steel", at(-w - 0.018, -0.144, -0.265), at(w + 0.018, -0.065, 0.226));
  m.box("olive", at(-w, -0.07, -0.217), at(w, 0, 0.218));
  use("back");
  m.box("trench", at(-w - 0.012, -0.087, -0.293), at(w + 0.012, 0.603, -0.205));
  if (m.level === 0) {
    // Raised transverse quilting and tapered lateral pads catch the live
    // key light; no highlights, cast shadows or AO are drawn onto the fabric.
    for (let i = 0; i < 5; i++) {
      const low = 0.021 + 0.113 * i;
      cushion(
        m,
        at,
        "olive",
        w - 0.073,
        low,
        low + 0.085,
        -0.143 - 0.017 * Math.sin(i * 0.78),
        0.016,
      );
    }
    for (const s of [-1, 1]) {
      const side: Point = (x, y, z) => at(s * (w - 0.031) + x, y, z);
      cushion(m, side, "olive", 0.027, 0.033, 0.559, -0.116, 0.017);
      rail(
        m,
        "steel",
        at(s * w, 0.027, -0.277),
        at(s * (w - 0.028), 0.602, -0.26),
        0.023,
        0.021,
        7,
      );
    }
  } else m.box("olive", at(-w + 0.026, 0.004, -0.212), at(w - 0.026, 0.57, -0.161));
  if (m.level < 2) {
    use("crown");
    const top = pod ? 0.844 : 0.886;
    m.box("steel", at(-0.113, 0.58, -0.259), at(0.113, top - 0.05, -0.184));
    m.box("trench", at(-0.185, 0.622, -0.235), at(0.185, top, -0.142));
    if (m.level === 0) cushion(m, at, "olive", 0.155, 0.647, top - 0.025, -0.104, 0.019);
    use("frame");
    // A pod sits in a spherical cradle. Fixed struts run inwards from
    // the two bearing cheeks and meet the moving pan under its slider.
    for (const s of [-1, 1]) {
      rail(
        m,
        "steel",
        fixed(s * 0.223, -0.148, -0.243),
        fixed(s * 0.223, -0.148, 0.281),
        0.027,
        0.027,
        6,
      );
      if (pod)
        rail(
          m,
          "ash",
          fixed(s * 0.806, 0.256, 0.081),
          fixed(s * 0.227, -0.148, -0.045),
          0.043,
          0.031,
          7,
        );
      else
        m.box(
          "steel",
          fixed(s * 0.225 - 0.043, -0.413, -0.22),
          fixed(s * 0.225 + 0.043, -0.134, 0.197),
        );
      rail(
        m,
        "steel",
        fixed(s * 0.226, -0.146, 0.165),
        fixed(s * 0.155, -0.34, 0.478),
        0.026,
        0.024,
        6,
      );
      m.box(
        "trench",
        fixed(s * 0.155 - 0.088, -0.371, 0.347),
        fixed(s * 0.155 + 0.088, -0.328, 0.527),
      );
      if (!m.level)
        for (let j = 0; j < 4; j++)
          m.box(
            "ash",
            fixed(s * 0.155 - 0.075, -0.328, 0.371 + j * 0.038),
            fixed(s * 0.155 + 0.075, -0.32, 0.383 + j * 0.038),
          );
    }
    if (!pod) {
      for (const s of [-1, 1]) {
        m.box(
          "trench",
          fixed(s * 0.396 - 0.069, -0.403, -0.285),
          fixed(s * 0.396 + 0.069, 0.116, 0.68),
        );
        if (m.level === 0) {
          m.box(
            "steel",
            fixed(s * 0.396 - 0.063, 0.116, -0.256),
            fixed(s * 0.396 + 0.063, 0.131, 0.599),
          );
          for (let j = 0; j < 11; j++) {
            m.box(
              j % 4 === 0 ? "ash" : "carbon",
              fixed(s * 0.396 - 0.036, 0.131, -0.218 + j * 0.052),
              fixed(s * 0.396 + 0.036, 0.146, -0.185 + j * 0.052),
            );
          }
        }
      }
    }
    for (const s of [-1, 1]) {
      use(s < 0 ? "leftGrip" : "rightGrip");
      rail(
        m,
        "steel",
        fixed(s * 0.276, -0.109, 0.144),
        fixed(s * 0.296, 0.134, 0.274),
        0.024,
        0.023,
        6,
      );
      rail(
        m,
        "carbon",
        fixed(s * 0.296, 0.124, 0.267),
        fixed(s * 0.286, 0.267, 0.216),
        0.035,
        0.029,
        quality === "ultra" ? 20 : close ? 14 : 8,
      );
      if (!m.level) {
        rail(
          m,
          "gold",
          fixed(s * 0.286, 0.266, 0.216),
          fixed(s * 0.286, 0.275, 0.214),
          0.024,
          0.021,
          8,
        );
        use("restraint");
        // Loose straps route *over* the bolsters and terminate by the pan,
        // leaving the seat and the future occupant's eye line completely free.
        const x = s * (w - 0.055);
        // Feed the top of the webbing into a seat-mounted return slot.
        m.box("steel", at(x - 0.027, 0.578, -0.221), at(x + 0.027, 0.606, -0.163));
        m.face(
          "gold",
          bow,
          at(x - 0.018, 0.602, -0.17),
          at(x + 0.018, 0.602, -0.17),
          at(x + 0.018, 0.533, -0.1),
          at(x - 0.018, 0.533, -0.1),
        );
        m.box("gold", at(x - 0.018, 0.055, -0.1), at(x + 0.018, 0.536, -0.088));
        m.box("seam", at(x - 0.03, 0.369, -0.103), at(x + 0.03, 0.429, -0.08));
        m.box("trench", at(x - 0.019, 0.384, -0.081), at(x + 0.019, 0.414, -0.072));
        m.box("steel", at(x - 0.023, 0.007, -0.109), at(x + 0.023, 0.078, -0.071));
      }
    }
  }
  use("console");
  panel(m, fixed, pod, quality === "ultra" ? 32 : close ? 24 : quality === "eco" ? 12 : 16);
  if (m.level !== 2) {
    use("readout");
    if (close) panelTrim(m, arc(m, fixed, pod), quality === "ultra");
    else indicators(m, fixed, pod, quality === "eco");
  }
  m.select();
}

/** @param m - Current panel curvature. @param origin - Fixed cockpit frame.
 * @param pod - Compact flank shelf or wider dashboard.
 * @returns Normalized left-to-right, bottom-to-top and rear inset coordinates.
 * A single arc drives the shell, screens, button rows and the chrome lip. */
function arc(m: CabinSkin, origin: Point, pod: boolean): Point {
  const angle = (m.controls.panelArc * Math.PI) / 180;
  const radius = (pod ? 0.36 : 0.4) / Math.sin(angle);
  return (u, v, d) => {
    const theta = u * angle;
    return origin(
      radius * Math.sin(theta),
      0.145 + v * 0.241,
      (pod ? 0.483 : 0.578) + v * 0.113 - d - radius * (1 - Math.cos(theta)),
    );
  };
}

/** @param m - Writer. @param fixed - Fixed dashboard frame. @param pod - Shorten for the bubble.
 * @param samples - Strip count along the near curved shelf. */
function panel(m: CabinSkin, fixed: Point, pod: boolean, samples: number) {
  const at = arc(m, fixed, pod);
  const n = m.level === 0 ? samples : m.level === 1 ? 8 : 4;
  for (let i = 0; i < n; i++) {
    const a = (2 * i) / n - 1,
      b = (2 * (i + 1)) / n - 1;
    const face = (paint: Paint, h0: number, h1: number, d0: number, d1: number, norm: Vec3) => {
      m.face(paint, norm, at(a, h0, d0), at(b, h0, d0), at(b, h1, d1), at(a, h1, d1));
    };
    face("trench", 0, 1, 0, 0, aft);
    face("steel", 0, 1, -0.059, -0.059, bow);
    face("steel", 0, 0, 0, -0.059, down);
    face("steel", 1, 1, 0, -0.059, up);
    if (!m.level) {
      face("ash", 0.965, 1, 0.005, 0.005, aft);
      face("carbon", 0.02, 0.065, 0.004, 0.004, aft);
    }
  }
  for (const s of [-1, 1]) {
    m.face("steel", [s, 0, 0], at(s, 0, 0), at(s, 0, -0.059), at(s, 1, -0.059), at(s, 1, 0));
    if (m.level < 2)
      rail(m, "steel", fixed(s * 0.262, -0.131, 0.16), at(s * 0.77, 0.07, -0.032), 0.023, 0.025, 6);
  }
}

/** @param m - Writer. @param fixed - Independent of the seat slide.
 * @param eco - Omit sub-centimetre divisions without dropping either lamp circuit.
 * @param pod - Match dashboard radius. Each illuminated element belongs to
 * the display. There is no projected glow or simulated lighting on the surround. */
function indicators(m: CabinSkin, fixed: Point, pod: boolean, eco: boolean) {
  const at = arc(m, fixed, pod);
  // Small slices conform to the arc; a single flat quad across the full
  // display would disappear behind its faceted housing at maximum curvature.
  const rect = (coat: Paint, a: number, b: number, lo: number, hi: number, depth: number) => {
    const n = Math.ceil((b - a) * 10);
    for (let j = 0; j < n; j++) {
      const x = a + ((b - a) * j) / n,
        y = a + ((b - a) * (j + 1)) / n;
      m.face(
        coat,
        [0, 0.43, -1],
        at(x, lo, depth),
        at(y, lo, depth),
        at(y, hi, depth),
        at(x, hi, depth),
      );
    }
  };
  rect("carbon", -0.415, 0.415, 0.11, 0.916, 0.007);
  rect("window", -0.368, 0.368, 0.796, 0.825, 0.012);
  for (let j = 0; j < 7; j++) {
    const x = -0.334 + j * 0.098;
    rect(
      j === 4 ? "signal" : "window",
      x,
      x + 0.067,
      0.213,
      0.36 + 0.35 * (0.5 + 0.5 * Math.cos(j * 1.38)),
      0.011,
    );
  }
  for (const s of [-1, 1]) {
    const base = s * 0.704;
    rect("steel", base - 0.217, base + 0.217, 0.12, 0.902, 0.007);
    if (eco) {
      rect("trench", base - 0.17, base + 0.17, 0.19, 0.81, 0.012);
      rect(s < 0 ? "window" : "signal", base - 0.11, base + 0.11, 0.43, 0.55, 0.017);
      continue;
    }
    if (!m.level) {
      rect("trench", base - 0.194, base + 0.194, 0.169, 0.855, 0.012);
      if (s < 0) {
        // Paired concentric instruments follow the same curved sheet as
        // the annunciator bank. Use arcs, not a decal, for a crisp readout
        // from the seated eye even on a display without texture filtering.
        const ring = (j: number, r: number, d: number) => {
          const theta = 0.73 * Math.PI + (j * Math.PI) / 12;
          return at(base + Math.cos(theta) * 0.167 * r, 0.515 + Math.sin(theta) * 0.278 * r, d);
        };
        for (let j = 0; j < 24; j++) {
          m.face(
            "steel",
            aft,
            ring(j, 1, 0.018),
            ring(j + 1, 1, 0.018),
            ring(j + 1, 0.933, 0.018),
            ring(j, 0.933, 0.018),
          );
          if (j < 19) {
            m.face(
              j < 15 ? "window" : "signal",
              aft,
              ring(j, 0.85, 0.02),
              ring(j + 0.74, 0.85, 0.02),
              ring(j + 0.74, 0.69, 0.02),
              ring(j, 0.69, 0.02),
            );
          }
        }
        m.face("signal", aft, ring(11, 0.79, 0.022), ring(6, 0.11, 0.022), ring(17, 0.11, 0.022));
        rect("window", base - 0.077, base + 0.077, 0.337, 0.358, 0.02);
        continue;
      }
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 3; y++) {
          const u = base - 0.168 + x * 0.072,
            v = 0.246 + y * 0.184;
          rect(
            (x + 3 * y) % 5 === 0 ? "signal" : (x + y) % 3 ? "steel" : "window",
            u,
            u + 0.05,
            v,
            v + 0.104,
            0.017,
          );
        }
    }
  }
}
