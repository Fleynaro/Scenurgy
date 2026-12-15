import {
  curveSamples,
  loft,
  type Car,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** Inventory labels belong to the regional provider, not the common vehicle catalog. */
export const engineFittingTypes = [
  "BottleStay",
  "BrakeServo",
  "MasterCylinder",
  "WasherBottle",
  "Alternator",
  "AccessoryBelt",
  "SuspensionTurret",
  "StrutBrace",
  "IgnitionCoil",
  "RadiatorCap",
  "FuseBlock",
] as const;

type Point = (x: number, y: number, t: number) => V;
/** @param m - Current distance/geometry pair. @returns True for inspectable service hardware. */
const close = (m: Pen) =>
  m.level === 0 && (m.geometryQuality === "high" || m.geometryQuality === "ultra");
/** @param m - Current geometry writer. @returns Segments for a palm-sized part. */
const sides = (m: Pen) => curveSamples(m, [6, 10, 14, 18], [6, 6, 8, 8], 5);
/** @param a - Start. @param b - End. @param t - Fraction. @returns Interpolated point. */
const mix = (a: V, b: V, t: number): V => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
];
/** @param a - First vector. @param b - Second vector. @returns Unit perpendicular. */
function normal(a: V, b: V): V {
  const x = a[1] * b[2] - a[2] * b[1],
    y = a[2] * b[0] - a[0] * b[2],
    z = a[0] * b[1] - a[1] * b[0];
  const h = Math.hypot(x, y, z);
  return [x / h, y / h, z / h];
}

/** @param m - Same writer as the parent part. @param paint - Hose, metal tube or enamel.
 * @param radius - Physical radius in metres. @param points - Successive route knots.
 * @param clips - Install rolled metal clamps over the straight inlet and outlet.
 * @returns Nothing. Sweep a shared ring through each change of direction instead
 * of piling intersecting capped cylinders at the joints. Cut corners only at
 * close range. The two end rings are buried in their corresponding sockets. */
export function pipe(m: Pen, paint: Paint, radius: number, points: readonly V[], clips = false) {
  const line: V[] = [];
  const fine = close(m);
  for (const [i, p] of points.entries()) {
    const a = points[i - 1],
      b = points[i + 1];
    if (fine && a && b) line.push(mix(p, a, 0.25), mix(p, b, 0.25));
    else line.push(p);
  }
  const n = curveSamples(m, [4, 5, 6, 8], [4, 4, 5, 6], 4);
  let previous: V[] = [];
  let perpendicular: V | undefined;
  for (const [i, p] of line.entries()) {
    const a = line[i - 1] ?? p,
      b = line[i + 1] ?? p;
    const axis: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    // Carry the normal between rings so a high bend cannot flip the seam.
    const u = normal(
      axis,
      perpendicular ?? (Math.abs(axis[1]) < 0.85 * Math.hypot(...axis) ? [0, 1, 0] : [1, 0, 0]),
    );
    perpendicular = normal(u, axis);
    const ring: V[] = [];
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * k) / n,
        x = radius * Math.cos(a),
        y = radius * Math.sin(a);
      ring.push([
        p[0] + x * u[0] + y * perpendicular[0],
        p[1] + x * u[1] + y * perpendicular[1],
        p[2] + x * u[2] + y * perpendicular[2],
      ]);
    }
    for (const [k, l] of previous.entries()) {
      const j = (k + 1) % n,
        r = previous[j],
        c = ring[j],
        d = ring[k];
      if (r && c && d) m.face(paint, [d[0] - p[0], d[1] - p[1], d[2] - p[2]], l, r, c, d);
    }
    if (fine && clips && (i === 1 || i === line.length - 1)) {
      const end = i === 1 ? a : p,
        inner = i === 1 ? p : a;
      m.rod("disc", mix(end, inner, 0.49), mix(end, inner, 0.68), radius + 0.002, n + 2);
    }
    previous = ring;
  }
}

