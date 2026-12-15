import {
  curveSamples,
  loft,
  steeringColumn,
  type Car,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

const dash = "cabin.dash";
const cluster = dash + ".cluster";

/** @param m - Writer for the actual steering part. @param wheel - Metres in
 * the same inclined XY plane and column depth as the rim and hand targets.
 * @returns Nothing. Taper the four padded arms from a broad centre into
 * the existing rim. Nothing here gets a second steering transform. */
export function paddedHub(m: Pen, wheel: (x: number, y: number, t: number) => V) {
  const n = curveSamples(m, [12, 16, 24, 32], [8, 8, 12, 16], 8);
  for (const s of [-1, 1])
    for (const lower of [false, true]) {
      const dy = lower ? -0.064 : 0.016;
      const dx = lower ? 0.063 : 0.094;
      const len = Math.hypot(dx, dy);
      // A flattened swept section, not a bar. The bevels thin out next to the grip.
      const point = (section: number, j: number): V => {
        const a = j * (Math.PI / 4);
        const t = section / 2;
        const width = Math.cos(a) * (section === 0 ? 0.033 : section === 1 ? 0.017 : 0.019);
        return wheel(
          s * (0.056 + dx * t - (dy * width) / len),
          (lower ? -0.033 : 0.032) + dy * t + (dx * width) / len,
          0.003 * (1 - t) + (0.023 - 0.012 * t) * Math.sin(a),
        );
      };
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < 8; j++) {
          const a = point(k, j),
            b = point(k, j + 1),
            c = point(k + 1, j + 1),
            d = point(k + 1, j);
          const opposite = point(k, j + 4);
          m.face("black", [a[0] - opposite[0], a[1] - opposite[1], a[2] - opposite[2]], a, b, c, d);
        }
    }
  loft(
    m,
    n,
    false,
    0.55,
    (u, v, t) => wheel(u * (0.092 + 0.012 * v), v * 0.061, t),
    [-0.03, 0, "dash"],
    [
      [-0.028, 0.82, "dash"],
      [-0.021, 0.95, "dash"],
      [-0.011, 1, "black"],
      [0.021, 0.96, "black"],
      [0.044, 0.57, "black"],
      [0.044, 0, "black"],
    ],
  );
  if (m.level) return;
  // The small oval is nested on the horn pad. The brushed stroke sits on
  // the pad itself, so changing the trim colour doesn't move its silhouette.
  loft(
    m,
    n,
    false,
    1,
    (u, v, t) => wheel(0.025 * u, 0.014 * v, t),
    [-0.034, 0, "black"],
    [
      [-0.034, 0.8, "black"],
      [-0.033, 0.9, "trim"],
      [-0.032, 1, "black"],
      [-0.028, 1, "black"],
    ],
  );
  m.rod("trim", wheel(0.006, 0.008, -0.034), wheel(0.002, -0.008, -0.034), 0.0015, 6);
  m.rod("trim", wheel(0.002, -0.008, -0.034), wheel(-0.011, -0.004, -0.034), 0.0015, 6);
}

/** @param m - Scale writer. @param centre - Print centre in car metres.
 * @param label - Decimal characters. @returns Nothing. The driver's right
 * is negative X. Keep the lettering upright across the whole sweep, with
 * a 5 mm digit height and a 0.65 mm stroke only on close inspection. */
function printScale(m: Pen, centre: V, label: string) {
  const masks = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
  // Top then clockwise, with the middle bar last. Non-overlapping stems
  // keep coplanar ink patches from fighting each other at grazing angles.
  const strokes = [
    [0, 2],
    [1.2, 1],
    [1.2, -1],
    [0, -2],
    [-1.2, -1],
    [-1.2, 1],
    [0, 0],
  ] as const;
  for (let i = 0; i < label.length; i++) {
    const digits = masks[Number(label[i])] ?? 0;
    const x = centre[0] + (0.5 * (label.length - 1) - i) * 0.0043;
    for (const [j, [u, v]] of strokes.entries()) {
      if (!(digits & (1 << j))) continue;
      const w = u ? 0.32 : 1.52,
        h = u ? 0.68 : 0.32;
      const at = (dx: number, dy: number): V => [
        x - (u + dx) * 0.001,
        centre[1] + (v + dy) * 0.001,
        centre[2],
      ];
      m.face("white", [0, 0, -1], at(-w, -h), at(w, -h), at(w, h), at(-w, h));
    }
  }
}

/** @param car - Driver-side instrument mount. @param name - Stable dial identity.
 * @param x - Axis across the panel. @param y - Height above the road.
 * @param r - Gauge radius. @param angle - Static needle angle clockwise from vertical.
 * @returns Nothing. Paint the scale in the dial plane as two triangles per
 * mark rather than modelling every printed division as a tiny cylinder. */
