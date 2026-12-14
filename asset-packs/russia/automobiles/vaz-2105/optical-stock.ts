import {
  curveSamples,
  loft,
  type Car,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";

/** @param car - Receiver with the common front and rear bumper roots.
 * @param key - Exact corner name in the vehicle contract. @param sign - Asset X sign.
 * @param y - Optical axis in metres. @returns Nothing.
 * The rear rim sits on the steel front panel; the front lip surrounds a
 * shallow convex lens, with separate index ranges for each physical lamp. */
export function roundUnits(car: Car, key: string, sign: number, y: number) {
  const root = "front." + key;
  car.add(root, "Headlamp", [sign * 0.544, y, 2.015], ["black", "rubber"], (m) => {
    m.box("black", [sign * 0.546, y, 1.985], [0.38, 0.205, 0.068]);
    m.box("rubber", [sign * 0.545, y, 2.019], [0.37, 0.187, 0.008]);
  });
  for (const high of [false, true]) {
    const id = root + (high ? ".high" : ".low");
    const x = sign * (high ? 0.448 : 0.64);
    // The inner pair uses the existing high-beam bank. The outer pair is
    // the normal road circuit; a broken left corner cannot turn off a right one.
    const pt = (a: number, b: number, z: number): V => [x + 0.078 * a, y + 0.078 * b, z];
    const counts = (m: Pen) => curveSamples(m, [12, 20, 32, 44], [10, 14, 18, 22], 8);
    car.add(id, "Projector", pt(0, 0, 2.02), ["chrome", "plastic", "black"], (m) => {
      loft(
        m,
        counts(m),
        false,
        1,
        pt,
        [2.01, 1.15, "black"],
        [
          [2.029, 1.108, "plastic"],
          [2.037, 1.032, "chrome"],
          [2.037, 0.946, "chrome"],
          [2.03, 0.914, "black"],
        ],
      );
    });
    car.add(id + ".lens", "Headlamp", pt(0, 0, 2.041), ["head", "reflector"], (m) => {
      loft(
        m,
        counts(m),
        false,
        1,
        pt,
        [2.028, 0.949, "reflector"],
        [
          [2.037, 0.877, "reflector"],
          [2.042, 0.653, "head"],
          [2.046, 0, "head"],
        ],
      );
      if (m.level || m.geometryQuality === "eco") return;
      // Fluting is kept inside the glass circle. Each chord follows the
      // bulge across its centre rather than emerging in front of the bezel.
      const count = m.geometryQuality === "ultra" ? 8 : 4;
      for (let i = -count; i <= count; i++) {
        const a = (0.8 * i) / count,
          half = Math.sqrt(0.755 - a * a);
        const h = 2.0463 - 0.0082 * a * a;
        for (const s of [-1, 1])
          m.rod("reflector", pt(a, 0, h), pt(a, s * half, 2.038), 0.00079, 4);
      }
    });
  }
  const cx = sign * 0.637;
  car.add(
    root + ".indicator",
    "Indicator",
    [cx, y - 0.153, 2.015],
    ["amber", "reflector", "black"],
    (m) => {
      m.box("black", [cx, y - 0.153, 1.977], [0.189, 0.069, 0.078]);
      m.box("amber", [cx + sign * 0.03, y - 0.153, 2.019], [0.118, 0.055, 0.012]);
      m.box("reflector", [cx - sign * 0.061, y - 0.153, 2.019], [0.055, 0.055, 0.012]);
    },
  );
}
/** @param car - Boot and rear panel datum. @param side - Physical left/right.
 * @param s - Outboard sign. @param y - Height of the lamp bar.
 * @returns Nothing. The reverse aperture is a white stripe IN the red lens;
 * the outer amber rectangle covers its full height unlike the block lamp. */
export function insetTail(car: Car, side: string, s: number, y: number) {
  const root = "rear." + side;
  const x = s * 0.534;
  car.add(root, "TailLamp", [x, y, -2.004], ["rubber", "red", "chrome"], (m) => {
    m.box("rubber", [x, y, -1.982], [0.411, 0.151, 0.083]);
    m.box("chrome", [x, y, -2.025], [0.407, 0.146, 0.013]);
    m.box("red", [s * 0.491, y, -2.036], [0.298, 0.124, 0.016]);
    if (!m.level) {
      for (const u of [0.38, 0.428, 0.535, 0.589])
        m.box("rubber", [s * u, y, -2.0445], [0.003, 0.119, 0.002]);
      for (const upper of [-1, 1])
        m.box("red", [s * 0.484, y + upper * 0.041, -2.045], [0.236, 0.022, 0.003]);
    }
  });
  car.add(root + ".indicator", "Indicator", [s * 0.687, y, -2.034], ["amber", "chrome"], (m) => {
    m.box("amber", [s * 0.687, y, -2.036], [0.081, 0.125, 0.017]);
    m.box("chrome", [s * 0.643, y, -2.04], [0.005, 0.129, 0.011]);
  });
  car.add(root + ".reverse", "ReverseLamp", [s * 0.489, y, -2.044], ["reflector"], (m) => {
    m.box("reflector", [s * 0.489, y, -2.044], [0.159, 0.039, 0.008]);
  });
}
/** @param m - Selected representation only. @param end - Longitudinal sign.
 * @param y - Bar axis. @param bright - Coated or bright metal.
 * @returns Nothing. Construct actual folded bumper stock and dark end
 * caps with 200 mm returns. All surfaces remain part of the detachable bar. */
export function foldedBar(m: Pen, end: number, y: number, bright: Paint) {
  const points: readonly [number, number][] = [
    [-0.048, 1.989],
    [-0.044, 2.038],
    [-0.03, 2.054],
    [0.024, 2.054],
    [0.047, 2.033],
    [0.048, 1.987],
  ];
  for (let i = 1; i < points.length; i++) {
    const pt = (index: number, s: number): V => {
      const [dy, z] = points[index] ?? [0, 0];
      return [s * 0.728, y + dy, z * end];
    };
    const a = pt(i - 1, -1),
      b = pt(i - 1, 1),
      c = pt(i, 1),
      d = pt(i, -1);
    m.face(bright, [0, (a[2] - d[2]) * end, (d[1] - a[1]) * end], a, b, c, d);
  }
  for (const s of [-1, 1]) {
    m.box("rubber", [s * 0.751, y, end * 1.938], [0.098, 0.104, 0.235]);
    m.box("black", [s * 0.443, y, end * 1.984], [0.071, 0.059, 0.118]);
  }
}