/** @param car - Registered chassis. @param pt - Service well coordinates.
 * @returns Nothing. Accessories sit beside the timing case, leaving the narrow
 * gap in front of the block for the drive belt. Both pulleys are coplanar. */
function accessoryDrive(car: Car, pt: Point) {
  car.add(
    "engineBay.engine.alternator",
    "Alternator",
    pt(0.45, 0.44, 0.257),
    ["disc", "gunmetal", "chrome"],
    (m) => {
      const n = sides(m);
      const at = (t: number) => pt(0.45, 0.44, t);
      m.rod("disc", at(0.155), at(0.341), 0.067, n);
      m.box("gunmetal", pt(0.323, 0.418, 0.253), [0.076, 0.056, 0.087]);
      if (!m.level) {
        for (const t of [0.174, 0.313]) m.rod("gunmetal", at(t - 0.012), at(t + 0.012), 0.069, n);
        m.rod("chrome", at(0.335), at(0.387), 0.012, n);
        if (close(m))
          for (let i = 0; i < 12; i++) {
            const a = (2 * Math.PI * i) / 12;
            const ridge = (t: number): V => {
              const [x, y, z] = at(t);
              return [x + 0.065 * Math.cos(a), y + 0.065 * Math.sin(a), z];
            };
            m.rod("gunmetal", ridge(0.208), ridge(0.285), 0.005, 5, false);
          }
      }
    },
    1,
  );
  car.add(
    "engineBay.engine.belt",
    "AccessoryBelt",
    pt(0.2, 0.44, 0.377),
    ["gunmetal", "rubber", "disc"],
    (m) => {
      // Equal radii place both tangent runs exactly one radius above/below
      // their axes, even if ride height changes.
      for (const x of [0, 0.45]) {
        m.rod("gunmetal", pt(x, 0.44, 0.339), pt(x, 0.44, 0.386), 0.044, sides(m));
        m.rod("disc", pt(x, 0.44, 0.38), pt(x, 0.44, 0.392), 0.018, 6);
      }
      const [x, y, z] = pt(0.225, 0.44, 0.375);
      for (const s of [-1, 1])
        m.box("rubber", [x, y + s * 0.044, z], [2 * Math.abs(x), 0.008, 0.014]);
    },
    0,
  );
}

/** @param car - Body supporting the bulkhead. @param pt - Service well coordinates.
 * @returns Nothing. Servo, reservoir and hard lines are on the steering side. */
