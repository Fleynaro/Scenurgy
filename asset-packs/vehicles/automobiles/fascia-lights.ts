import type { Car, Paint } from "./mesh";
import { bevel, contour, crop, endPanel, fill, rings, socket } from "./fascia-surface";
import type { Panel } from "./fascia-surface";

/** @param car - Resolved vehicle. @param id - Instance path under the lamp.
 * @param p - Physical aperture. @param rear - Select the red annulus.
 * @param large - Preserve outer running-light halos on exposed round units.
 * The chrome cup sinks behind the lens. Red tail optics use a dark centre.
 * Approximating a circle by N sides loses 1−cos(π/N) of its radius, about
 * 1% at 22 sides. Eight sides retain the tiny distant silhouette. */
function projector(car: Car, id: string, p: Panel, rear: boolean, large: boolean): void {
  const light = rear ? "red" : "head";
  car.add(
    id,
    "Projector",
    p.at(0.5, 0.5, 30),
    ["black", "chrome", "reflector", "lens", light],
    (m) => {
      const n = m.level === 2 ? 8 : m.level === 1 ? 10 : large ? 22 : 14;
      if (m.level === 2) {
        rings(
          m,
          p,
          n,
          34,
          large
            ? [
                [light, 0.63, 40],
                ["lens", 0, 39],
              ]
            : [[light, 0, 42]],
        );
      } else if (m.level === 1) {
        rings(m, p, n, 29, [
          ["chrome", 0.87, 36],
          [large ? light : "lens", 0.62, 38],
          [rear ? "lens" : light, 0, 44],
        ]);
      } else {
        // Radii are fractions. Leave a fine 7% chrome reveal, a 13% halo and a
        // concave return separating it from the convex low-beam projector.
        rings(m, p, n, 27, [
          ["black", 0.93, 36],
          ["chrome", 0.86, 39],
          [large ? light : "reflector", 0.73, 40],
          ["lens", 0.57, 32],
          ["reflector", 0.45, 36],
          [rear ? "lens" : light, 0, 45],
        ]);
      }
    },
  );
}

/** @param car - Resolved vehicle. @param id - Housing path.
 * @param p - Lamp chart. @param rear - Select a red stop band or white DRL.
 * @param turn - Hook the outer end down and back to form a light pipe.
 * The paths share a common outside elbow and leave the inner lens readable. */
function guide(car: Car, id: string, p: Panel, rear: boolean, turn: boolean): void {
  const paint = rear ? "red" : "head";
  car.add(
    id + (rear ? ".stop" : ".running"),
    rear ? "StopLamp" : "RunningLight",
    p.at(0.5, 0.8, 36),
    [paint],
    (m) => {
      const n = m.level === 2 ? 4 : 8;
      // The upper brow is thicker in back to read as the primary brake light.
      const y = rear ? 0.62 : 0.74;
      fill(m, crop(p, 0.045, 0.947, y, 0.9), paint, 36, n);
      if (turn) {
        fill(m, crop(p, 0.853, 0.947, 0.13, y), paint, 36, 1, 2);
        fill(m, crop(p, rear ? 0.22 : 0.59, 0.853, 0.13, 0.26), paint, 36, n / 2);
      }
    },
  );
}

/** @param car - Resolved vehicle. @param id - Parent optic ID.
 * @param panel - Mask including the internal fins. @param rear - Tail clusters
 * get a reverse lens beside the amber element. Both are omitted at distance. */
function signal(car: Car, id: string, panel: Panel, rear: boolean): void {
  car.add(
    id + ".signal",
    "Indicator",
    panel.at(0.5, 0.5, 34),
    rear && !car.previewOptics ? ["amber", "reflector"] : ["amber"],
    (m) => {
      fill(m, crop(panel, rear ? 0.6 : 0, 1, 0, 1), "amber", 34, 2);
      if (rear && !car.previewOptics) fill(m, crop(panel, 0, 0.57, 0, 1), "reflector", 34, 3);
    },
    1,
  );
  // Preserve the very same cutout, index density and lamp stock. Assigning
  // its own owner keeps reverse independent of either amber turn signal.
  if (rear && car.previewOptics)
    car.add(
      id + ".reverse",
      "ReverseLamp",
      panel.at(0.285, 0.5, 34),
      ["reflector"],
      (m) => {
        fill(m, crop(panel, 0, 0.57, 0, 1), "reflector", 34, 3);
      },
      1,
    );
}

