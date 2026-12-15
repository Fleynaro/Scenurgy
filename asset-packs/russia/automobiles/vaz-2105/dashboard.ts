import { paddedHub, rectangularCluster } from "./rectangular-cluster";
import {
  curveSamples,
  loft,
  previewCabinDatums,
  steeringColumn,
  type Car,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** @param car - Saloon containing the live column. @param p - Independent dashboard options.
 * @returns Nothing. Stroke and pivot use the same axis as the drive and hand IK.
 * Every moving spoke, horn pad and rim surface has the same steering owner. */
export function instruments(car: Car, p: VazParameters) {
  const { hub, up, axis } = steeringColumn(car);
  const { belt } = car.d;
  const { floor } = previewCabinDatums(car.d);
  const wheel = (x: number, y: number, t: number): V => [
    hub[0] + x,
    hub[1] + up[1] * y + axis[1] * t,
    hub[2] + up[2] * y + axis[2] * t,
  ];
  const height = belt - 0.044;
  const base = "cabin.dash";
  car.add(base, "Dashboard", [0, height, 0.82], ["dash", "black"], (m) => {
    m.box("dash", [0, height - 0.037, 0.876], [1.338, 0.17, 0.232]);
    m.box("black", [0, height + 0.044, 0.853], [1.349, 0.044, 0.269]);
    m.rod("black", wheel(0, 0, 0.022), wheel(0, 0, 0.431), 0.047, 12);
  });
  steeringRing(car, p);
  const cx = hub[0];
  if (p.gaugeLayout === "rectangular") rectangularCluster(car, p);
  else {
    car.add(
      base + ".cluster",
      "InstrumentCluster",
      [cx, height + 0.031, 0.745],
      ["black", "dash"],
      (m) => {
        m.box("dash", [cx, height + 0.03, 0.74], [0.488, 0.197, 0.134]);
        m.box("black", [cx, height + 0.026, 0.667], [0.463, 0.162, 0.022]);
        m.box("dash", [cx, height + 0.121, 0.704], [0.502, 0.029, 0.207]);
      },
      1,
    );
    if (p.dashInlay === "walnut") {
      car.add(
        base + ".cluster.veneer",
        "Dashboard",
        [cx, height + 0.026, 0.654],
        ["dash"],
        (m) => {
          m.box("dash", [cx, height + 0.026, 0.654], [0.455, 0.155, 0.005]);
        },
        1,
      );
      car.add(
        base + ".glove.veneer",
        "Dashboard",
        [-0.37, height - 0.097, 0.724],
        ["dash", "trim"],
        (m) => {
          m.box("dash", [-0.37, height - 0.097, 0.724], [0.428, 0.035, 0.005]);
          m.box("trim", [-0.37, height - 0.079, 0.724], [0.429, 0.003, 0.006]);
        },
        1,
      );
    }
    // In driver space positive X is left. The three small gauges sit left
    // of the two primary instruments. On the compact binnacle the centre
    // slot can hold an optional fuel dial instead.
    const five = p.gaugeLayout === "five";
    const dials = five
      ? ([
          ["oil", 0.195, 0.027, 0],
          ["temperature", 0.131, 0.027, 0],
          ["fuel", 0.067, 0.027, 0],
          ["rpm", -0.033, 0.059, 1],
          ["speed", -0.163, 0.059, -1],
        ] as const)
      : ([
          ["speed", 0.132, 0.066, -1],
          ["fuel", 0, 0.038, 0],
          ["rpm", -0.132, 0.066, 1],
        ] as const);
    for (const [dial, offset, r, i] of dials) {
      if (!five && !i && !p.centreClock) continue;
      const x = cx + offset,
        y = height + 0.033;
      const id = base + ".cluster." + dial;
      car.add(
        id,
        "InstrumentDial",
        [x, y, 0.648],
        ["trim", "void", "white", "amber"],
        (m) => {
          const count = curveSamples(m, [12, 20, 36, 52], [8, 10, 12, 16], 6);
          m.rod("trim", [x, y, 0.658], [x, y, 0.65], r, count);
          m.rod("void", [x, y, 0.652], [x, y, 0.646], r * 0.932, count);
          if (m.level) return;
          const angle = (a: number, ratio: number, z: number): V => [
            x + r * ratio * Math.sin(a),
            y + r * ratio * Math.cos(a),
            z,
          ];
          const ticks = m.geometryQuality === "eco" || !i ? 8 : 32;
          for (let j = 0; j <= ticks; j++) {
            const a = 4.6 * (j / ticks - 0.5);
            m.rod(
              "white",
              angle(a, j % 4 ? 0.785 : 0.68, 0.644),
              angle(a, 0.853, 0.644),
              j % 4 ? 0.00078 : 0.00146,
              4,
            );
          }
          m.rod(
            "amber",
            [x, y, 0.642],
            angle(
              i === 0
                ? dial === "oil"
                  ? -0.67
                  : dial === "temperature"
                    ? 0.86
                    : 0.26
                : -1.46 - i * 0.46,
              0.717,
              0.642,
            ),
            0.0019,
            5,
          );
          m.rod("trim", [x, y, 0.643], [x, y, 0.639], r * 0.082, 8);
          if (i === -1) m.box("white", [x, y - 0.028, 0.644], [0.043, 0.009, 0.001]);
        },
        1,
      );
    }
    if (five && p.centreClock) {
      const y = height - 0.035;
      car.add(
        base + ".clock",
        "InstrumentDial",
        [-0.024, y, 0.704],
        ["black", "trim", "white"],
        (m) => {
          m.rod("trim", [-0.024, y, 0.73], [-0.024, y, 0.705], 0.036, 20);
          m.rod("black", [-0.024, y, 0.709], [-0.024, y, 0.703], 0.032, 20);
          m.rod("white", [-0.024, y, 0.702], [-0.009, y + 0.009, 0.702], 0.0016, 4);
          m.rod("white", [-0.024, y, 0.702], [-0.033, y + 0.024, 0.702], 0.0011, 4);
        },
        1,
      );
    }
    car.add(
      base + ".buttons",
      "DashboardSwitch",
      [0, height, 0.735],
      ["black", "plastic", "amber", "white"],
      (m) => {
        m.box("black", [-0.024, height - 0.095, 0.764], [0.24, 0.298, 0.078]);
        for (let i = 0; i < 6; i++) {
          const x = 0.058 - i * 0.033;
          m.box("plastic", [x, height - 0.105, 0.722], [0.029, 0.045, 0.016]);
          m.box(i === 3 ? "amber" : "white", [x, height - 0.092, 0.713], [0.015, 0.006, 0.004]);
        }
        if (five && p.centreClock) return;
        for (const i of [-1, 0, 1]) {
          const y = height - 0.042 + i * 0.017;
          m.box("plastic", [-0.027, y, 0.722], [0.167, 0.005, 0.01]);
          m.box("white", [i * 0.042, y, 0.712], [0.02, 0.009, 0.015]);
        }
      },
      0,
    );
    for (const i of [-1, 1])
      car.add(
        base + (car.isLeft(i) ? ".leftVent" : ".rightVent"),
        "AirVent",
        [-0.024 + i * 0.056, height + 0.036, 0.726],
        ["black", "plastic"],
        (m) => {
          if (p.ventShape === "round") {
            const x = -0.024 + i * 0.056,
              y = height + 0.054;
            const n = curveSamples(m, [10, 16, 24, 32], [8, 10, 12, 16], 6);
            m.rod("plastic", [x, y, 0.767], [x, y, 0.699], 0.048, n);
            m.rod("black", [x, y, 0.704], [x, y, 0.698], 0.042, n);
            for (let j = -3; j <= 3; j++) {
              const h = j * 0.01;
              m.box(
                "plastic",
                [x, y + h, 0.697],
                [2 * Math.sqrt(0.041 ** 2 - h * h), 0.0038, 0.006],
              );
            }
            return;
          }
          m.box("black", [-0.024 + i * 0.056, height + 0.036, 0.726], [0.103, 0.066, 0.045]);
          for (let j = -2; j <= 2; j++)
            m.box(
              "plastic",
              [-0.024 + i * 0.056, height + 0.036 + j * 0.011, 0.702],
              [0.096, 0.005, 0.014],
            );
        },
        1,
      );
    car.add(
      base + ".glove",
      "GloveBox",
      [-0.365, height - 0.045, 0.748],
      ["black", "dash", "trim"],
      (m) => {
        m.box("black", [-0.37, height - 0.046, 0.753], [0.445, 0.142, 0.041]);
        m.box("dash", [-0.37, height - 0.046, 0.737], [0.426, 0.13, 0.022]);
        m.box("trim", [-0.37, height - 0.008, 0.722], [0.069, 0.014, 0.012]);
        m.box("black", [-0.37, height - 0.167, 0.806], [0.445, 0.027, 0.196]);
      },
      1,
    );
    if (p.radio)
      car.add(
        base + ".radio",
        "DashDisplay",
        [-0.022, height - 0.18, 0.727],
        ["plastic", "black", "chrome", "amber"],
        (m) => {
          m.box("plastic", [-0.022, height - 0.18, 0.726], [0.208, 0.071, 0.039]);
          m.box("black", [-0.022, height - 0.181, 0.704], [0.135, 0.041, 0.008]);
          m.box("amber", [-0.022, height - 0.174, 0.699], [0.121, 0.004, 0.003]);
          for (const s of [-1, 1])
            m.rod(
              "chrome",
              [-0.022 + s * 0.084, height - 0.18, 0.707],
              [-0.022 + s * 0.084, height - 0.18, 0.685],
              0.014,
              15,
            );
        },
        0,
      );
  }
  for (let i = 0; i < 3; i++) {
    const x = cx - (i - 1) * 0.124;
    car.add(
      base + ".pedal" + String(i),
      "Pedal",
      [x, floor + 0.143, 0.754],
      ["rubber", "gunmetal"],
      (m) => {
        m.rod("gunmetal", [x, height - 0.08, 0.844], [x, floor + 0.143, 0.754], 0.009);
        m.box("rubber", [x, floor + 0.143, 0.754], [0.065, 0.084, 0.018]);
      },
      0,
    );
  }
  // The original saloon fixtures used a 598 mm header station. Translate
  // the complete set with the roof survey, not the instrument binnacle:
  // a swept screen can otherwise put the visors and mirror outside the car.
  const headerShift = car.d.roofFront - 0.598;
  const mount = Math.min(belt + 0.49, car.d.cabinTop - 0.028 + Math.min(0, headerShift) * 0.022);
  const visor = Math.min(belt + 0.442, car.d.cabinTop - 0.072);
  car.add(
    "cabin.insideMirror",
    "RearViewMirror",
    [0, belt + 0.363, 0.612 + headerShift],
    ["mirror", "black"],
    (m) => {
      m.rod(
        "black",
        [0, belt + 0.363, 0.627 + headerShift],
        [0, mount, 0.569 + headerShift],
        0.011,
      );
      m.box("black", [0, belt + 0.363, 0.612 + headerShift], [0.233, 0.067, 0.025]);
      m.box("mirror", [0, belt + 0.363, 0.598 + headerShift], [0.218, 0.055, 0.008]);
    },
    1,
  );
  for (const s of [-1, 1])
    car.add(
      base + (car.isLeft(s) ? ".leftVisor" : ".rightVisor"),
      "SunVisor",
      [s * 0.334, visor, 0.544 + headerShift],
      ["plastic"],
      (m) => {
        m.box("plastic", [s * 0.334, visor, 0.544 + headerShift], [0.365, 0.016, 0.146]);
      },
      0,
    );
  car.add(
    "cabin.tunnel",
    "CentreConsole",
    [0, floor + 0.042, 0.053],
    ["black", "dash"],
    (m) => {
      m.box("black", [0, floor + 0.039, 0.053], [0.161, 0.089, 1.245]);
      m.box("dash", [0, floor + 0.11, 0.585], [0.191, 0.168, 0.241]);
      m.box("dash", [0, floor + 0.242, 0.681], [0.205, 0.309, 0.117]);
    },
    1,
  );
  car.add(
    "cabin.tunnel.gear",
    "GearSelector",
    [0, floor + 0.243, 0.38],
    ["black", "trim", "white"],
    (m) => {
      m.rod("trim", [0, floor + 0.081, 0.42], [0, floor + 0.298, 0.31], 0.01);
      loft(
        m,
        curveSamples(m, [8, 12, 20, 24], [6, 8, 8, 12], 6),
        true,
        0.8,
        (x, z, t) => [x * 0.032, floor + 0.289 + t, 0.31 + z * 0.032],
        [0, 0, "black"],
        [
          [0, 0.7, "black"],
          [0.021, 1, "black"],
          [0.046, 0.86, "black"],
          [0.054, 0, "black"],
        ],
      );
      m.box("white", [0, floor + 0.342, 0.31], [0.018, 0.002, 0.003]);
    },
    1,
  );
  car.add(
    "cabin.tunnel.gaiter",
    "GearBoot",
    [0, floor + 0.107, 0.42],
    ["rubber"],
    (m) => {
      for (let i = 0; i < 5; i++)
        m.rod(
          "rubber",
          [0, floor + 0.083 + 0.015 * i, 0.42 - i * 0.005],
          [0, floor + 0.104 + 0.015 * i, 0.415 - i * 0.005],
          0.064 - 0.009 * i,
          12,
        );
    },
    0,
  );
  if (p.handbrake)
    car.add(
      "cabin.tunnel.brake",
      "ParkingBrake",
      [0, floor + 0.126, 0.021],
      ["plastic", "black"],
      (m) => {
        m.rod("plastic", [0, floor + 0.07, -0.127], [0, floor + 0.121, 0.082], 0.014);
        m.rod("black", [0, floor + 0.102, 0.028], [0, floor + 0.137, 0.143], 0.02);
      },
      0,
    );
}

/** @param car - Vehicle supplying the live column and arm IK hub.
 * @param p - Spoke furniture. @returns Nothing.
 * The dash shape is not a steering pivot: reuse the connected rim and
 * horn pad independently of the cluster, visor or centre stack. */
export function steeringRing(car: Car, p: Pick<VazParameters, "steeringSpokes">) {
  const { hub, up, axis, part, radius } = steeringColumn(car);
  const wheel = (x: number, y: number, t: number): V => [
    hub[0] + x,
    hub[1] + up[1] * y + axis[1] * t,
    hub[2] + up[2] * y + axis[2] * t,
  ];

  car.add(part, "SteeringWheel", hub, ["black", "dash", "trim"], (m) => {
    const n = curveSamples(m, [18, 28, 44, 64], [10, 14, 18, 24], 10);
    const tube = curveSamples(m, [5, 6, 8, 12], [4, 5, 6, 6], 4);
    // A connected torus avoids disconnected mitres on a close cockpit shot.
    const ring = (i: number, j: number): V => {
      const a = (2 * Math.PI * i) / n,
        b = (2 * Math.PI * j) / tube;
      const r = radius + 0.012 * Math.cos(b);
      return wheel(Math.cos(a) * r, Math.sin(a) * r, 0.012 * Math.sin(b));
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < tube; j++) {
        const a = (2 * Math.PI * (i + 0.5)) / n,
          b = (2 * Math.PI * (j + 0.5)) / tube;
        const out: V = [
          Math.cos(a) * Math.cos(b),
          Math.sin(a) * Math.cos(b) * up[1] + Math.sin(b) * axis[1],
          Math.sin(a) * Math.cos(b) * up[2] + Math.sin(b) * axis[2],
        ];
        m.face("black", out, ring(i, j), ring(i + 1, j), ring(i + 1, j + 1), ring(i, j + 1));
      }
    if (p.steeringSpokes === "bar") {
      // Long polished horn bar on a wire wheel: keep the whole moulding,
      // including its bright perimeter, in the live steering pivot.
      const n = Math.max(
        8,
        Math.floor(curveSamples(m, [12, 20, 28, 36], [8, 12, 12, 16], 8) / 4) * 4,
      );
      loft(
        m,
        n,
        false,
        0.47,
        (x, y, t) => wheel(x * radius * 0.97, y * 0.029 + Math.abs(x) * 0.012, t),
        [-0.017, 0, "black"],
        [
          [-0.017, 0.87, "black"],
          [-0.014, 0.89, "trim"],
          [-0.012, 1, "trim"],
          [0.008, 1, "black"],
          [0.032, 0.86, "black"],
          [0.034, 0, "black"],
        ],
      );
      m.rod("trim", wheel(0, 0, -0.016), wheel(0, 0, -0.021), 0.019, n);
      m.rod("black", wheel(0, 0, -0.021), wheel(0, 0, -0.023), 0.016, n);
      return;
    }
    if (p.steeringSpokes === "padded") {
      paddedHub(m, wheel);
      return;
    }
    const sport = p.steeringSpokes === "sport";
    for (const sign of [-1, 1]) {
      m.rod(
        sport ? "trim" : "black",
        wheel(sign * 0.047, 0, 0.023),
        wheel(sign * 0.158, 0.024, 0),
        0.014,
        8,
      );
      if (p.steeringSpokes === "four")
        m.rod(
          "black",
          wheel(sign * 0.045, -0.012, 0.024),
          wheel(sign * 0.131, -0.093, 0),
          0.012,
          8,
        );
    }
    if (sport) m.rod("trim", wheel(0, -0.025, 0.021), wheel(0, -0.156, 0), 0.013, 7);
    loft(
      m,
      Math.max(8, Math.floor(n / 4) * 4),
      false,
      sport ? 1 : 0.42,
      (x, y, t) => wheel(x * (sport ? 0.042 : 0.086), y * 0.041, t),
      [-0.021, 0, "dash"],
      [
        [-0.021, 0.87, "dash"],
        [-0.011, 1, "black"],
        [0.036, 0.96, "black"],
        [0.051, 0, "black"],
      ],
    );
    if (m.level === 0) {
      m.rod("trim", wheel(0, 0, -0.022), wheel(0, 0, -0.024), 0.014, 18);
      m.rod("black", wheel(0, 0, -0.024), wheel(0, 0, -0.025), 0.011, 18);
    }
  });
}