function hydraulics(car: Car, pt: Point) {
  car.add(
    "engineBay.servo",
    "BrakeServo",
    pt(-0.444, 0.571, -0.485),
    ["gunmetal", "disc"],
    (m) => {
      const n = sides(m);
      const at = (t: number) => pt(-0.444, 0.571, t);
      m.rod("gunmetal", at(-0.592), at(-0.417), 0.097, n);
      if (!m.level) m.rod("disc", at(-0.481), at(-0.467), 0.101, n);
    },
    1,
  );
  car.add(
    "engineBay.servo.master",
    "MasterCylinder",
    pt(-0.444, 0.571, -0.332),
    ["disc", "white", "black", "rubber"],
    (m) => {
      m.rod("disc", pt(-0.444, 0.571, -0.425), pt(-0.444, 0.571, -0.21), 0.024, sides(m));
      m.rod("disc", pt(-0.444, 0.571, -0.347), pt(-0.444, 0.705, -0.347), 0.013, 8);
      m.rod("white", pt(-0.444, 0.687, -0.347), pt(-0.444, 0.833, -0.347), 0.032, sides(m));
      m.rod("black", pt(-0.444, 0.833, -0.347), pt(-0.444, 0.86, -0.347), 0.03, sides(m));
      if (close(m)) {
        pipe(
          m,
          "rubber",
          0.01,
          [
            pt(-0.56, 0.674, -0.444),
            pt(-0.56, 0.758, -0.392),
            pt(-0.33, 0.783, -0.306),
            pt(-0.286, 0.61, -0.22),
          ],
          true,
        );
        for (const t of [-0.302, -0.248])
          pipe(m, "disc", 0.004, [
            pt(-0.475, 0.57, t),
            pt(-0.574, 0.592, t),
            pt(-0.614, 0.525, t + 0.076),
            pt(-0.653, 0.375, t + 0.237),
          ]);
      }
    },
    0,
  );
  car.add(
    "engineBay.washer",
    "WasherBottle",
    pt(-0.915, 0.702, 0.275),
    ["white", "plastic", "disc", "rubber"],
    (m) => {
      loft(
        m,
        sides(m),
        true,
        0.58,
        (x, t, y) => pt(-0.915 - x * 0.123, y, 0.275 + t * 0.104),
        [0.465, 0, "white"],
        [
          [0.465, 0.82, "white"],
          [0.501, 1, "white"],
          [0.741, 1, "white"],
          [0.807, 0.74, "white"],
          [0.807, 0, "white"],
        ],
      );
      m.rod("plastic", pt(-0.915, 0.806, 0.25), pt(-0.915, 0.85, 0.25), 0.03, sides(m));
      // Short saddle into the inner wing holds the bottle clear of the wheel.
      m.box("disc", pt(-1.15, 0.645, 0.275), [0.151, 0.018, 0.036]);
      if (close(m)) {
        m.box("disc", pt(-0.915, 0.638, 0.275), [0.129, 0.015, 0.146]);
        pipe(m, "rubber", 0.005, [
          pt(-0.926, 0.799, 0.31),
          pt(-1.033, 0.871, 0.267),
          pt(-1.1, 0.747, -0.111),
          pt(-1.098, 0.731, -0.412),
          pt(-1.048, 0.67, -0.598),
        ]);
      }
    },
    1,
  );
}

/** @param car - Installed battery, cooling and ignition stock. @param pt - Well frame.
 * @returns Nothing. Routes terminate at actual posts, not at the battery centre. */
