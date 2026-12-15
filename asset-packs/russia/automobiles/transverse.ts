import {
  curveSamples,
  loft,
  well,
  type Car,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { pipe } from "./vaz-2105/engine-fittings";

export interface TransverseOptions {
  readonly intake: "round" | "box" | "sport";
  readonly engineCover: "black" | "alloy" | "painted";
  readonly strutBrace: boolean;
  readonly ignitionLeads: "contrast" | "rubber" | "grey";
}

const n = (m: Pen) => curveSamples(m, [6, 10, 16, 24], [5, 6, 8, 10], 5);

/** @param car - Right-handed car, +Z forward and +X to the driver.
 * @param p - Selected induction, cover, loom and brace.
 * @returns Nothing. The inline four spans X, with the transmission on the
 * driver's end and toothed belt at the other. Every component belongs to
 * the fixed well; only the bonnet and its reinforcements pivot. Map upper
 * hardware below the sampled deck, never to a preset-specific world Y. */
export function transverse(car: Car, p: TransverseOptions) {
  const { roof, floor, z, half, length } = well(car, 1, 0.78, "gunmetal", true),
    h = roof - floor;
  const at = (x: number, y: number, t: number): V => [x * half, floor + y * h, z + t * length];
  const cover: Paint =
    p.engineCover === "alloy" ? "disc" : p.engineCover === "black" ? "black" : "body";
  car.add("engineBay.engine", "EngineBlock", at(-0.19, 0.35, 0), ["gunmetal", "black"], (m) => {
    m.box("gunmetal", at(-0.19, 0.351, 0), [half * 1.08, h * 0.636, length * 0.397]);
    m.box("black", at(-0.19, 0.68, 0), [half * 1.1, h * 0.04, length * 0.41]);
  });
  car.add(
    "engineBay.engine.cover",
    "EngineCover",
    at(-0.195, 0.768, 0.044),
    [cover, "gunmetal", "chrome"],
    (m) => {
      loft(
        m,
        2 * n(m),
        true,
        0.26,
        (x, t, y) => at(-0.19 - 0.49 * x, y, 0.043 + t * 0.123),
        [0.692, 0, cover],
        [
          [0.692, 1, cover],
          [0.818, 0.947, cover],
          [0.859, 0.842, cover],
          [0.859, 0, cover],
        ],
      );
      m.rod("gunmetal", at(-0.47, 0.85, 0.045), at(-0.47, 0.905, 0.045), 0.031, n(m));
      if (!m.level) {
        for (const t of [-0.015, 0.03, 0.075])
          m.box(cover, at(-0.113, 0.864, t), [0.53 * half, 0.006, 0.009]);
        for (const s of [-1, 1])
          for (let i = -1; i <= 1; i++)
            m.rod(
              "chrome",
              at(-0.19 + 0.31 * i, 0.805, 0.044 + s * 0.098),
              at(-0.19 + 0.31 * i, 0.867, 0.044 + s * 0.098),
              0.007,
              6,
            );
      }
    },
  );
  car.add(
    "engineBay.gearbox",
    "Transaxle",
    at(0.537, 0.34, 0),
    ["gunmetal", "disc", "black"],
    (m) => {
      m.box("gunmetal", at(0.568, 0.293, -0.015), [half * 0.449, h * 0.469, length * 0.353]);
      m.rod("disc", at(0.314, 0.335, -0.035), at(0.565, 0.335, -0.035), 0.126, n(m));
      m.rod("black", at(0.758, 0.283, -0.031), at(0.841, 0.283, -0.031), 0.083, n(m));
      if (!m.level)
        for (let i = 0; i < 6; i++)
          m.box("disc", at(0.489 + 0.048 * i, 0.536, -0.01), [0.008, 0.016, length * 0.25]);
    },
  );
  car.add(
    "engineBay.timing",
    "TimingCover",
    at(-0.747, 0.472, 0.032),
    ["black", "plastic"],
    (m) => {
      m.box("black", at(-0.747, 0.499, 0.032), [half * 0.112, h * 0.578, 0.147]);
      m.rod("plastic", at(-0.806, 0.708, 0.032), at(-0.686, 0.708, 0.032), 0.073, n(m));
    },
    1,
  );

  // A low snorkel leaves the stamped cam cover, four boots and distributor
  // visible. The same intake socket accepts a carburettor pan or a later box.
  car.add(
    "engineBay.intake",
    "AirCleaner",
    at(-0.132, 0.813, -0.221),
    ["black", "gunmetal", "plastic", "chrome"],
    (m) => {
      const c = (y: number) => at(-0.132, y, -0.221);
      m.rod("gunmetal", at(-0.132, 0.49, -0.13), c(0.825), 0.052, n(m));
      if (p.intake === "box") {
        m.box("black", c(0.823), [0.316, h * 0.184, 0.152]);
        if (!m.level)
          for (let k = -3; k <= 3; k++)
            m.box("plastic", at(-0.132 + k * 0.072, 0.918, -0.221), [0.012, 0.009, 0.141]);
      } else {
        const r = p.intake === "round" ? 0.137 : 0.083;
        m.rod("black", c(0.727), c(0.905), r, 2 * n(m));
        m.rod("plastic", c(0.896), c(0.936), r + 0.006, 2 * n(m));
        if (m.level < 2) {
          m.rod("black", c(0.932), c(0.945), r * 0.754, 2 * n(m));
          for (let k = 0; k < 3; k++) {
            const a = (2 * Math.PI * k) / 3,
              x = -0.132 + (0.59 * r * Math.cos(a)) / half,
              t = -0.221 + (0.59 * r * Math.sin(a)) / length;
            m.rod("chrome", at(x, 0.939, t), at(x, 0.961, t), 0.007, 6);
          }
        }
      }
      pipe(m, "black", 0.039, [
        c(0.821),
        at(-0.47, 0.822, -0.243),
        at(-0.7, 0.79, -0.197),
        at(-0.814, 0.726, -0.148),
      ]);
    },
  );
  car.add(
    "engineBay.radiator",
    "VehicleRadiator",
    at(0, 0.42, 0.458),
    ["black", "disc", "gunmetal"],
    (m) => {
      m.box("gunmetal", at(0, 0.424, 0.458), [half * 1.176, h * 0.737, length * 0.086]);
      m.box("black", at(0, 0.812, 0.458), [half * 1.216, 0.041, length * 0.094]);
      if (!m.level)
        for (let i = -8; i <= 8; i++)
          m.box("disc", at(0.061 * i, 0.813, 0.455), [0.006, 0.048, length * 0.103]);
    },
  );
  car.add(
    "engineBay.battery",
    "VehicleBattery",
    at(0.776, 0.46, 0.255),
    ["plastic", "carbon", "chrome", "red", "rubber"],
    (m) => {
      m.box("plastic", at(0.776, 0.458, 0.255), [0.174, h * 0.471, 0.221]);
      m.box("carbon", at(0.776, 0.719, 0.255), [0.18, h * 0.056, 0.225]);
      if (!m.level) {
        for (const s of [-1, 1]) {
          const t = 0.255 + s * 0.121;
          m.rod(s > 0 ? "red" : "chrome", at(0.689, 0.742, t), at(0.689, 0.794, t), 0.013, 8);
          pipe(m, "rubber", 0.007, [
            at(0.689, 0.775, t),
            at(0.575, 0.753, t),
            at(0.544, 0.571, 0.188),
            at(0.509, 0.509, 0.128),
          ]);
        }
        m.box("chrome", at(0.776, 0.758, 0.255), [0.18, 0.009, 0.023]);
      }
    },
    1,
  );
  car.add(
    "engineBay.ignition",
    "Distributor",
    at(0.416, 0.714, 0.039),
    ["gunmetal", "black"],
    (m) => {
      m.rod("gunmetal", at(0.256, 0.714, 0.039), at(0.413, 0.714, 0.039), 0.045, n(m));
      m.rod("black", at(0.383, 0.714, 0.039), at(0.486, 0.714, 0.039), 0.053, n(m));
    },
    1,
  );
  const wire: Paint =
    p.ignitionLeads === "contrast" ? "accent" : p.ignitionLeads === "grey" ? "plastic" : "rubber";
  car.add(
    "engineBay.ignition.leads",
    "PowerHarness",
    at(0.007, 0.768, 0.204),
    [wire, "chrome"],
    (m) => {
      for (let i = 0; i < 4; i++) {
        const x = -0.551 + i * 0.226;
        pipe(m, wire, 0.006, [
          at(0.451, 0.761 - 0.02 * i, 0.081),
          at(0.474, 0.806 - 0.029 * i, 0.166 + 0.018 * i),
          at(0.366, 0.813 - 0.02 * i, 0.247 - 0.019 * i),
          at(x + 0.053, 0.813 - 0.012 * i, 0.231 - 0.01 * i),
          at(x, 0.688, 0.198),
        ]);
        m.rod("chrome", at(x, 0.693, 0.199), at(x, 0.615, 0.154), 0.012, 8);
      }
    },
    0,
  );
  for (const s of [-1, 1]) {
    const name = car.isLeft(s) ? "left" : "right";
    const pt = (y: number) => at(s * 0.94, y, -0.134);
    car.add(
      "engineBay." + name + "Tower",
      "SuspensionTurret",
      pt(0.733),
      ["body", "gunmetal", "disc"],
      (m) => {
        const [x, , z] = pt(0.746);
        const b = Math.min(
          pt(0.815)[1] - 0.008,
          Math.max(2 * car.d.r + car.d.travel + 0.006, pt(0.218)[1]),
        );
        m.rod("body", [x, b, z], pt(0.815), 0.074, n(m));
        m.rod("gunmetal", pt(0.81), pt(0.849), 0.059, n(m));
        m.rod("disc", pt(0.838), pt(0.88), 0.027, 6);
        if (!m.level)
          for (const a of [0, 2.094, 4.189]) {
            const stud = (y: number): V => [
              x + 0.044 * Math.cos(a),
              pt(y)[1],
              z + 0.044 * Math.sin(a),
            ];
            m.rod("disc", stud(0.84), stud(0.863), 0.007, 6);
          }
      },
      1,
    );
    const coolant = s > 0,
      x = coolant ? 0.834 : -0.91,
      t = coolant ? -0.357 : 0.285;
    car.add(
      "engineBay." + (coolant ? "expansion" : "washer"),
      coolant ? "CoolantReservoir" : "WasherBottle",
      at(x, 0.662, t),
      ["white", "black", "plastic"],
      (m) => {
        m.box("white", at(x, 0.613, t), [0.149, h * 0.359, 0.128]);
        m.rod("plastic", at(x, 0.784, t), at(x, 0.845, t), 0.043, n(m));
        m.rod("black", at(x, 0.842, t), at(x, 0.884, t), 0.037, n(m));
      },
      1,
    );
  }
  car.add(
    "engineBay.brake",
    "BrakeServo",
    at(0.492, 0.565, -0.425),
    ["black", "white", "disc"],
    (m) => {
      m.rod("black", at(0.492, 0.559, -0.502), at(0.492, 0.559, -0.387), 0.098, n(m));
      m.rod("disc", at(0.492, 0.559, -0.39), at(0.492, 0.559, -0.177), 0.025, n(m));
      m.box("white", at(0.492, 0.713, -0.271), [0.067, 0.07, 0.108]);
      m.rod("black", at(0.492, 0.762, -0.268), at(0.492, 0.825, -0.268), 0.027, n(m));
    },
    1,
  );
  car.add(
    "engineBay.alternator",
    "Alternator",
    at(-0.562, 0.483, 0.286),
    ["disc", "gunmetal", "black"],
    (m) => {
      m.rod("disc", at(-0.689, 0.463, 0.284), at(-0.443, 0.463, 0.284), 0.068, n(m));
      m.rod("gunmetal", at(-0.756, 0.463, 0.284), at(-0.684, 0.463, 0.284), 0.036, n(m));
      if (!m.level)
        for (const u of [-1, 1])
          m.rod(
            "black",
            at(-0.74, 0.463 + u * 0.076, 0.284),
            at(-0.74, 0.341 + u * 0.082, 0.032),
            0.009,
            6,
          );
    },
    1,
  );
  car.add(
    "engineBay.hoses",
    "CoolantLine",
    at(0.404, 0.761, 0.332),
    ["rubber", "disc"],
    (m) => {
      pipe(
        m,
        "rubber",
        0.016,
        [
          at(0.286, 0.563, 0.057),
          at(0.4, 0.669, 0.179),
          at(0.46, 0.711, 0.272),
          at(0.468, 0.743, 0.447),
        ],
        true,
      );
      pipe(
        m,
        "rubber",
        0.011,
        [
          at(0.833, 0.685, -0.319),
          at(0.758, 0.648, -0.181),
          at(0.563, 0.584, -0.132),
          at(0.228, 0.541, -0.122),
        ],
        true,
      );
      pipe(
        m,
        "rubber",
        0.013,
        [
          at(-0.567, 0.459, 0.109),
          at(-0.424, 0.531, 0.183),
          at(-0.346, 0.593, 0.319),
          at(-0.357, 0.668, 0.441),
        ],
        true,
      );
    },
    1,
  );
  // Rubber grommets and an insulated loom run across the fixed firewall.
  // Keep this inside the measured cowl return. The brace remains a
  // separate switch; neither item follows the body-colour bonnet.
  car.add(
    "engineBay.firewallLoom",
    "PowerHarness",
    at(-0.28, 0.881, -0.496),
    ["rubber", "black", "gunmetal", "chrome", "plastic", "disc"],
    (m) => {
      m.box("rubber", at(0, 0.843, -0.536), [1.95 * half, 0.104, 0.038]);
      m.box("black", at(-0.722, 0.814, -0.414), [0.192, 0.096, 0.128]);
      m.box("plastic", at(-0.722, 0.942, -0.414), [0.204, 0.02, 0.131]);
      if (m.level) return;
      for (let i = 0; i < 5; i++)
        m.box("gunmetal", at(-0.86 + 0.069 * i, 0.971, -0.414), [0.006, 0.005, 0.093]);
      for (const x of [-0.9, -0.49, 0.1, 0.49, 0.91]) {
        m.rod("gunmetal", at(x, 0.867, -0.524), at(x, 0.867, -0.473), 0.023, n(m));
        m.rod("chrome", at(x, 0.867, -0.476), at(x, 0.867, -0.456), 0.009, 6);
      }
      pipe(
        m,
        "rubber",
        0.011,
        [
          at(-0.694, 0.83, -0.371),
          at(-0.585, 0.833, -0.287),
          at(-0.49, 0.855, -0.417),
          at(-0.34, 0.87, -0.451),
          at(0.409, 0.873, -0.465),
          at(0.69, 0.842, -0.44),
          at(0.895, 0.819, -0.246),
          at(0.909, 0.792, 0.063),
          at(0.844, 0.717, 0.157),
        ],
        true,
      );
      pipe(
        m,
        "rubber",
        0.012,
        [
          at(-0.884, 0.802, -0.319),
          at(-0.995, 0.752, 0.02),
          at(-0.946, 0.778, 0.179),
          at(-0.86, 0.677, 0.249),
        ],
        true,
      );
    },
    1,
  );
  if (p.strutBrace)
    car.add(
      "engineBay.brace",
      "StrutBrace",
      at(0, 0.932, -0.43),
      ["accent", "disc"],
      (m) => {
        const arm = (s: number) => [
          at(s * 0.94, 0.86, -0.134),
          at(s * 0.984, 0.943, -0.234),
          at(s * 0.725, 0.947, -0.438),
          at(s * 0.47, 0.945, -0.446),
        ];
        pipe(m, "accent", 0.014, [...arm(-1), ...arm(1).reverse()], true);
        for (const s of [-1, 1])
          m.rod("disc", at(s * 0.94, 0.835, -0.134), at(s * 0.94, 0.883, -0.134), 0.042, n(m));
      },
      1,
    );
}
