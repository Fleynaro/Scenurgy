import {
  deck,
  type Car,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** @param car - Hinged body. @param p - Independent grille and finish switches.
 * @returns Nothing. The centre is swaged into a wide, slightly tapered band.
 * Its two halves meet over the front hinge, not at an arbitrary world height.
 * A stationary return fills the distance to the fixed radiator frame. */
export function bonnetCrown(car: Car, p: VazParameters) {
  const rise = p.grilleRise * 0.001;
  const paint: Paint = p.contrastBonnet ? "accent" : "body";
  const peak = (t: number) => rise * 0.48 * ((t - 0.05) / 0.95) ** 1.35;
  for (const moving of [true, false]) {
    const start = moving ? 0.056 : 0.965,
      end = moving ? 0.965 : 1;
    car.add(
      moving ? "bonnet.crown" : "front.grille.return",
      "BonnetSurround",
      deck(car, 1, 0, (start + end) / 2, peak((start + end) / 2)),
      [paint],
      (m) => {
        const steps = moving ? (m.level === 2 ? 3 : m.level === 1 ? 5 : 10) : 1;
        const section = (u: number, t: number): V => {
          const edge = 0.587 - 0.122 * t;
          const height = Math.abs(u) > 1 ? -0.003 : peak(t) + 0.002;
          return deck(car, 1, u * edge, t, height);
        };
        // A pair of returned shoulder creases sit just outside the crown.
        const strip = [-1.086, -1, -0.44, 0, 0.44, 1, 1.086];
        for (let i = 0; i < steps; i++) {
          const a = start + ((end - start) * i) / steps,
            b = start + ((end - start) * (i + 1)) / steps;
          for (let j = 1; j < strip.length; j++) {
            const l = strip[j - 1] ?? -1.086,
              r = strip[j] ?? 1.086;
            m.face(paint, [0, 1, 0], section(l, a), section(r, a), section(r, b), section(l, b));
            if (moving && i === steps - 1 && l >= -1 && r <= 1)
              m.face(
                paint,
                [0, 0, 1],
                section(l, b),
                section(r, b),
                deck(car, 1, r * 0.469, b, -0.008),
                deck(car, 1, l * 0.469, b, -0.008),
              );
            if (!moving && l >= -1 && r <= 1) {
              const front = (u: number): V => [0.361 * u, section(u, 1)[1] - 0.003, 2.026];
              m.face(paint, [0, 1, 0], section(l, 1), section(r, 1), front(r), front(l));
              m.face(
                paint,
                [0, 0, 1],
                front(l),
                front(r),
                [0.361 * r, car.d.floor + 0.574, 2.026],
                [0.361 * l, car.d.floor + 0.574, 2.026],
              );
            }
          }
        }
      },
    );
  }
}

/** @param m - Selected geometry tier. @param y - Lens centre.
 * @param p - Plate height and slat counts. @param slat - Finish of each horizontal.
 * @param bar - Finish of each upright. @returns Nothing.
 * Raised centre relief must not also add a frame around the rectangular lamps. */
export function crownGrille(m: Pen, y: number, p: VazParameters, slat: Paint, bar: Paint) {
  const up = p.grilleRise * 0.001;
  const bright = p.grilleFrame ? "chrome" : "black";
  const h = 0.241 + up,
    cy = y + up * 0.5;
  m.box("black", [0, cy, 2.009], [0.742, h + 0.011, 0.04]);
  m.box("void", [0, cy, 2.029], [0.698, h - 0.013, 0.005]);
  const n = m.level === 2 ? 4 : p.grilleRows;
  for (let i = 0; i < n; i++)
    m.box(slat, [0, cy + (h - 0.032) * ((i + 0.5) / n - 0.5), 2.036], [0.695, 0.081 / n, 0.01]);
  if (m.level !== 2)
    for (let i = 0; i < p.grilleUprights; i++)
      m.box(
        bar,
        [0.647 * (i / (p.grilleUprights - 1) - 0.5), cy, 2.032],
        [0.004, h - 0.022, 0.005],
      );
  for (const s of [-1, 1]) {
    m.box(bright, [s * 0.355, cy, 2.036], [0.021, h, 0.023]);
    m.box(bright, [0, cy + s * (h * 0.5 - 0.007), 2.036], [0.703, 0.019, 0.023]);
  }
}

/** @param m - Bumper writer. @param end - Longitudinal sign. @param y - Bumper centre.
 * @param bright - Top accent metal. @returns Nothing. Wide black rubber
 * extrusion with a thin polished upper rail, not a full-height polished bar. */
export function insetBar(m: Pen, end: number, y: number, bright: Paint) {
  m.box("black", [0, y, end * 1.996], [1.558, 0.135, 0.138]);
  m.box("rubber", [0, y - 0.011, end * 2.05], [1.501, 0.086, 0.036]);
  m.box(bright, [0, y + 0.048, end * 2.063], [1.417, 0.027, 0.016]);
  for (const s of [-1, 1]) {
    m.box("black", [s * 0.756, y, end * 1.901], [0.111, 0.146, 0.331]);
    m.box("rubber", [s * 0.763, y - 0.007, end * 2.039], [0.102, 0.102, 0.06]);
    if (!m.level)
      m.rod(
        "trim",
        [s * 0.814, y + 0.023, end * 1.815],
        [s * 0.814, y + 0.023, end * 1.847],
        0.005,
        6,
      );
  }
}

/** @param car - Shell and rear panel. @param key - Side designation.
 * @param s - Lateral sign. @param y - Optical centre.
 * @returns Nothing. The two rows have separately replaceable and independently
 * illuminated segments: both red bulbs above, reverse and indicator below. */
export function stackedTail(car: Car, key: string, s: number, y: number) {
  const root = "rear." + key;
  car.add(root, "TailLamp", [s * 0.543, y, -2.017], ["red", "trim", "rubber"], (m) => {
    m.box("rubber", [s * 0.543, y, -1.981], [0.414, 0.2, 0.086]);
    m.box("trim", [s * 0.543, y, -2.023], [0.406, 0.194, 0.007]);
    m.box("red", [s * 0.543, y + 0.046, -2.031], [0.391, 0.083, 0.016]);
    if (m.level === 0) {
      for (const z of [0.466, 0.558, 0.677])
        m.box("rubber", [s * z, y + 0.046, -2.039], [0.003, 0.083, 0.003]);
      for (let i = 0; i < 6; i++)
        m.box("red", [s * 0.527, y + 0.016 + i * 0.011, -2.04], [0.334, 0.002, 0.004]);
    }
  });
  car.add(root + ".indicator", "Indicator", [s * 0.639, y - 0.046, -2.031], ["amber"], (m) => {
    m.box("amber", [s * 0.639, y - 0.046, -2.031], [0.197, 0.082, 0.016]);
  });
  car.add(root + ".reverse", "ReverseLamp", [s * 0.441, y - 0.046, -2.031], ["reflector"], (m) => {
    m.box("reflector", [s * 0.441, y - 0.046, -2.031], [0.188, 0.082, 0.016]);
  });
}