function plumbing(car: Car, pt: Point) {
  car.add(
    "engineBay.radiator.cap",
    "RadiatorCap",
    pt(-0.494, 0.884, 0.439),
    ["disc", "gunmetal"],
    (m) => {
      m.rod("gunmetal", pt(-0.494, 0.85, 0.439), pt(-0.494, 0.886, 0.439), 0.029, sides(m));
      m.rod("disc", pt(-0.494, 0.884, 0.439), pt(-0.494, 0.904, 0.439), 0.033, sides(m));
      m.box("disc", pt(-0.494, 0.893, 0.439), [0.082, 0.008, 0.017]);
    },
    0,
  );
  car.add(
    "engineBay.radiator.return",
    "CoolantLine",
    pt(-0.295, 0.83, 0.346),
    ["rubber", "disc"],
    (m) => {
      pipe(
        m,
        "rubber",
        0.023,
        [
          pt(-0.153, 0.729, 0.293),
          pt(-0.18, 0.839, 0.361),
          pt(-0.303, 0.855, 0.371),
          pt(-0.381, 0.859, 0.35),
          pt(-0.47, 0.817, 0.362),
          pt(-0.47, 0.763, 0.43),
        ],
        true,
      );
    },
    1,
  );
  car.add(
    "engineBay.engine.breather",
    "EngineManifold",
    pt(-0.12, 0.889, -0.025),
    ["rubber", "disc"],
    (m) => {
      pipe(
        m,
        "rubber",
        0.015,
        [
          pt(-0.277, 0.662, -0.123),
          pt(-0.314, 0.808, -0.101),
          pt(-0.193, 0.91, -0.056),
          pt(0.036, 0.896, -0.041),
          pt(0.305, 0.842, -0.035),
        ],
        true,
      );
    },
    0,
  );
  car.add(
    "engineBay.battery.terminals",
    "PowerHarness",
    pt(0.804, 0.837, 0.126),
    ["plastic", "disc", "rubber", "gunmetal"],
    (m) => {
      if (close(m)) {
        // Six filler plugs leave a gap for the transverse hold-down strap.
        for (const sign of [-1, 1])
          for (let i = 1; i <= 3; i++) {
            const t = 0.126 + sign * (0.008 + 0.042 * i);
            m.rod("plastic", pt(0.924, 0.826, t), pt(0.924, 0.844, t), 0.012, 8);
            m.box("disc", pt(0.924, 0.844, t), [0.015, 0.0025, 0.003]);
          }
        for (const [x, t] of [
          [0.784, 0.004],
          [0.784, 0.248],
        ] as const)
          m.rod("disc", pt(x, 0.852, t), pt(x, 0.865, t), 0.013, 6);
      }
      pipe(
        m,
        "rubber",
        0.009,
        [
          pt(0.784, 0.842, 0.004),
          pt(0.739, 0.9, -0.041),
          pt(0.874, 0.892, -0.089),
          pt(1.064, 0.79, -0.118),
        ],
        true,
      );
      pipe(
        m,
        "gunmetal",
        0.009,
        [
          pt(0.784, 0.841, 0.248),
          pt(0.814, 0.9, 0.328),
          pt(0.697, 0.846, 0.413),
          pt(0.547, 0.683, 0.372),
          pt(0.45, 0.5, 0.265),
        ],
        true,
      );
    },
    0,
  );
  car.add(
    "engineBay.ignition.coil",
    "IgnitionCoil",
    pt(-0.705, 0.512, 0.285),
    ["disc", "black", "rubber"],
    (m) => {
      m.box("disc", pt(-0.757, 0.631, 0.295), [0.108, 0.022, 0.019]);
      m.rod("disc", pt(-0.705, 0.293, 0.295), pt(-0.705, 0.624, 0.295), 0.037, sides(m));
      m.rod("black", pt(-0.705, 0.62, 0.295), pt(-0.705, 0.683, 0.295), 0.031, sides(m));
      pipe(
        m,
        "rubber",
        0.007,
        [
          pt(-0.705, 0.673, 0.295),
          pt(-0.71, 0.82, 0.29),
          pt(-0.59, 0.89, 0.222),
          pt(-0.521, 0.726, 0.193),
        ],
        true,
      );
      if (close(m))
        for (let i = 0; i < 4; i++) {
          const t = 0.149 + 0.026 * i;
          m.rod("disc", pt(-0.521, 0.721, t), pt(-0.521, 0.751, t), 0.008, 6);
        }
    },
    0,
  );
  car.add(
    "engineBay.fuses",
    "FuseBlock",
    pt(-1.05, 0.767, 0.098),
    ["gunmetal", "rubber", "disc", "plastic"],
    (m) => {
      m.box("gunmetal", pt(-1.05, 0.771, 0.098), [0.116, 0.056, 0.137]);
      m.box("gunmetal", pt(-1.211, 0.764, 0.098), [0.117, 0.014, 0.035]);
      m.box("plastic", pt(-1.05, 0.837, 0.098), [0.121, 0.016, 0.14]);
      if (close(m)) {
        for (let i = -3; i <= 3; i++)
          m.box("disc", pt(-1.05, 0.86, 0.098 + 0.024 * i), [0.099, 0.007, 0.006]);
        pipe(
          m,
          "rubber",
          0.008,
          [
            pt(-1.005, 0.76, 0.16),
            pt(-1.045, 0.767, 0.264),
            pt(-1.019, 0.526, 0.406),
            pt(-0.576, 0.501, 0.437),
          ],
          true,
        );
      }
    },
    0,
  );
}

/** @param car - Common engine inventory. @param p - Independent tuning choices.
 * @param pt - Pose in signed half-width, floor…lip and length centred on the bay.
 * @param half - Bay half-width in metres. @param length - Bay length in metres.
 * @returns Nothing. No accessory follows the front-hinged bonnet. All detail is
 * declared on the shared frame before selecting a distance or geometry budget. */
