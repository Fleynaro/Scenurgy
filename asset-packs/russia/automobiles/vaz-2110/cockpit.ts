import {
  curveSamples,
  glasshouse,
  loft,
  previewCabinDatums,
  steeringColumn,
  type Car,
  type V,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { steeringRing } from "../vaz-2105/dashboard";
import type { TenParameters } from "./parameters";

/** @param car - Installed body. @param p - Driver's switchgear.
 * @returns Nothing. Z origin is the plane of the centre vents; unlike the
 * classic saloon, the cluster cowl slopes DOWN under the swept screen. */
export function tenCockpit(car: Car, p: TenParameters) {
  const { d } = car,
    { floor } = previewCabinDatums(d);
  const { hub, axis } = steeringColumn(car);
  const base = d.belt - 0.066,
    face = d.frontBase - 0.257;
  const pt = (x: number, y: number, z = 0): V => [x, base + y, face + z];
  const shell: Paint =
    p.dashInlay === "black" ? "dash" : p.dashInlay === "silver" ? "disc" : "accent";
  car.add("cabin.dash", "Dashboard", pt(0, 0), ["dash", "black"], (m) => {
    loft(
      m,
      curveSamples(m, [8, 16, 24, 32], [8, 8, 12, 12], 8),
      false,
      0.32,
      (u, v, t) => pt(u * 0.695, v * 0.112 - 0.058, t),
      [-0.014, 0, "dash"],
      [
        [-0.014, 0.935, "dash"],
        [0.023, 1, "dash"],
        [0.253, 1, "dash"],
        [0.26, 0, "black"],
      ],
    );
    m.rod(
      "black",
      hub,
      [hub[0], hub[1] + axis[1] * 0.35, hub[2] + axis[2] * 0.35],
      0.041,
      m.level ? 6 : 12,
    );
    if (!m.level)
      for (const s of [-1, 1]) {
        m.rod(
          "black",
          [hub[0], hub[1] - 0.026, hub[2] + 0.067],
          [hub[0] + s * 0.171, hub[1] + 0.012, hub[2] + 0.058],
          0.011,
        );
        m.box("black", [hub[0] + s * 0.166, hub[1] + 0.012, hub[2] + 0.058], [0.037, 0.025, 0.025]);
      }
  });
  steeringRing(car, p);
  // Two full dials with two smaller side instruments and switch pods. Use a
  // distinct owner for every dial, not a shared unlit dashboard image.
  const cx = hub[0],
    cluster = "cabin.dash.cluster";
  car.add(
    cluster,
    "InstrumentCluster",
    pt(cx, 0.118),
    [...new Set<Paint>(["black", "dash", shell])],
    (m) => {
      const n = curveSamples(m, [12, 16, 24, 32], [8, 12, 12, 16], 8);
      loft(
        m,
        n,
        false,
        0.41,
        (u, v, t) => pt(cx + u * 0.225, 0.125 + v * 0.092 - t * 0.52, t),
        [-0.079, 0, "black"],
        [
          [-0.079, 0.88, "black"],
          [-0.095, 0.94, shell],
          [-0.084, 1, "dash"],
          [0.11, 0.76, "dash"],
          [0.115, 0, "dash"],
        ],
      );
    },
  );
  for (const s of [-1, 1])
    for (const outer of [true, false]) {
      const x = cx + s * (outer ? 0.141 : 0.057),
        y = outer ? 0.149 : 0.152,
        r = outer ? 0.026 : 0.052;
      const center = pt(x, y, -0.083),
        bright = p.gaugeLayout === "white",
        dial = bright ? "white" : "black",
        ink = bright ? "black" : "white";
      const id = outer ? (s < 0 ? "fuel" : "temp") : s < 0 ? "speed" : "tach";
      car.add(
        cluster + "." + id,
        "InstrumentDial",
        center,
        ["black", "white", "trim", "amber"],
        (m) => {
          const n = curveSamples(m, [10, 16, 24, 36], [8, 8, 12, 12], 6);
          m.rod("trim", pt(x, y, -0.077), pt(x, y, -0.084), r, n);
          m.rod(dial, pt(x, y, -0.083), pt(x, y, -0.085), r * 0.94, n);
          if (m.level) return;
          const arrow = (a: number, f: number): V =>
            pt(x + r * f * Math.sin(a), y + r * f * Math.cos(a), -0.086);
          const marks = outer ? 6 : n;
          for (let i = 0; i <= marks; i++) {
            const a = (i / marks - 0.5) * 4.5;
            m.face(
              ink,
              [0, 0, -1],
              arrow(a - 0.018, 0.9),
              arrow(a + 0.018, 0.9),
              arrow(a + 0.018, i % 3 === 0 ? 0.68 : 0.79),
              arrow(a - 0.018, i % 3 === 0 ? 0.68 : 0.79),
            );
          }
          m.rod(
            "amber",
            arrow(0, 0),
            arrow(outer ? 0.42 : s === 1 ? -1.51 : -2.15, 0.7),
            0.0015,
            5,
          );
          if (!outer) m.box(ink, pt(x, y - r * 0.51, -0.086), [0.028, 0.008, 0.0018]);
        },
        1,
      );
    }
  for (const s of [-1, 1]) {
    const label = car.isLeft(s) ? "left" : "right";
    car.add(
      cluster + "." + label + "Switches",
      "DashboardSwitch",
      pt(cx + s * 0.187, 0.16, -0.081),
      ["plastic", "white"],
      (m) => {
        for (const y of [0.138, 0.176]) {
          m.box("plastic", pt(cx + s * 0.187, y, -0.084), [0.028, 0.034, 0.017]);
          m.box("white", pt(cx + s * 0.187, y, -0.094), [0.009, 0.0018, 0.003]);
        }
      },
      0,
    );
    for (const central of [true, false]) {
      const x = s * (central ? 0.066 : 0.621),
        z = central ? -0.048 : -0.022;
      car.add(
        "cabin.dash." + label + (central ? "Centre" : "Outer"),
        "AirVent",
        pt(x, -0.029, z),
        ["void", "plastic"],
        (m) => {
          m.box("void", pt(x, -0.029, z), [0.078, 0.107, 0.025]);
          const steps = m.level ? 3 : 6;
          for (let i = 0; i < steps; i++)
            m.box(
              "plastic",
              pt(x, -0.073 + (i * 0.088) / (steps - 1), z - 0.014),
              [0.076, 0.006, 0.013],
            );
          if (!m.level)
            for (const a of [-1, 1])
              m.box("plastic", pt(x + a * 0.016, -0.029, z - 0.017), [0.004, 0.098, 0.014]);
        },
        1,
      );
    }
    car.add(
      "cabin.dash." + label + "Visor",
      "SunVisor",
      [s * 0.32, d.cabinTop - 0.103, d.roofFront - 0.071],
      ["plastic"],
      (m) => {
        m.box(
          "plastic",
          [s * 0.32, d.cabinTop - 0.103, d.roofFront - 0.071],
          [0.354, 0.015, 0.137],
        );
      },
      0,
    );
  }
  const [mx, my, mz] = glasshouse(car)(0, 1, 0.907);
  car.add(
    "cabin.insideMirror",
    "RearViewMirror",
    [mx, my, mz],
    ["mirror", "black"],
    (m) => {
      m.rod("black", [mx, my, mz], [0, my - 0.059, mz - 0.093], 0.011);
      m.box("black", [0, my - 0.059, mz - 0.093], [0.221, 0.062, 0.023]);
      m.box("mirror", [0, my - 0.059, mz - 0.105], [0.207, 0.051, 0.006]);
    },
    1,
  );
  car.add(
    "cabin.dash.glove",
    "GloveBox",
    pt(-0.369, -0.148),
    ["dash", "black"],
    (m) => {
      m.box("dash", pt(-0.369, -0.148, 0.012), [0.422, 0.177, 0.092]);
      m.box("black", pt(-0.369, -0.085, -0.037), [0.41, 0.01, 0.007]);
    },
    1,
  );
  for (let i = 0; i < 3; i++) {
    const x = cx + (1 - i) * 0.108;
    car.add(
      "cabin.dash.pedal" + String(i),
      "Pedal",
      [x, floor + 0.115, face],
      ["rubber", "gunmetal"],
      (m) => {
        m.rod("gunmetal", pt(x, -0.104, 0.086), [x, floor + 0.115, face], 0.008);
        m.box("rubber", [x, floor + 0.115, face], [i === 2 ? 0.037 : 0.066, 0.078, 0.015]);
      },
      0,
    );
  }
  // The rolled carpet closes the exposed scuttle behind the pedals,
  // up to the underside of the dashboard. It never moves with the doors.
  car.add(
    "cabin.dash.scuttle",
    "Dashboard",
    pt(0, -0.28, 0.15),
    ["plastic", "rubber"],
    (m) => {
      m.box("plastic", pt(0, -0.36, 0.161), [1.367, 0.5, 0.048]);
      m.box("rubber", pt(0, -0.56, 0.077), [1.365, 0.071, 0.172], 0.54);
      for (const s of [-1, 1]) {
        m.box("plastic", pt(s * 0.664, -0.338, 0.074), [0.045, 0.444, 0.144]);
        if (m.level === 0)
          for (let i = 0; i < 6; i++)
            m.box("rubber", pt(s * 0.3, -0.415 - 0.018 * i, 0.13), [0.293, 0.006, 0.021]);
      }
    },
    1,
  );
  const foot = base - floor;
  car.add(
    "cabin.tunnel",
    "CentreConsole",
    pt(0, -0.2),
    [...new Set<Paint>(["black", shell])],
    (m) => {
      m.box("black", [0, floor + 0.045, face - 0.578], [0.162, 0.1, 1.229]);
      m.box(shell, pt(0, -0.5 * foot + 0.046, 0.017), [0.25, foot - 0.03, 0.136], 0.055);
      m.box("black", pt(0, -0.031, -0.063), [0.033, 0.1, 0.015]);
    },
  );
  car.add(
    "cabin.tunnel.climate",
    "HeaterControl",
    pt(0, -0.155, -0.069),
    ["plastic", "black", "white", "amber"],
    (m) => {
      m.box("black", pt(0, -0.155, -0.069), [0.224, 0.09, 0.023]);
      if (p.hvac === "digital") m.box("amber", pt(0, -0.155, -0.083), [0.152, 0.034, 0.007]);
      else
        for (const x of [-0.049, 0.049]) {
          m.rod("plastic", pt(x, -0.155, -0.078), pt(x, -0.155, -0.098), 0.029, m.level ? 8 : 18);
          m.rod("white", pt(x - 0.016, -0.143, -0.099), pt(x + 0.016, -0.167, -0.099), 0.003, 5);
          if (!m.level)
            for (let i = 0; i < 9; i++) {
              const a = i * 0.54 - 2.16;
              m.box(
                i > 6 ? "amber" : "white",
                pt(x + 0.036 * Math.sin(a), -0.155 + 0.036 * Math.cos(a), -0.082),
                [0.003, 0.003, 0.004],
              );
            }
        }
    },
    1,
  );
  if (p.centreClock)
    car.add(
      "cabin.tunnel.clock",
      "InstrumentDial",
      pt(-0.047, -0.244, -0.075),
      ["black", "white"],
      (m) => {
        m.rod("black", pt(-0.047, -0.244, -0.059), pt(-0.047, -0.244, -0.083), 0.034, 20);
        for (const x of [-0.016, 0.01])
          m.rod("white", pt(-0.047, -0.244, -0.084), pt(-0.047 + x, -0.236, -0.084), 0.002, 5);
      },
      0,
    );
  if (p.radio)
    car.add(
      "cabin.tunnel.radio",
      "DashDisplay",
      pt(0, -0.326, -0.073),
      ["plastic", "amber", "trim", "black"],
      (m) => {
        m.box("black", pt(0, -0.326, -0.073), [0.214, 0.064, 0.036]);
        m.box("amber", pt(-0.005, -0.317, -0.093), [0.111, 0.01, 0.005]);
        m.rod("trim", pt(0.082, -0.326, -0.091), pt(0.082, -0.326, -0.107), 0.015, 12);
        if (!m.level)
          for (let i = 0; i < 7; i++)
            m.box("plastic", pt(-0.08 + i * 0.022, -0.342, -0.093), [0.017, 0.007, 0.007]);
      },
      1,
    );
  const gear = face - 0.331;
  car.add(
    "cabin.tunnel.gear",
    "GearSelector",
    [0, floor + 0.314, gear],
    ["black", "trim"],
    (m) => {
      m.rod("trim", [0, floor + 0.091, gear + 0.054], [0, floor + 0.31, gear], 0.011);
      loft(
        m,
        curveSamples(m, [8, 12, 20, 28], [6, 8, 10, 12], 6),
        true,
        0.74,
        (x, z, t) => [0.031 * x, floor + 0.282 + t, gear + 0.036 * z],
        [0, 0, "black"],
        [
          [0.012, 0.83, "black"],
          [0.04, 1, "black"],
          [0.067, 0.72, "black"],
          [0.069, 0, "black"],
        ],
      );
    },
    1,
  );
  car.add(
    "cabin.tunnel.gaiter",
    "GearBoot",
    [0, floor + 0.135, gear + 0.042],
    ["rubber"],
    (m) => {
      for (let i = 0; i < 5; i++)
        m.rod(
          "rubber",
          [0, floor + 0.088 + 0.014 * i, gear + 0.054 - i * 0.004],
          [0, floor + 0.106 + 0.014 * i, gear + 0.05 - i * 0.004],
          0.065 - 0.009 * i,
          10,
        );
    },
    0,
  );
  if (p.handbrake)
    car.add(
      "cabin.tunnel.brake",
      "ParkingBrake",
      [0, floor + 0.15, gear - 0.32],
      ["plastic", "rubber"],
      (m) => {
        m.rod("plastic", [0, floor + 0.082, gear - 0.44], [0, floor + 0.152, gear - 0.206], 0.014);
        m.rod("rubber", [0, floor + 0.121, gear - 0.3], [0, floor + 0.153, gear - 0.204], 0.018);
      },
      1,
    );
}
