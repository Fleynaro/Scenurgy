import {
  type Car,
  type Paint,
  type Pen,
  type V,
  curveSamples,
  loft,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";

/** @param car - The stamped boot face. @param side - Optical circuit.
 * @param sign - Outboard direction in X. @param y - Centre of the lens bank.
 * The lens perimeter follows the last few millimetres of plan curvature.
 * This keeps the outer edge seated in the recess rather than presenting a
 * thick black cabinet stuck on the wing when seen from the side. */
export function blockTail(car: Car, side: string, sign: number, y: number) {
  const root = "rear." + side;
  const center = sign * 0.516;
  const at = (x: number, h: number, z: number): V => [x, h, z + 0.023 * (Math.abs(x) / 0.724) ** 5];
  car.add(root, "TailLamp", at(center, y, -1.984), ["rubber", "red", "trim"], (m) => {
    // A folded flange seats the red lens in one continuous gasket. Keep
    // the two lower windows separately addressable for reverse and signal.
    const n = curveSamples(m, [12, 16, 24, 32], [8, 12, 12, 16], 8);
    loft(
      m,
      n,
      false,
      0.16,
      (u, v, z) => at(center + u * 0.209, y + v * 0.09, z),
      [-1.998, 0, "red"],
      [
        [-1.998, 0.89, "red"],
        [-1.993, 0.935, "red"],
        [-1.99, 1, "rubber"],
        [-1.927, 1, "rubber"],
        [-1.927, 0, "rubber"],
      ],
    );
    if (m.level) return;
    // Lens divisions and flute highlights are physical relief. The
    // red, amber and clear prisms are independent of lamp power.
    for (const [a, b] of [
      [0.324, 0.5],
      [0.5, 0.61],
      [0.61, 0.707],
    ] as const)
      m.rod("trim", at(sign * a, y, -1.9995), at(sign * b, y, -1.9995), 0.0016, 5);
    for (const x of [0.442, 0.554]) {
      const bottom = at(sign * x, y - 0.078, -1.999);
      m.rod("rubber", bottom, at(sign * x, y, -1.999), 0.0023, 5);
    }
    const ridges = curveSamples(m, [0, 3, 5, 7], [0, 0, 0, 0], 0);
    for (let i = 0; i < ridges; i++) {
      const h = y + 0.005 + (0.068 * (i + 1)) / (ridges + 1);
      for (const [a, b] of [
        [0.34, 0.5],
        [0.5, 0.61],
        [0.61, 0.695],
      ] as const) {
        m.rod("red", at(sign * a, h, -1.9985), at(sign * b, h, -1.9985), 0.0014, 4);
      }
    }
  });
  for (const [channel, kind, paint, x, half] of [
    ["indicator", "Indicator", "amber", 0.629, 0.071],
    ["reverse", "ReverseLamp", "reflector", 0.498, 0.052],
  ] as const) {
    const pane = (u: number, v: number, z: number) =>
      at(sign * x + half * u, y - 0.04 + 0.036 * v, z);
    car.add(root + "." + channel, kind, pane(0, 0, -2), [paint], (m) => {
      // A shallow curved window stays inset even at the outside corner.
      const n = m.level ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const a = (2 * i) / n - 1,
          b = (2 * (i + 1)) / n - 1;
        m.face(
          paint,
          [0, 0, -1],
          pane(a, -1, -2.002),
          pane(b, -1, -2.002),
          pane(b, 1, -2.002),
          pane(a, 1, -2.002),
        );
      }
    });
  }
}

/** @param m - Section being drawn. @param end - Nose or tail.
 * @param y - Rail height. @param bright - Owner's brightwork finish.
 * A bright channel over a dark core, with a narrow rubbing band and
 * tapered moulded returns. The complete assembly follows bumper damage. */
export function channelBar(m: Pen, end: number, y: number, bright: Paint) {
  m.box("black", [0, y, end * 2.001], [1.529, 0.118, 0.127]);
  m.box(bright, [0, y, end * 2.063], [1.448, 0.104, 0.014]);
  m.box("rubber", [0, y + 0.008, end * 2.07], [1.457, 0.033, 0.008]);
  for (const s of [-1, 1]) {
    // Use +Z station order on both ends for consistent face winding.
    const rings = [
      [1.791, 0],
      [1.791, 0.82],
      [1.813, 0.9],
      [2.039, 1],
      [2.067, 0.92],
      [2.067, 0],
    ] as const;
    const profile = (end === 1 ? [...rings] : [...rings].reverse()).map(
      ([z, k]) => [z * end, k, "black"] as const,
    );
    const [start, ...rest] = profile;
    if (start)
      loft(
        m,
        curveSamples(m, [8, 12, 16, 20], [8, 8, 8, 12], 8),
        false,
        0.29,
        (u, v, z) => [s * 0.762 + 0.054 * u, y + v * 0.066, z],
        start,
        rest,
      );
    if (!m.level)
      m.rod(
        bright,
        [s * 0.558, y - 0.027, 2.066 * end],
        [s * 0.558, y - 0.027, 2.073 * end],
        0.007,
        8,
      );
  }
}

/** @param car - Fixed rolled lip below the lid. The small barrel stays on
 * the striker, not on the hinged panel. Read the actual profile here too,
 * so the rubber seam cannot float above a lowered or raised suspension. */
export function bootReveal(car: Car) {
  const at = (u: number, v: number) => car.d.end(-1, u, v, 0.005);
  const lock = at(0, 0.961);
  car.add(
    "tailPanel.lock",
    "DoorHandle",
    lock,
    ["rubber", "chrome", "void"],
    (m) => {
      const n = m.level ? 10 : 24;
      for (let i = 0; i < n; i++) {
        const a = 1.852 * (i / n - 0.5),
          b = 1.852 * ((i + 1) / n - 0.5);
        m.face("rubber", [0, 0, -1], at(a, 0.927), at(a, 0.94), at(b, 0.94), at(b, 0.927));
      }
      const [, y, z] = lock;
      m.rod("chrome", [0, y, z + 0.009], [0, y, z - 0.009], 0.012, m.level ? 8 : 16);
      if (!m.level) m.box("void", [0, y, z - 0.009], [0.003, 0.012, 0.0018]);
    },
    1,
  );
}