export function engineFittings(
  car: Car,
  p: VazParameters,
  pt: Point,
  half: number,
  length: number,
) {
  accessoryDrive(car, pt);
  hydraulics(car, pt);
  plumbing(car, pt);
  if (p.intake !== "box")
    car.add(
      "engineBay.intake.lid",
      "AirCleaner",
      pt(0.351, 0.956, -0.064),
      ["gunmetal", "disc", "chrome"],
      (m) => {
        const r = p.intake === "round" ? 0.152 : 0.085;
        // Roll the lid perimeter without closing over the three existing studs.
        loft(
          m,
          2 * sides(m),
          true,
          1,
          (x, t, y) => pt(0.351 - (x * r) / half, y, -0.064 + (t * r) / length),
          [0.928, 1.018, "gunmetal"],
          [
            [0.949, 1.02, "disc"],
            [0.963, 0.974, "disc"],
            [0.963, 0.806, "disc"],
            [0.958, 0.78, "gunmetal"],
            [0.958, 0, "disc"],
          ],
        );
        if (close(m)) {
          m.box("gunmetal", pt(0.351, 0.96, -0.064), [0.028, 0.002, 0.067]);
          for (let i = -1; i <= 1; i++)
            m.box("chrome", pt(0.351, 0.964, -0.064 + 0.018 * i), [0.022, 0.002, 0.003]);
        }
      },
      0,
    );
  for (const s of [-1, 1]) {
    const id = s < 0 ? "left" : "right";
    car.add(
      "engineBay." + id + ".stay",
      "BottleStay",
      pt(0.789 * s, 0.686, -0.269),
      ["disc"],
      (m) => {
        m.box("disc", pt(1.099 * s, 0.688, -0.269), [0.244, 0.013, 0.025]);
        if (close(m)) m.box("disc", pt(0.787 * s, 0.686, -0.269), [0.139, 0.014, 0.124]);
      },
      1,
    );
    car.add(
      "engineBay." + id + "Turret",
      "SuspensionTurret",
      pt(1.104 * s, 0.666, -0.101),
      ["body", "gunmetal", "disc"],
      (m) => {
        const at = (y: number) => pt(1.104 * s, y, -0.101);
        // The wheel stays fixed in world height when the body is lowered.
        // Keep the casting above even the largest tyre at full bump.
        const [x, , z] = at(0);
        const clearance = 2 * car.d.r + car.d.travel + 0.004;
        m.rod("body", [x, clearance, z], at(0.763), 0.086, sides(m));
        m.box("body", pt(1.204 * s, 0.742, -0.101), [0.124, 0.014, 0.076]);
        m.rod("gunmetal", at(0.757), at(0.787), 0.063, sides(m));
        m.rod("disc", at(0.78), at(0.824), 0.026, 6);
        if (close(m)) {
          for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI * 2) / 3;
            const nut = (h: number): V => {
              const [x, y, z] = at(h);
              return [x + 0.052 * Math.cos(a), y, z + 0.052 * Math.sin(a)];
            };
            m.rod("disc", nut(0.785), nut(0.807), 0.008, 6);
          }
        }
      },
      1,
    );
  }
  if (p.strutBrace)
    car.add(
      "engineBay.brace",
      "StrutBrace",
      pt(0, 0.947, -0.438),
      ["accent", "disc"],
      (m) => {
        const arm = (s: number) => [
          pt(1.104 * s, 0.832, -0.101),
          pt(1.015 * s, 0.914, -0.288),
          pt(0.764 * s, 0.939, -0.437),
          pt(0.504 * s, 0.947, -0.456),
        ];
        for (const s of [-1, 1]) {
          m.rod(
            "accent",
            pt(1.104 * s, 0.785, -0.101),
            pt(1.104 * s, 0.816, -0.101),
            0.069,
            sides(m),
          );
          m.rod("disc", pt(1.104 * s, 0.816, -0.101), pt(1.104 * s, 0.858, -0.101), 0.027, 6);
        }
        pipe(m, "accent", 0.016, [...arm(-1), ...arm(1).reverse()], true);
      },
      1,
    );
}