/** @param car - Resolved optical package. @param id - Stable side-qualified name.
 * @param panel - End-surface lens outline. A slim black gasket, polished
 * return and dark optical bed follow the same silhouette. The shallow lip
 * sits below the separate 34–40 mm emitters at all three distances. */
function mask(car: Car, id: string, panel: Panel): void {
  car.add(
    id,
    id.startsWith("front.") ? "Headlamp" : "TailLamp",
    panel.at(0.5, 0.5, 15),
    ["black", "reflector", "lens"],
    (m) => {
      const n = m.level === 2 ? 4 : 8;
      const edge = bevel(m, panel, "black", 0, 25, 0.035, 0.082, n, 2);
      const bed = m.level === 0 ? bevel(m, edge, "reflector", 25, 19, 0.014, 0.043, n, 2) : edge;
      fill(m, bed, "lens", m.level === 0 ? 19 : 25, n, m.level === 2 ? 1 : 3);
    },
  );
}

/** @param car - Resolved size and signature. @param side - Signed X.
 * @param inner - Grille-dependent inner edge, in half-widths. The corner stays
 * inside 96% so the whole optic has painted bodywork behind it. */
function frontLamp(car: Car, side: number, inner: number): void {
  const { lights, lightSize, lampTilt } = car.p;
  const base = endPanel(car, 1, side);
  const id = side < 0 ? "front.left" : "front.right";
  const size = lightSize / 100,
    tilt = (lampTilt - 50) * 0.0016;
  // The ±8% tilt range pivots about the lens centre, independent of aperture.
  // Exposed rings need radial space. Blades use a shallower upper brow.
  const round = lights === "round" || lights === "twin";
  const h = (lights === "blade" ? 0.055 : round ? 0.12 : 0.092) + 0.061 * size;
  const x0 = inner,
    x1 = 0.956,
    span = x1 - x0;
  const centre = 0.739;
  const box = crop(base, x0, x1, centre - h, centre + h);
  const wedge =
    lights === "rectangular" || round
      ? ([
          [0.12, 0.87],
          [0, 1],
          [0, 1],
          [0, 1],
          [0.12, 0.9],
        ] as const)
      : ([
          [0.23, 0.56],
          [0.035, 0.88],
          [0, 1],
          [0.048, 0.975],
          [0.37, 0.88],
        ] as const);
  // Shift both bounds equally at each station. This shear cannot invert the
  // thickness even at maximum lamp tilt. The outer and inner tips taper away.
  const panel = contour(
    box,
    wedge.map(([lo, hi], i) => {
      const shift = (tilt * (i / 4 - 0.5)) / h;
      return [lo + shift, hi + shift] as const;
    }),
  );
  mask(car, id, panel);
  if (round) {
    const positions = lights === "twin" ? [0.284, 0.712] : [0.54];
    for (const [i, u] of positions.entries()) {
      const cell = socket(
        base,
        x0 + span * u,
        centre + tilt * (2 * u - 1),
        span * (lights === "twin" ? 0.199 : 0.357),
        h * 0.86,
      );
      projector(car, id + ".projector" + String(i + 1), cell, false, true);
    }
    signal(car, id, crop(panel, 0.92, 0.96, 0.23, 0.72), false);
  } else {
    guide(car, id, panel, false, lights === "boomerang" || lights === "split");
    if (lights === "matrix" || lights === "blade") {
      // Individual canted fingers leave exposed black seams in the matrix.
      const count = lights === "matrix" ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const u = 0.145 + (i * 0.657) / count;
        const finger = contour(
          crop(panel, u, u + 0.56 / count, 0.23, 0.6),
          [
            [0, 0.74],
            [0.26, 1],
          ],
          true,
        );
        car.add(
          id + ".projector" + String(i + 1),
          "Projector",
          finger.at(0.5, 0.5, 32),
          ["reflector", "head"],
          (m) => {
            if (!m.level) fill(m, finger, "reflector", 31, 2);
            // One low-cost strip replaces all individual fingers at Far;
            // never repurpose the DRL as a headlight after a LOD change.
            if (m.level === 2) fill(m, crop(panel, 0.17, 0.77, 0.31, 0.51), "head", 35, 2);
            else fill(m, crop(finger, 0.16, 0.88, 0.12, 0.9), "head", 35);
          },
          car.previewOptics && i === Math.floor(count / 2) ? 2 : 1,
        );
      }
    } else {
      const u = lights === "boomerang" ? 0.41 : 0.52;
      const cell = socket(
        base,
        x0 + span * u,
        centre + tilt * (2 * u - 1) - 0.1 * h,
        0.18 * span,
        0.54 * h,
      );
      projector(car, id + ".projector1", cell, false, false);
      if (lights === "split")
        guide(car, id + ".projector1", crop(panel, 0.07, 0.55, 0.022, 0.219), false, false);
    }
    signal(car, id, crop(panel, 0.1, 0.33, 0.115, 0.225), false);
  }
}

