import {
  curveSamples,
  loft,
  previewCabinDatums,
  steeringColumn,
  type Car,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { steeringRing } from "../vaz-2105/dashboard";
import { dial } from "../vaz-2105/rectangular-cluster";
import type { SamaraIIParameters } from "./parameters";

/** @param car - Both bodies use the same steering and accelerator hard points.
 * @param p - Independent cabin trim and accessories.
 * @returns Nothing. The rounded binnacle is part of the instrument panel,
 * not a rotating wheel accessory. Keep the left and right ducts clear of
 * the side door cards and use the same hand plane as the driver rig. */
export function samaraDashboard(car: Car, p: SamaraIIParameters) {
  const { d } = car,
    { hub, axis } = steeringColumn(car),
    { floor } = previewCabinDatums(d);
  const id = "cabin.dash",
    x = hub[0],
    h = d.belt + 0.002;
  const column = (z: number): V => [x, hub[1] + ((z - hub[2]) * axis[1]) / axis[2], z];
  car.add(id, "Dashboard", [0, h - 0.072, 0.744], ["dash", "black", "plastic"], (m) => {
    const n = curveSamples(m, [12, 20, 28, 36], [8, 12, 16, 20], 8);
    loft(
      m,
      n,
      false,
      0.315,
      (u, v, t) => [u * 0.681, h - 0.084 + v * 0.116, t],
      [0.645, 0, "dash"],
      [
        [0.645, 0.879, "dash"],
        [0.651, 0.926, "dash"],
        [0.663, 0.967, "dash"],
        [0.676, 1, "dash"],
        [d.frontBase, 1, "dash"],
        [d.frontBase, 0.01, "dash"],
      ],
    );
    m.box("black", [0, h + 0.031, 0.778], [1.287, 0.012, 0.186]);
    m.rod("black", column(hub[2] + 0.027), column(0.71), 0.043, n);
    if (!m.level)
      for (const s of [-1, 1]) {
        const [, a, b] = column(hub[2] + 0.134);
        m.rod("black", [x, a, b], [x + s * 0.17, a + 0.026, b - 0.047], 0.009, 8);
        m.rod(
          "plastic",
          [x + s * 0.143, a + 0.023, b - 0.043],
          [x + s * 0.19, a + 0.027, b - 0.047],
          0.013,
          10,
        );
      }
  });
  steeringRing(car, p);
  car.add(
    id + ".cluster",
    "InstrumentCluster",
    [x, h + 0.044, 0.67],
    ["dash", "black", "white", "amber"],
    (m) => {
      const n = curveSamples(m, [12, 20, 28, 36], [8, 12, 16, 20], 8);
      loft(
        m,
        n,
        false,
        0.564,
        (u, v, t) => [x + u * 0.23, h + 0.045 + v * 0.098, t],
        [0.653, 0, "black"],
        [
          [0.653, 0.91, "black"],
          [0.639, 0.944, "black"],
          [0.641, 1, "dash"],
          [0.717, 0.962, "dash"],
          [0.756, 0.723, "dash"],
          [0.78, 0.015, "dash"],
        ],
      );
      if (!m.level)
        for (let k = -3; k <= 3; k++)
          m.box(
            k === 1 ? "amber" : "white",
            [x + 0.019 * k, h + 0.113, 0.652],
            [0.012, 0.005, 0.002],
          );
    },
    1,
  );
  // Period instrument pack: the temperature and tank gauges occupy the
  // shoulders of the two main instruments, not a second row above them.
  for (const s of [-1, 1]) {
    dial(car, s > 0 ? "rpm" : "speed", x + s * 0.064, h + 0.044, 0.058, -2.22);
    dial(car, s > 0 ? "coolant" : "fuel", x + s * 0.162, h + 0.043, 0.034, -0.81 * s);
  }
  // The cluster face is slightly recessed into its padded surround.
  car.add(
    id + ".stack",
    "CentreConsole",
    [0, h - 0.131, 0.608],
    ["plastic", "black", "dash"],
    (m) => {
      m.box("dash", [0, h - 0.137, 0.652], [0.263, 0.391, 0.127]);
      m.box("plastic", [0, h - 0.129, 0.581], [0.236, 0.354, 0.019]);
      m.box("black", [0, h - 0.248, 0.569], [0.195, 0.068, 0.009]);
      if (!m.level) {
        m.box("dash", [0, h - 0.256, 0.56], [0.156, 0.009, 0.026]);
        m.box("black", [0, h - 0.296, 0.554], [0.234, 0.043, 0.043]);
      }
    },
    1,
  );
  for (const [name, a, b] of [
    ["left", 0.603, 0.639],
    ["middleLeft", 0.053, 0.568],
    ["middleRight", -0.053, 0.568],
    ["right", -0.607, 0.639],
  ] as const) {
    const y = h - 0.011;
    car.add(
      id + "." + name + "Vent",
      "AirVent",
      [a, y, b],
      ["black", "plastic", "void"],
      (m) => {
        const round = p.ventShape === "round";
        if (round) m.rod("black", [a, y, b + 0.012], [a, y, b - 0.004], 0.042, 16);
        else m.box("void", [a, y, b], [0.099, 0.063, 0.013]);
        for (let i = -2; i <= 2; i++) {
          const w = round ? 2 * Math.sqrt(0.036 ** 2 - (0.011 * i) ** 2) : 0.091;
          m.box("plastic", [a, y + 0.011 * i, b - 0.008], [w, 0.004, 0.009]);
        }
        m.box("plastic", [a + 0.006, y, b - 0.015], [0.009, 0.018, 0.005]);
      },
      1,
    );
  }
  car.add(
    id + ".climate",
    "ClimateControl",
    [0, h - 0.105, 0.56],
    ["void", "plastic", "white", "red", "accent"],
    (m) => {
      const y = h - 0.137;
      for (let k = -1; k <= 1; k++) {
        m.box("void", [0.025, y + 0.017 * k, 0.568], [0.128, 0.008, 0.012]);
        m.box("white", [0.025 - 0.022 * k, y + 0.017 * k, 0.556], [0.017, 0.012, 0.014]);
      }
      m.box("red", [-0.005, y + 0.03, 0.564], [0.067, 0.005, 0.005]);
      m.box("accent", [0.059, y + 0.03, 0.564], [0.058, 0.005, 0.005]);
      m.rod("plastic", [-0.075, y, 0.57], [-0.075, y, 0.549], 0.024, 14);
      m.box("white", [-0.075, y + 0.012, 0.549], [0.003, 0.012, 0.003]);
    },
    1,
  );
  for (let i = -2; i <= 2; i++) {
    const at: V = [i * 0.041, h - 0.077, 0.563];
    car.add(
      id + ".key" + String(i + 3),
      "DashboardSwitch",
      at,
      ["black", "white", "red"],
      (m) => {
        m.box("black", at, [0.034, 0.034, 0.022]);
        m.box(
          i === 0 ? "red" : "white",
          [at[0], at[1] + 0.003, 0.551],
          [i === 0 ? 0.016 : 0.009, i === 0 ? 0.015 : 0.004, 0.003],
        );
      },
      0,
    );
  }
  if (p.radio || p.tripComputer)
    car.add(
      id + ".radio",
      "DashDisplay",
      [0, h - 0.194, 0.56],
      ["black", "plastic", "amber", "void"],
      (m) => {
        m.box("black", [0, h - 0.194, 0.562], [0.197, 0.049, 0.019]);
        m.box("void", [0, h - 0.194, 0.55], [0.124, 0.029, 0.007]);
        for (let s = -1; s <= 1; s += 2)
          m.rod("plastic", [0.08 * s, h - 0.194, 0.558], [0.08 * s, h - 0.194, 0.536], 0.014, 12);
        if (!m.level)
          for (let i = -3; i <= 3; i++)
            m.box(
              p.tripComputer ? "amber" : "plastic",
              [0.014 * i, h - 0.194, 0.546],
              [0.008, 0.011, 0.003],
            );
      },
      1,
    );
  car.add(
    id + ".glove",
    "GloveBox",
    [-0.346, h - 0.111, 0.631],
    ["dash", "black", "plastic"],
    (m) => {
      m.box("black", [-0.346, h - 0.121, 0.639], [0.396, 0.144, 0.03]);
      m.box("dash", [-0.346, h - 0.121, 0.626], [0.389, 0.135, 0.02]);
      m.box("plastic", [-0.345, h - 0.078, 0.609], [0.079, 0.023, 0.017]);
      m.box("plastic", [-0.346, h + 0.033, 0.718], [0.353, 0.016, 0.094]);
    },
    1,
  );
  for (const [i, a] of [0.114, 0.011, -0.086].entries()) {
    const y = floor + 0.101,
      z = d.frontBase - 0.158;
    car.add(
      id + ".pedal" + String(i),
      "Pedal",
      [x + a, y, z],
      ["rubber", "black"],
      (m) => {
        m.rod("black", [x + a, y, z], [x + a, h - 0.18, z + 0.036], 0.008, 6);
        m.box(
          "rubber",
          [x + a, y, z],
          [i === 2 ? 0.035 : 0.062, i === 2 ? 0.114 : 0.074, 0.019],
          -0.207,
        );
      },
      0,
    );
  }
  const z = hub[2] - 0.021,
    y = floor + 0.116;
  car.add(
    "cabin.tunnel",
    "CentreConsole",
    [0, y - 0.04, z],
    ["dash", "black"],
    (m) => {
      m.box("black", [0, y - 0.082, z - 0.04], [0.178, 0.09, 1.05]);
      m.box("dash", [0, y - 0.041, z - 0.106], [0.153, 0.072, 0.943]);
    },
    1,
  );
  car.add(
    "cabin.tunnel.shifter",
    "GearSelector",
    [0, y + 0.182, z - 0.042],
    ["black", "plastic"],
    (m) => {
      m.rod("black", [0, y, z], [0, y + 0.182, z - 0.042], 0.012, 10);
      m.rod("plastic", [0, y + 0.171, z - 0.041], [0, y + 0.215, z - 0.054], 0.026, 14);
    },
    1,
  );
  car.add(
    "cabin.tunnel.bellows",
    "GearBoot",
    [0, y, z],
    ["rubber"],
    (m) => {
      for (let i = 0; i < 5; i++)
        m.rod(
          "rubber",
          [0, y + 0.017 * i, z - 0.004 * i],
          [0, y + 0.017 * i + 0.017, z - 0.004 * i - 0.004],
          0.061 - 0.009 * i,
          10,
        );
    },
    1,
  );
  if (p.handbrake)
    car.add(
      "cabin.tunnel.brake",
      "ParkingBrake",
      [0.021, y + 0.052, z - 0.232],
      ["black", "trim"],
      (m) => {
        m.rod("black", [0.021, y - 0.012, z - 0.444], [0.021, y + 0.052, z - 0.232], 0.016, 10);
        m.rod("trim", [0.021, y + 0.052, z - 0.232], [0.021, y + 0.056, z - 0.219], 0.009, 8);
      },
      1,
    );
  const back = d.roofFront - 0.059,
    top = car.p.height - 0.111;
  car.add(
    "cabin.rearMirror",
    "RearViewMirror",
    [0, top, back],
    ["black", "mirror"],
    (m) => {
      m.rod("black", [0, top, back], [0, top + 0.084, d.roofFront], 0.009, 8);
      m.box("black", [0, top, back], [0.211, 0.067, 0.019]);
      m.box("mirror", [0, top, back - 0.01], [0.198, 0.055, 0.004]);
    },
    1,
  );
}
