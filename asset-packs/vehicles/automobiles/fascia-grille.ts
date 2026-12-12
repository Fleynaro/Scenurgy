import type { Car, Paint } from "./mesh";
import type { Panel } from "./fascia-surface";
import { bevel, contour, crop, endPanel, fill, rings, socket } from "./fascia-surface";

/** @param car - Resolved vehicle. @param face - Recess chart.
 * @param height - Opening as a fraction of the end height.
 * Build a honeycomb of tapered webs using hexagonal loops. A flat-top hexagon
 * has horizontal pitch 3r/2 and vertical pitch √3r. Offset alternate columns
 * by half a row. Fitting the available rectangle independently on each axis
 * preserves shared pitch on shallow and deep grilles without clipped cells. */
function honeycomb(car: Car, face: Panel, height: number): void {
  const rows = Math.round(2 + height * 7);
  car.add(
    "front.grille.screen",
    "GrilleBlade",
    face.at(0.5, 0.5, 21),
    ["plastic", "black"],
    (m) => {
      const cols = m.level ? 8 : 18,
        ny = m.level ? Math.ceil(rows / 2) : rows;
      const dx = 0.937 / (1.5 * cols + 0.5),
        dy = 0.83 / (ny + 0.5);
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < ny; j++) {
          const x = 0.0315 + dx * (1 + 1.5 * i),
            y = 0.085 + dy * (j + 0.5 + 0.5 * (i % 2));
          // The outer hexagon touches its neighbours. The inner one leaves a
          // glossy sloped edge around a dark backing plate visible in every hole.
          const point = (k: number, r: number, h: number) =>
            face.at(
              x + r * dx * Math.cos((k * Math.PI) / 3),
              y + (r * dy * Math.sin((k * Math.PI) / 3)) / Math.sqrt(3),
              h,
            );
          for (let k = 0; k < 6; k++) {
            m.face(
              k < 3 ? "black" : "plastic",
              face.normal,
              point(k, 1, 23),
              point(k + 1, 1, 23),
              point(k + 1, 0.81, 18),
              point(k, 0.81, 18),
            );
          }
        }
    },
    1,
  );
}

/** @param car - Resolved vehicle. @param face - Grille chart with its side
 * constraints already applied. @param vertical - Direction of the members.
 * @param count - Number of equally spaced members. @param prefix - Group name.
 * @param heavy - Thick utility slots trade open area for prominent dividers.
 * The two facets of each blade meet in a raised edge, so it catches light at
 * grazing angles. Keep alternate members only at distance without renumbering. */
function blades(
  car: Car,
  face: Panel,
  vertical: boolean,
  count: number,
  prefix: string,
  heavy: boolean,
): void {
  for (let i = 0; i < count; i++) {
    const c = (i + 0.5) / count,
      w = (heavy ? 0.19 : 0.121) / count;
    const strip = (a: number, b: number) =>
      vertical ? crop(face, a, b, 0.08, 0.92) : crop(face, 0.037, 0.963, a, b);
    const blade = strip(c - w, c + w);
    const metal: Paint = heavy ? "body" : "trim";
    car.add(
      "front.grille." + prefix + String(i + 1),
      "GrilleBlade",
      blade.at(0.5, 0.5, 24),
      [metal, "black"],
      (m) => {
        const n = m.level === 2 ? 3 : vertical ? 4 : 8;
        if (m.level) {
          fill(m, blade, metal, 25, vertical ? 1 : n, vertical ? n : 1);
          return;
        }
        // Two narrow chamfers slope down to the opaque radiator instead of
        // overlapping a second full-width strip at the same depth.
        const at = (q: number, z: number, u: number) =>
          vertical ? blade.at(q, u, z) : blade.at(u, q, z);
        for (let j = 0; j < n; j++) {
          const a = j / n,
            b = (j + 1) / n;
          for (const side of [0, 1]) {
            m.face(
              side ? "black" : metal,
              face.normal,
              at(side, 15, a),
              at(side, 15, b),
              at(0.62, 30, b),
              at(0.62, 30, a),
            );
          }
        }
      },
      i % 2 ? 1 : 2,
    );
  }
}

/** @param car - Resolved vehicle. @param base - Front surface.
 * @param width - Half opening in half-widths. @param low - Lowest grille station.
 * Form a single swept pocket or twin pockets. The four intervals describe a
 * chamfered hexagon whose lower width shrinks with aggression. A sealed nose
 * keeps only a painted insert, eliminating all simulated air passages. */
function grille(car: Car, base: Panel, width: number, low: number): void {
  const { grille, aggression, boxiness } = car.p;
  const slope = 0.028 + 0.00094 * aggression;
  const clip = 0.098 - 0.00057 * boxiness;
  const split = grille === "split",
    sealed = grille === "sealed";
  const brow = 0.863;
  const shape = (p: Panel) =>
    contour(
      p,
      [
        [slope + clip, 1 - slope - clip],
        [slope * 0.67, 1 - slope * 0.67],
        [slope * 0.3, 1 - slope * 0.3],
        [0, 1],
        [clip, 1 - clip],
      ],
      true,
    );
  const cells = split
    ? [shape(crop(base, -width, -0.016, low, brow)), shape(crop(base, 0.016, width, low, brow))]
    : [shape(crop(base, -width, width, low, brow))];
  car.add(
    "front.grille",
    "RadiatorGrille",
    base.at(0, (low + brow) / 2, 18),
    ["body", "trim", "black", "void", "plastic"],
    (m) => {
      const n = split ? (m.level === 1 ? 4 : 6) : m.level === 1 ? 8 : 12;
      for (const cell of cells) {
        const nx = m.level === 2 ? n / 2 : n;
        const edge = bevel(
          m,
          cell,
          sealed ? "body" : "trim",
          0,
          m.level === 2 ? 14 : 37,
          split ? 0.039 : 0.02,
          0.042,
          nx,
          4,
        );
        const core =
          m.level === 2
            ? edge
            : bevel(m, edge, sealed ? "plastic" : "black", 37, 14, 0.014, 0.036, nx, 4);
        fill(m, core, sealed ? "body" : "void", 14, nx, 4);
      }
    },
  );
  for (const [i, cell] of cells.entries()) {
    if (sealed) continue;
    if (grille === "mesh") honeycomb(car, cell, brow - low);
    else {
      const vertical = grille !== "slats";
      const count = split
        ? 7
        : grille === "utility"
          ? 8
          : vertical
            ? 19
            : Math.round(3 + (brow - low) * 7);
      blades(car, cell, vertical, count, i ? "right" : "left", grille === "utility");
    }
  }
}

