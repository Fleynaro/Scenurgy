import { verticalTail } from "./wagon";
import { bonnetCrown, crownGrille, insetBar, stackedTail } from "./crowned-trim";
import { foldedBar, roundUnits, insetTail } from "./optical-stock";
import {
  curveSamples,
  numberPlate,
  type Car,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** @param car - Body and axle stations. @param p - Period or aftermarket trim.
 * @returns Nothing. These are optical owners, not painted areas of the bumper.
 * The standard interaction/damage decorators resolve each lamp independently. */
export function fascia(car: Car, p: VazParameters) {
  const lift = car.d.floor - 0.213;
  for (const end of [1, -1]) {
    const root = end === 1 ? "front" : "rear";
    const rolled = p.bumperSection === "rolled";
    const y = (rolled ? 0.398 : end === 1 ? 0.448 : 0.425) + lift;
    const bright: Paint =
      p.bumperTrim === "black" ? "plastic" : p.bumperTrim === "painted" ? "body" : "chrome";
    car.add(
      root,
      "Bumper",
      [0, y, 2 * end],
      [
        ...new Set<Paint>([
          "black",
          bright,
          "rubber",
          ...(p.bumperSection === "rubStrip" ? ["trim" as const] : []),
        ]),
      ],
      (m) => {
        if (p.bumperGuards)
          for (const s of [-1, 1]) {
            m.box("rubber", [s * 0.397, y, 2.041 * end], [0.064, 0.151, 0.084]);
            m.box("black", [s * 0.397, y, 2.082 * end], [0.052, 0.13, 0.011]);
          }
        if (p.bumperSection === "rubStrip") {
          insetBar(m, end, y, bright);
          return;
        }
        if (rolled) {
          foldedBar(m, end, y, bright);
          return;
        }
        m.box("black", [0, y, 1.999 * end], [1.603, 0.125, 0.136]);
        m.box(bright, [0, y, 2.062 * end], [1.425, 0.107, 0.019]);
        m.box("rubber", [0, y + 0.044, 2.068 * end], [1.429, 0.023, 0.009]);
        for (const s of [-1, 1]) {
          m.box("black", [s * 0.759, y, 1.91 * end], [0.105, 0.133, 0.284]);
          if (m.level === 0)
            m.rod(bright, [s * 0.558, y, 2.07 * end], [s * 0.558, y, 2.074 * end], 0.009, 10);
        }
      },
    );
    if (p.plate) numberPlate(car, end, end < 0 && car.p.body === "wagon" ? "boot" : root);
  }
  const y = (p.headlamps === "twinRound" ? 0.697 : 0.684) + lift;
  if (p.grilleRise > 0) bonnetCrown(car, p);
  const slat: Paint = p.grilleFinish === "bright" ? "chrome" : "plastic";
  const bar: Paint = p.grilleFinish === "bright" ? "trim" : "black";
  // The rectangular, end-to-end assembly is quite shallow. Set it proud of
  // the rounded steel pressing with the amber corner riding the wing return.
  car.add(
    "front.grille",
    "RadiatorGrille",
    [0, y, 2.003],
    [
      ...new Set<Paint>([
        "black",
        "void",
        slat,
        bar,
        ...(p.grilleFrame ? ["chrome" as const] : []),
      ]),
    ],
    (m) => {
      m.box("black", [0, y, 1.989], [1.5, 0.227, 0.049]);
      if (p.grilleRise > 0) {
        crownGrille(m, y, p, slat, bar);
        return;
      }
      m.box("void", [0, y, 2.014], [0.743, 0.196, 0.01]);
      const n = m.level === 2 ? 3 : p.grilleRows;
      for (let i = 0; i < n; i++)
        m.box(slat, [0, y + 0.182 * ((i + 0.5) / n - 0.5), 2.022], [0.753, 0.087 / n, 0.018]);
      for (const x of [-0.376, 0.376]) m.box("black", [x, y, 2.022], [0.018, 0.213, 0.026]);
      if (m.level === 0)
        for (let i = 0; i < p.grilleUprights; i++) {
          const x = (i / (p.grilleUprights - 1) - 0.5) * 0.632;
          m.box(bar, [x, y, 2.02], [0.007, 0.184, 0.009]);
        }
      if (p.grilleFrame)
        for (const s of [-1, 1]) {
          m.box("chrome", [0, y + s * 0.111, 2.024], [1.49, 0.012, 0.017]);
          m.box("chrome", [s * 0.739, y, 2.023], [0.012, 0.218, 0.018]);
        }
    },
  );
  const offset = p.grilleRise > 0 ? 0.013 : 0;
  car.add(
    "front.grille.badge",
    "Emblem",
    [0, y, 2.041 + offset],
    ["chrome", "black"],
    (m) => {
      m.box("chrome", [0, y, 2.038 + offset], [0.05, 0.09, 0.013]);
      m.box("black", [0, y, 2.045 + offset], [0.041, 0.082, 0.005]);
      if (m.level === 0) {
        // A raised sail and a shallow arc, not a decal on the grille texture.
        m.rod(
          "chrome",
          [0.004, y + 0.032, 2.05 + offset],
          [0.004, y - 0.015, 2.05 + offset],
          0.002,
          5,
        );
        m.rod(
          "chrome",
          [-0.011, y - 0.006, 2.05 + offset],
          [0.004, y + 0.027, 2.05 + offset],
          0.0024,
          5,
        );
        for (const s of [-1, 1])
          m.rod(
            "chrome",
            [s * 0.015, y - 0.012, 2.05 + offset],
            [0, y - 0.023, 2.05 + offset],
            0.002,
            5,
          );
      }
    },
    1,
  );
  for (const s of [-1, 1]) {
    const side = car.isLeft(s) ? "left" : "right",
      x = s * 0.524;
    if (p.headlamps === "twinRound") roundUnits(car, side, s, y);
    else {
      car.add(
        "front." + side,
        "Headlamp",
        [x, y, 2.018],
        ["black", "head", "reflector", "chrome"],
        (m) => {
          m.box("black", [x, y, 2.017], [0.291, 0.205, 0.019]);
          m.box("reflector", [x, y, 2.026], [0.276, 0.183, 0.008]);
          m.box("head", [x, y, 2.031], [0.268, 0.171, 0.011]);
          if (m.level) return;
          const n = curveSamples(m, [4, 9, 17, 27], [3, 3, 3, 3], 2);
          for (let i = 1; i <= n; i++)
            m.box("reflector", [x + 0.25 * (i / (n + 1) - 0.5), y, 2.037], [0.0018, 0.158, 0.002]);
          for (const up of [-1, 1])
            m.box("chrome", [x, y + up * 0.077, 2.038], [0.246, 0.003, 0.003]);
        },
      );
      car.add(
        "front." + side + ".indicator",
        "Indicator",
        [s * 0.703, y, 2.026],
        ["amber", "black"],
        (m) => {
          m.box("black", [s * 0.703, y, 1.973], [0.082, 0.207, 0.115]);
          m.box("amber", [s * 0.703, y, 2.028], [0.072, 0.179, 0.015]);
        },
      );
    }
    if (p.fogLights)
      car.add(
        "front." + side + "Fog",
        "FogLamp",
        [s * 0.443, y - 0.383, 2.014],
        ["black", "fog"],
        (m) => {
          m.box("black", [s * 0.443, y - 0.374, 2.007], [0.169, 0.124, 0.073]);
          m.box("fog", [s * 0.443, y - 0.383, 2.044], [0.137, 0.074, 0.015]);
        },
      );
    if (car.p.body === "wagon" || p.tailLenses === "vertical")
      verticalTail(car, side, s, 0.684 + lift);
    else if (p.tailLenses === "stacked") stackedTail(car, side, s, 0.686 + lift);
    else if (p.tailLenses === "inset") insetTail(car, side, s, 0.645 + lift);
    else {
      const z = -2.016,
        y = 0.684 + lift;
      car.add("rear." + side, "TailLamp", [x, y - 0.014, z], ["rubber", "red", "trim"], (m) => {
        m.box("rubber", [x, y - 0.014, z + 0.035], [0.426, 0.182, 0.085]);
        m.box("red", [x, y - 0.013, z - 0.014], [0.399, 0.155, 0.015]);
        if (m.level === 0) {
          for (const u of [0.455, 0.562, 0.643])
            m.box("rubber", [s * u, y - 0.014, z - 0.03], [0.005, 0.16, 0.009]);
          m.box("trim", [x, y - 0.014, z - 0.025], [0.403, 0.004, 0.008]);
        }
      });
      car.add(
        "rear." + side + ".indicator",
        "Indicator",
        [s * 0.688, y + 0.026, z - 0.024],
        ["amber"],
        (m) => {
          m.box("amber", [s * 0.688, y + 0.026, z - 0.024], [0.072, 0.073, 0.009]);
        },
      );
      car.add(
        "rear." + side + ".reverse",
        "ReverseLamp",
        [s * 0.501, y - 0.052, z - 0.024],
        ["reflector"],
        (m) => {
          m.box("reflector", [s * 0.505, y - 0.052, z - 0.024], [0.1, 0.068, 0.009]);
        },
      );
    }
    if (car.isLeft(s) || p.exhaust === "dual")
      car.add(
        "rear." + side + "Pipe",
        "Tailpipe",
        [s * 0.53, lift + 0.186, -1.95],
        ["chrome", "void"],
        (m) => {
          for (const offset of p.exhaust === "twin" ? [-0.038, 0.038] : [0]) {
            const x = s * 0.53 + offset;
            const n = curveSamples(m, [8, 12, 20, 28], [6, 8, 8, 12], 5);
            m.rod("chrome", [x, lift + 0.186, -1.76], [x, lift + 0.186, -2.061], 0.032, n);
            m.rod("void", [x, lift + 0.186, -2.06], [x, lift + 0.186, -2.063], 0.027, n);
          }
        },
        1,
      );
  }
  if (p.splitter)
    car.add("front.splitter", "Splitter", [0, lift + 0.201, 2], ["black", "accent"], (m) => {
      m.box("black", [0, lift + 0.226, 1.988], [1.501, 0.119, 0.105]);
      m.box("accent", [0, lift + 0.167, 2.016], [1.555, 0.029, 0.113]);
    });
}
