import { engineFittings } from "./engine-fittings";
import { cargoTrim } from "./cargo-trim";
import {
  curveSamples,
  loft,
  well,
  type Car,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** @param m - Current detail assignment. @returns Sides per service fitting. */
const sides = (m: Pen) => curveSamples(m, [8, 12, 20, 28], [6, 8, 10, 12], 6);

/** @param car - Hinged bonnet. @param p - Induction choice and finish.
 * @returns Nothing. Offset the air cleaner toward the passenger wing,
 * keeping the longitudinal cam cover and four individual plug leads visible.
 * The cylinder head is under the lid, not attached to it. */
export function powerUnit(car: Car, p: VazParameters) {
  const { roof, floor, z, half, length } = well(car, 1, 0.71, "body");
  const h = roof - floor;
  const pt = (x: number, y: number, t: number): V => [-half * x, floor + h * y, z + length * t];
  const cover: Paint =
    p.engineCover === "alloy" ? "disc" : p.engineCover === "black" ? "black" : "body";
  car.add("engineBay.engine", "EngineBlock", pt(0, 0.35, 0), ["gunmetal", "black"], (m) => {
    m.box("gunmetal", pt(0, 0.34, 0), [0.318, h * 0.652, length * 0.688]);
    m.box("black", pt(0, 0.675, 0), [0.317, h * 0.054, length * 0.743]);
  });
  car.add(
    "engineBay.engine.cover",
    "EngineCover",
    pt(-0.047, 0.789, -0.03),
    [cover, "gunmetal", "chrome"],
    (m) => {
      loft(
        m,
        sides(m),
        true,
        0.36,
        (x, t, y) => pt(-x * 0.261 - 0.047, y, t * 0.375 - 0.026),
        [0.668, 0, cover],
        [
          [0.668, 1, cover],
          [0.784, 0.947, cover],
          [0.842, 0.845, cover],
          [0.842, 0, cover],
        ],
      );
      m.rod("gunmetal", pt(-0.073, 0.829, 0.178), pt(-0.073, 0.889, 0.178), 0.032, sides(m));
      if (!m.level)
        for (const u of [-1, 1])
          for (let i = -1; i <= 1; i++)
            m.rod(
              "chrome",
              pt(-0.047 + u * 0.165, 0.839, i * 0.251),
              pt(-0.047 + u * 0.165, 0.857, i * 0.251),
              0.006,
              6,
            );
    },
  );
  car.add(
    "engineBay.intake",
    "AirCleaner",
    pt(0.351, 0.826, -0.039),
    ["plastic", "black", "gunmetal", "chrome"],
    (m) => {
      const f = (y: number) => pt(0.351, y, -0.064);
      m.rod("gunmetal", pt(0.167, 0.54, 0), f(0.832), 0.063, sides(m));
      if (p.intake === "box") {
        m.box("black", f(0.845), [0.207, 0.096, 0.269]);
        if (!m.level)
          for (let i = -3; i < 4; i++)
            m.box("plastic", pt(0.351, 0.845, -0.064 + i * 0.047), [0.181, 0.103, 0.012]);
      } else {
        const r = p.intake === "round" ? 0.152 : 0.085;
        const n = Math.max(8, sides(m) * 2);
        m.rod("black", f(0.741), f(0.948), r, n);
        m.rod("plastic", f(0.905), f(0.936), r + 0.007, n);
        if (m.level !== 2) {
          m.rod("black", f(0.943), f(0.957), r * 0.799, n);
          for (const a of [0, 2.094, 4.189]) {
            const dx = 0.58 * r * Math.cos(a),
              dz = 0.58 * r * Math.sin(a);
            const x = 0.351 + dx / half,
              t = -0.064 + dz / length;
            m.rod("chrome", pt(x, 0.95, t), pt(x, 0.972, t), 0.008, 6);
          }
        }
        m.rod("black", pt(0.54, 0.828, 0.024), pt(0.686, 0.781, 0.345), 0.041, sides(m));
      }
    },
  );
  car.add(
    "engineBay.radiator",
    "VehicleRadiator",
    pt(0, 0.47, 0.44),
    ["black", "disc", "gunmetal"],
    (m) => {
      m.box("gunmetal", pt(0, 0.44, 0.439), [half * 1.22, h * 0.772, length * 0.079]);
      m.box("black", pt(0, 0.822, 0.439), [half * 1.28, 0.047, length * 0.088]);
      if (m.level === 0)
        for (let i = -9; i <= 9; i++)
          m.box("disc", pt(0.059 * i, 0.841, 0.439), [0.004, 0.035, length * 0.093]);
    },
  );
  car.add(
    "engineBay.battery",
    "VehicleBattery",
    pt(0.868, 0.591, 0.126),
    ["plastic", "carbon", "chrome", "red"],
    (m) => {
      m.box("plastic", pt(0.868, 0.591, 0.126), [0.151, h * 0.364, 0.218]);
      m.box("carbon", pt(0.868, 0.797, 0.126), [0.154, h * 0.061, 0.222]);
      if (m.level === 0) {
        for (const i of [-1, 1]) {
          m.rod(
            i === 1 ? "red" : "chrome",
            pt(0.784, 0.805, 0.126 + i * 0.122),
            pt(0.784, 0.861, 0.126 + i * 0.122),
            0.016,
            10,
          );
        }
        m.box("chrome", pt(0.884, 0.841, 0.126), [0.121, 0.012, 0.029]);
      }
    },
    1,
  );
  for (const s of [-1, 1]) {
    const key = s < 0 ? "left" : "right";
    car.add(
      "engineBay." + key,
      "CoolantReservoir",
      pt(0.787 * s, 0.671, -0.269),
      ["white", "black"],
      (m) => {
        loft(
          m,
          sides(m),
          true,
          0.5,
          (x, t, y) => pt(0.787 * s - (x * 0.068) / half, y, -0.269 + (t * 0.06) / length),
          [0.489, 0, "white"],
          [
            [0.489, 0.84, "white"],
            [0.531, 1, "white"],
            [0.777, 1, "white"],
            [0.836, 0.85, "white"],
            [0.853, 0.54, "white"],
            [0.853, 0, "white"],
          ],
        );
        m.rod("black", pt(0.787 * s, 0.848, -0.269), pt(0.787 * s, 0.912, -0.269), 0.033, sides(m));
      },
      1,
    );
    car.add(
      "engineBay." + key + ".hose",
      "CoolantLine",
      pt(0.546 * s, 0.684, 0.349),
      ["rubber"],
      (m) => {
        const points = [
          pt(0.787 * s, 0.77, -0.27),
          pt(0.646 * s, 0.659, -0.235),
          pt(s * 0.621, 0.689, 0.243),
          pt(0.457 * s, 0.738, 0.44),
        ];
        points.slice(1).forEach((end, i) => {
          m.rod("rubber", points[i] ?? end, end, 0.013, 8);
        });
      },
      0,
    );
  }
  car.add(
    "engineBay.ignition",
    "Distributor",
    pt(-0.52, 0.677, 0.193),
    ["black", "gunmetal"],
    (m) => {
      m.rod("gunmetal", pt(-0.393, 0.297, 0.144), pt(-0.52, 0.661, 0.193), 0.042, sides(m));
      m.rod("black", pt(-0.52, 0.601, 0.193), pt(-0.52, 0.733, 0.193), 0.051, sides(m));
    },
    1,
  );
  car.add(
    "engineBay.ignition.leads",
    "PowerHarness",
    pt(-0.451, 0.722, 0),
    ["rubber", "chrome"],
    (m) => {
      for (let i = 0; i < 4; i++) {
        const t = (i - 1.5) * 0.164;
        const a = pt(-0.521, 0.727, 0.149 + 0.026 * i),
          b = pt(-0.533 - 0.023 * i, 0.821 - 0.014 * i, t),
          c = pt(-0.242, 0.699, t);
        m.rod("rubber", a, b, 0.006, 6);
        m.rod("rubber", b, c, 0.006, 6);
        m.rod("chrome", c, pt(-0.192, 0.632, t), 0.011, 7);
      }
    },
    0,
  );
  engineFittings(car, p, pt, half, length);
}

/** @param car - Well behind the passenger cell. @param p - Removable equipment.
 * @returns Nothing. A vertical spare and strapped tank occupy the two side
 * recesses. The luggage floor is pressed sheet steel under optional carpet. */
export function luggage(
  car: Car,
  p: Pick<VazParameters, "bootLining" | "bootMat" | "spareWheel" | "toolkit">,
) {
  const lined = p.bootLining === "carpet";
  const { roof, floor, z, half, length } = well(car, -1, 0.85, lined ? "seat" : "body");
  const h = roof - floor;
  const pt = (x: number, y: number, t: number): V => [-half * x, floor + h * y, z + length * t];
  if (lined) cargoTrim(car, pt, half, h, length, p.spareWheel, p.bootMat);
  else {
    car.add("cargoWell.liner", "CargoLiner", pt(0, 0.019, 0), ["body", "plastic", "trim"], (m) => {
      m.box(p.bootMat ? "plastic" : "body", pt(0, 0.019, 0), [half * 1.431, 0.027, length * 0.957]);
      if (!m.level && !p.bootMat)
        for (let i = -5; i <= 5; i++)
          m.box("body", pt(i * 0.121, 0.053, 0), [0.021, 0.011, length * 0.811]);
      m.box("trim", pt(0, 0.078, -0.471), [0.116, 0.023, 0.025]);
    });
    car.add(
      "cargoWell.tank",
      "FuelTank",
      pt(0.787, 0.47, 0),
      ["black", "gunmetal", "trim"],
      (m) => {
        loft(
          m,
          sides(m),
          true,
          0.37,
          (x, t, y) => pt(0.787 - x * 0.185, y, t * 0.455),
          [0.003, 0, "black"],
          [
            [0.003, 0.911, "black"],
            [0.11, 1, "black"],
            [0.632, 1, "black"],
            [0.82, 0.802, "black"],
            [0.827, 0, "black"],
          ],
        );
        m.rod("gunmetal", pt(0.813, 0.663, -0.129), pt(1.222, 0.899, 0.068), 0.029, sides(m));
        if (m.level === 0)
          for (const u of [-1, 1]) {
            m.box("gunmetal", pt(0.603, 0.357, 0.213 * u), [0.012, h * 0.699, 0.029]);
            m.box("trim", pt(0.788, 0.829, 0.213 * u), [half * 0.34, 0.011, 0.029]);
          }
      },
    );
    if (p.spareWheel)
      car.add(
        "cargoWell.spare",
        "SpareWheel",
        pt(-0.797, 0.486, 0),
        ["tyre", "rim", "plastic", "black"],
        (m) => {
          const radius = Math.min(length * 0.486, h * 0.477);
          const n = 2 * sides(m);
          m.rod("tyre", pt(-0.936, 0.486, 0), pt(-0.685, 0.486, 0), radius, n);
          m.rod("rim", pt(-0.94, 0.486, 0), pt(-0.679, 0.486, 0), radius * 0.622, n);
          m.rod("black", pt(-0.699, 0.486, 0), pt(-0.663, 0.486, 0), radius * 0.225, n);
          if (m.level === 0) {
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI) / 4;
              const r = radius * 0.459;
              const ptR = (x: number): V =>
                pt(x, 0.486 + (r * Math.cos(a)) / h, (r * Math.sin(a)) / length);
              m.rod("plastic", ptR(-0.684), ptR(-0.673), 0.013, 8);
            }
            m.box("black", pt(-0.65, 0.486, 0), [0.018, h * 0.873, 0.033]);
          }
        },
      );
  }
  if (p.toolkit)
    car.add(
      "cargoWell.tools",
      "ToolRoll",
      pt(-0.324, 0.182, 0.224),
      ["plastic", "seat"],
      (m) => {
        m.rod("plastic", pt(-0.537, 0.182, 0.224), pt(-0.088, 0.182, 0.224), h * 0.124, sides(m));
        for (const x of [-0.481, -0.164])
          m.rod("seat", pt(x, 0.182, 0.224), pt(x + 0.024, 0.182, 0.224), h * 0.13, sides(m));
      },
      1,
    );
}