export function dial(car: Car, name: string, x: number, y: number, r: number, angle: number) {
  const large = r > 0.04;
  car.add(
    cluster + "." + name,
    "InstrumentDial",
    [x, y, 0.65],
    ["black", "void", "plastic", "white", "amber"],
    (m) => {
      const n = curveSamples(m, [12, 20, 32, 48], [8, 8, 12, 16], 6);
      loft(
        m,
        n,
        false,
        1,
        (u, v, t) => [x + r * u, y + r * v, t],
        [0.649, 0, "void"],
        [
          [0.649, 0.936, "void"],
          [0.647, 0.965, "plastic"],
          [0.648, 1, "black"],
          [0.659, 1, "black"],
        ],
      );
      if (m.level) return;
      const ticks =
        name === "clock"
          ? 12
          : large && m.geometryQuality !== "eco"
            ? name === "speed"
              ? 36
              : 32
            : 8;
      const arc = name === "clock" ? 2 * Math.PI : large ? 4.6 : 2.7;
      const pt = (a: number, u: number, v: number, z: number): V => [
        x + r * (u * Math.cos(a) - v * Math.sin(a)),
        y + r * (v * Math.cos(a) + u * Math.sin(a)),
        z,
      ];
      for (let j = 0; j <= (name === "clock" ? ticks - 1 : ticks); j++) {
        const a = (j / ticks - 0.5) * arc,
          major = ticks === 8 || j % (name === "clock" ? 3 : 4) === 0;
        if (large && major && (m.geometryQuality === "high" || m.geometryQuality === "ultra")) {
          printScale(m, pt(a, 0, 0.546, 0.648), String((j / 4) * (name === "speed" ? 20 : 10)));
        }
        const inset = major ? 0.688 : 0.802,
          w = major ? 0.019 : 0.01;
        m.face(
          "white",
          [0, 0, -1],
          pt(a, -w, inset, 0.648),
          pt(a, w, inset, 0.648),
          pt(a, w, 0.874, 0.648),
          pt(a, -w, 0.874, 0.648),
        );
      }
      if (name === "speed") {
        m.box("plastic", [x, y - 0.018, 0.648], [0.03, 0.01, 0.001]);
        if (m.geometryQuality === "ultra" || m.geometryQuality === "high")
          printScale(m, [x, y - 0.018, 0.647], "000000");
      }
      m.rod(
        "amber",
        pt(angle, 0, -0.17, 0.645),
        pt(angle, 0, 0.732, 0.645),
        large ? 0.00145 : 0.001,
        5,
      );
      if (name === "clock") m.rod("white", [x, y, 0.644], pt(1.75, 0, 0.485, 0.644), 0.001, 5);
      m.rod("plastic", [x, y, 0.649], [x, y, 0.641], r * 0.091, 8);
    },
    1,
  );
}

/** @param car - Dash receiver. @param p - Independent radio, outlet and clock options.
 * @param h - Cluster centre height in metres. @returns Nothing.
 * The tall centre stack is offset towards the passenger. Both outlet styles
 * fit its aperture; the runners stop at the circular bore on rotating vents. */