/** @param car - Resolved rear styling. @param side - Signed X.
 * High vertical pods occupy only the outside quarter. Full-width bars meet
 * the centre bridge at x=.36. Low rear reflectors remain on the bumper. */
function tailLamp(car: Car, side: number): void {
  const { tailLights, lightSize } = car.p;
  const base = endPanel(car, -1, side);
  const id = side < 0 ? "rear.left" : "rear.right";
  const vertical = tailLights === "vertical",
    block = tailLights === "block";
  const x0 = vertical ? 0.74 : tailLights === "bar" ? 0.335 : block ? 0.554 : 0.455;
  const h = (vertical ? 0.192 : tailLights === "blade" ? 0.05 : 0.091) + lightSize * 0.00055;
  const centre = vertical ? 0.653 : 0.754;
  const panel = contour(
    crop(base, x0, 0.956, centre - h, centre + h),
    block || vertical || tailLights === "rings"
      ? [
          [0.085, 0.93],
          [0, 1],
          [0, 1],
          [0, 1],
          [0.09, 0.935],
        ]
      : [
          [0.36, 0.83],
          [0.135, 0.91],
          [0.02, 1],
          [0, 0.98],
          [0.14, 0.89],
        ],
  );
  mask(car, id, panel);
  if (tailLights === "rings") {
    for (const [i, x] of [0.594, 0.817].entries())
      projector(
        car,
        id + ".projector" + String(i + 1),
        socket(base, x, centre, 0.105, h * 0.85),
        true,
        true,
      );
    signal(car, id, crop(panel, 0.46, 0.54, 0.22, 0.78), true);
    return;
  }
  if (vertical || block) {
    // Independent horizontal cells in a single dark tower.
    const count = vertical ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const b = 0.282 + (i * 0.628) / count;
      const cell = crop(panel, 0.09, 0.91, b, b + 0.515 / count);
      car.add(id + ".stop" + String(i + 1), "StopLamp", cell.at(0.5, 0.5, 36), ["red"], (m) => {
        fill(m, cell, "red", 36, m.level === 2 ? 2 : 4);
      });
    }
    signal(car, id, crop(panel, 0.1, 0.9, 0.115, 0.234), true);
  } else {
    guide(car, id, panel, true, true);
    signal(car, id, crop(panel, 0.25, 0.77, 0.34, 0.51), true);
  }
}

/** @param car - Resolved vehicle. @param inner - Lamp root in half-widths.
 * Bridge only a specified lighting circuit. Both wings keep their own part
 * and emitter identities with or without a continuous centre strip. */
export function lighting(car: Car, inner: number): void {
  for (const side of [-1, 1]) {
    frontLamp(car, side, inner);
    tailLamp(car, side);
  }
  for (const end of [1, -1]) {
    if (end === 1 ? !car.p.lightBar : car.p.tailLights !== "bar") continue;
    const x = end === 1 ? inner + 0.052 : 0.379;
    const y = end === 1 ? 0.915 : 0.754;
    const bridge = crop(endPanel(car, end), -x, x, y - 0.037, y + 0.037);
    const paint: Paint = end === 1 ? "head" : "red";
    car.add(
      end === 1 ? "front.lightBar" : "rear.lightBar",
      "LightBar",
      bridge.at(0.5, 0.5, 38),
      ["black", paint],
      (m) => {
        const n = m.level === 2 ? 6 : 16;
        fill(m, bridge, "black", 31, n);
        fill(m, crop(bridge, 0, 1, 0.34, 0.79), paint, 39, n);
      },
    );
  }
}