/** @param car - Resolved vehicle. @param side - Signed X.
 * @param edge - Inner shoulder of the side intake, clear of the widest grille.
 * Unlike the main grille, the side vanes converge along a diagonal. Classic
 * pockets stay short. Rally pockets spread into a squarer brake duct. */
function shoulder(car: Car, side: number, edge: number): void {
  const base = endPanel(car, 1, side);
  const style = car.p.intake;
  const id = side < 0 ? "front.leftIntake" : "front.rightIntake";
  const rally = style === "rally",
    smooth = style === "smooth",
    classic = style === "classic";
  const floor = 0.132,
    top = classic ? 0.322 : rally ? 0.438 : 0.425;
  const p = contour(
    crop(base, edge, 0.926, floor, top),
    classic || rally
      ? [
          [0.09, 0.9],
          [0, 1],
          [0, 1],
          [0, 1],
          [0.1, 0.89],
        ]
      : [
          [0.05, 0.88],
          [0, 0.994],
          [0.11, 1],
          [0.233, 0.99],
          [0.394, 0.902],
        ],
    true,
  );
  if (!smooth) {
    car.add(
      id,
      "AirIntake",
      p.at(0.5, 0.5, 18),
      ["body", "black", "plastic", "void", "trim"],
      (m) => {
        const nx = m.level === 2 ? 3 : m.level ? 4 : 6;
        const lip = bevel(
          m,
          p,
          classic ? "trim" : "body",
          0,
          m.level === 2 ? 17 : 36,
          0.055,
          0.067,
          nx,
          4,
        );
        const inner = m.level === 2 ? lip : bevel(m, lip, "black", 36, 17, 0.064, 0.084, nx, 4);
        fill(m, inner, "void", 17, nx, 3);
        if (m.level === 2) return;
        if (style === "sport") {
          // A narrow secondary duct runs behind the sloping vertical strake.
          const fin = contour(
            crop(p, 0.153, 0.459, 0.11, 0.89),
            [
              [0, 0.33],
              [0.68, 1],
            ],
            true,
          );
          fill(m, fin, "plastic", 31, 2, 4);
          fill(m, crop(fin, 0.65, 0.97, 0, 1), "black", 37, 1, 4);
        } else
          for (const y of [0.28, 0.46, 0.64])
            fill(m, crop(p, 0.107, 0.894, y, y + 0.065), "plastic", 28, nx);
      },
    );
  }
  if (!car.p.fogLights) return;
  const at = socket(
    base,
    edge + (0.926 - edge) * 0.694,
    (floor + top) * 0.5,
    0.083,
    (top - floor) * 0.312,
  );
  const key = smooth ? (side < 0 ? "front.leftFog" : "front.rightFog") : id + ".fog";
  car.add(key, "FogLamp", at.at(0.5, 0.5, 37), ["black", "trim", "reflector", "fog"], (m) => {
    if (m.level === 2) rings(m, at, 8, 39, [["fog", 0, 50]]);
    else
      rings(m, at, m.level ? 8 : 18, 17, [
        ["black", 0.88, 39],
        ["trim", 0.76, 46],
        ["reflector", 0.59, 42],
        ["fog", 0, 52],
      ]);
  });
}

/** @param car - Resolved front openings. @returns Where the headlights begin.
 * Reserve lateral room for both optics before fitting the radiator. A short
 * main grille leaves space for a separate lower intake below the number plate. */
export function openings(car: Car): number {
  const base = endPanel(car, 1);
  const width = 0.323 + 0.00228 * car.p.grilleWidth;
  const low = 0.645 - 0.0051 * car.p.grilleHeight;
  grille(car, base, width, low);
  if (low > 0.298 && car.p.intake !== "smooth") {
    const inlet = contour(
      crop(base, -0.52, 0.52, 0.116, Math.min(0.302, low - 0.037)),
      [
        [0.025, 0.975],
        [0, 1],
        [0.087, 0.913],
      ],
      true,
    );
    car.add(
      "front.inlet",
      "AirIntake",
      inlet.at(0.5, 0.5, 23),
      ["black", "void", "plastic"],
      (m) => {
        const nx = m.level === 2 ? 6 : 12;
        const edge = bevel(m, inlet, "black", 0, 28, 0.018, 0.12, nx, 2);
        fill(m, edge, "void", 28, nx, 2);
        if (m.level !== 2) fill(m, crop(inlet, 0.04, 0.96, 0.466, 0.571), "plastic", 36, nx);
      },
    );
  }
  for (const side of [-1, 1]) shoulder(car, side, Math.max(0.539, width + 0.017));
  return width + 0.013;
}