function stack(car: Car, p: VazParameters, h: number) {
  const cx = -0.038;
  car.add(
    dash + ".buttons",
    "DashboardSwitch",
    [cx, h - 0.143, 0.721],
    ["black", "dash", "plastic", "amber", "white"],
    (m) => {
      m.box("dash", [cx, h - 0.117, 0.729], [0.222, 0.395, 0.127]);
      m.box("black", [cx, h - 0.117, 0.664], [0.205, 0.369, 0.012]);
      if (m.level) return;
      for (const s of [-1, 0, 1]) {
        const y = h - 0.046 + 0.016 * s;
        m.box("plastic", [cx, y, 0.657], [0.165, 0.004, 0.007]);
        m.box("white", [cx + 0.031 * s, y, 0.65], [0.017, 0.009, 0.017]);
      }
      for (let i = 0; i < 5; i++) {
        const x = cx + (i - 2) * 0.036;
        m.box("plastic", [x, h - 0.23, 0.651], [0.031, 0.046, 0.018]);
        m.box(i === 2 ? "amber" : "white", [x, h - 0.22, 0.641], [0.013, 0.005, 0.002]);
      }
    },
    1,
  );
  for (const s of [-1, 1]) {
    const x = cx + s * 0.049,
      y = h + 0.024;
    const round = p.ventShape === "round";
    car.add(
      dash + (car.isLeft(s) ? ".leftVent" : ".rightVent"),
      "AirVent",
      [x, y, 0.656],
      ["black", "plastic", "void"],
      (m) => {
        if (round)
          m.rod(
            "void",
            [x, y, 0.66],
            [x, y, 0.65],
            0.042,
            curveSamples(m, [10, 16, 24, 32], [8, 8, 12, 16], 6),
          );
        else m.box("void", [x, y, 0.655], [0.092, 0.071, 0.009]);
        for (let j = -2; j <= 2; j++) {
          const dy = j * 0.012;
          const width = round ? 2 * Math.sqrt(0.039 ** 2 - dy ** 2) : 0.087;
          m.box("plastic", [x, y + dy, 0.648], [width, 0.004, 0.009]);
        }
        if (!m.level) m.box("black", [x, y, 0.64], [0.008, 0.054, 0.009]);
      },
      1,
    );
  }
  if (p.centreClock) dial(car, "clock", cx, h - 0.111, 0.029, -0.82);
  if (p.radio)
    car.add(
      dash + ".radio",
      "DashDisplay",
      [cx, h - 0.174, 0.65],
      ["plastic", "void", "amber", "black"],
      (m) => {
        m.box("plastic", [cx, h - 0.174, 0.652], [0.191, 0.056, 0.015]);
        m.box("void", [cx, h - 0.174, 0.643], [0.128, 0.037, 0.006]);
        m.box("amber", [cx, h - 0.168, 0.639], [0.109, 0.003, 0.002]);
        for (const s of [-1, 1])
          m.rod(
            "black",
            [cx + s * 0.079, h - 0.174, 0.645],
            [cx + s * 0.079, h - 0.174, 0.628],
            0.012,
            12,
          );
      },
      0,
    );
}

/** @param car - Shared left-hand-drive chassis. @param p - Individual trim controls.
 * @returns Nothing. A single rounded binnacle frames two large clocks, two
 * auxiliary gauges per side and the annunciator bar. Leave the lower middle
 * clear for the real inclined column; use the belt line to track ride height. */
export function rectangularCluster(car: Car, p: VazParameters) {
  const cx = steeringColumn(car).hub[0],
    h = car.d.belt + 0.055;
  car.add(
    cluster,
    "InstrumentCluster",
    [cx, h, 0.715],
    ["black", "dash", "plastic", "void"],
    (m) => {
      const n = curveSamples(m, [12, 20, 28, 44], [12, 12, 16, 20], 8);
      // The rim projects towards the driver (negative Z) beyond the glass plane.
      loft(
        m,
        n,
        false,
        0.197,
        (u, v, t) => [cx + 0.255 * u, h + 0.099 * v, t],
        [0.657, 0, "black"],
        [
          [0.657, 0.886, "black"],
          [0.636, 0.904, "plastic"],
          [0.628, 0.936, "black"],
          [0.636, 1, "dash"],
          [0.806, 0.943, "dash"],
          [0.806, 0, "dash"],
        ],
      );
      m.box("dash", [cx, h - 0.095, 0.757], [0.475, 0.045, 0.16]);
      if (m.level) return;
      for (let j = 0; j < 6; j++)
        m.box("void", [cx, h + 0.012 + j * 0.012, 0.654], [0.024, 0.008, 0.009]);
    },
    1,
  );
  if (p.dashInlay === "walnut")
    car.add(
      cluster + ".veneer",
      "InstrumentCluster",
      [cx, h, 0.656],
      ["dash"],
      (m) => {
        m.box("dash", [cx, h, 0.6555], [0.43, 0.152, 0.002]);
      },
      1,
    );
  for (const s of [-1, 1]) {
    dial(car, s > 0 ? "rpm" : "speed", cx + s * 0.082, h, 0.058, -2.18);
    dial(car, s > 0 ? "coolant" : "economy", cx + s * 0.183, h + 0.036, 0.027, -0.57 * s);
    dial(car, s > 0 ? "battery" : "fuel", cx + s * 0.183, h - 0.036, 0.027, 0.42 * s);
  }
  stack(car, p, h);
  const x = -0.389;
  car.add(
    dash + ".glove",
    "GloveBox",
    [x, h - 0.135, 0.74],
    ["dash", "black", "trim"],
    (m) => {
      m.box("black", [x, h - 0.135, 0.756], [0.457, 0.15, 0.077]);
      m.box("dash", [x, h - 0.135, 0.714], [0.434, 0.131, 0.018]);
      m.rod("trim", [x, h - 0.112, 0.708], [x, h - 0.112, 0.698], 0.013, 12);
      m.box("black", [x, h - 0.252, 0.814], [0.455, 0.024, 0.196]);
    },
    1,
  );
}
