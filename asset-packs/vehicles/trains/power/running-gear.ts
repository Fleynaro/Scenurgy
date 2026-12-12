import type { Car, V } from "../mesh";
import { bar, middle, serial, sideName, signs, turn } from "./metal";

/** Coordinates common to the barrel supports, cylinder block and wheelsets. */
export interface SteamFrame {
  /** Top of the splash boards above the largest drivers. */ readonly board: number;
  /** Boiler's rear face at the cab. */ readonly rear: number;
  /** Boiler door plane, set inboard of the front buffer beam. */ readonly front: number;
  /** Forward station of the cylinder casting. */ readonly cylinder: number;
}

/** @param t - Mutable steam unit. @param id - Wheel address. @param side - Signed X.
 * @param z - Axle position. @param r - Rolling radius. @param driven - Large coupled wheel.
 * @param phase - Crank angle measured in the YZ plane from +Z towards +Y.
 * Turn the tread in its own local shaft frame. Its centreline is half the
 * gauge from the car centre. The finite-width band straddles the contact.
 * Detailed levels leave the spaces between spokes genuinely open. */
function wheel(
  t: Car,
  id: string,
  side: number,
  z: number,
  r: number,
  driven: boolean,
  phase: number,
) {
  const { p } = t,
    x = (side * p.gauge) / 2,
    at: V = [x, r, z],
    axis = side > 0 ? "x" : "-x";
  const paint = driven ? p.driverPaint : "gear";
  t.add(
    id,
    driven ? "DrivingWheel" : "PilotWheel",
    at,
    ["steel", "chrome", paint, "frame", "gunmetal"],
    (m) => {
      const n = driven
        ? m.level === 0
          ? 32
          : m.level === 1
            ? 20
            : 12
        : m.level === 0
          ? 18
          : m.level === 1
            ? 12
            : 8;
      if (m.level === 2) {
        turn(m, at, axis, n, [-0.074, r], ["steel", 0.074, r], [paint, 0.074, 0]);
        return;
      }
      // The polished running edge and the raised painted insert share a
      // welded shoulder. The hub is a separate turning on the same wheel.
      turn(
        m,
        at,
        axis,
        n,
        [-0.074, r * 0.805],
        ["frame", -0.074, r],
        ["steel", 0.067, r],
        ["chrome", 0.077, r * 0.946],
        [paint, 0.077, r * 0.811],
        ["gunmetal", -0.074, r * 0.805],
      );
      turn(
        m,
        at,
        axis,
        Math.floor(n * 0.625),
        [-0.055, r * 0.184],
        [paint, 0.084, r * 0.184],
        ["steel", 0.093, r * 0.116],
        ["gunmetal", 0.093, 0],
      );
    },
  );
  t.proxy(id, at, [0.148, r * 2, r * 2]);
  t.port(id, "railContact", [x, 0, z]);
  const count = driven ? p.driverSpokes : 8;
  for (let j = 0; j < count; j++) {
    const a = phase + (j * 2 * Math.PI) / count;
    /** @param u - Distance from shaft as fraction of radius. @param v - Lateral
     * offset from spoke centre. @param d - Face offset from tread centre.
     * @returns Point on the tapered forging in the wheel plane. */
    function point(u: number, v: number, d: number): V {
      return [
        x + side * d,
        r + r * (u * Math.sin(a) + v * Math.cos(a)),
        z + r * (u * Math.cos(a) - v * Math.sin(a)),
      ];
    }
    t.add(
      id + ".spoke" + serial(j),
      "WheelSpoke",
      point(0.5, 0, 0),
      [paint],
      (m) => {
        // A wide root unloads into the boss. Preserve the silhouette of
        // every spoke at middle level with just its two principal faces.
        for (const s of signs) {
          const q = 0.036 * s;
          m.face(
            paint,
            [side * s, 0, 0],
            point(0.16, -0.054, q),
            point(0.16, 0.054, q),
            point(0.827, 0.027, q),
            point(0.827, -0.027, q),
          );
          if (!m.level)
            m.face(
              paint,
              [0, s * Math.cos(a), -s * Math.sin(a)],
              point(0.16, s * 0.054, q),
              point(0.16, s * 0.054, -q),
              point(0.827, s * 0.027, -q),
              point(0.827, s * 0.027, q),
            );
        }
      },
      1,
    );
  }
  if (!driven) return;
  // A cast segment opposite the crank, drawn as an annular sector. Shifting
  // phase rotates the counterweight, crank and spokes by the same angle.
  const sector = (u: number, a: number): V => [
    x + side * 0.064,
    r - r * u * Math.sin(phase + a),
    z - r * u * Math.cos(phase + a),
  ];
  t.add(
    id + ".weight",
    "Counterweight",
    sector(0.7, 0),
    [paint],
    (m) => {
      const n = m.level ? 4 : 9;
      for (let j = 0; j < n; j++) {
        const a = -0.691 + (1.382 * j) / n,
          b = -0.691 + (1.382 * (j + 1)) / n;
        m.face(
          paint,
          [side, 0, 0],
          sector(0.545, a),
          sector(0.82, a),
          sector(0.82, b),
          sector(0.545, b),
        );
      }
    },
    1,
  );
}

/** @param t - Mutable car. @param id - Axle address. @param z - Station.
 * @param r - Rolling radius. @param driven - Include crankshafts and weights.
 * @param angle - Right-hand crank phase. The left advances a quarter turn. */
function axle(t: Car, id: string, z: number, r: number, driven: boolean, angle: number) {
  const a = t.p.gauge * 0.5;
  t.add(id, "Axle", [0, r, z], ["frame", "gear"], (m) => {
    // The bottom of the longitudinal girder is 441 mm above rail level.
    // A low axle needs a bearing block projecting down from that girder.
    if (r < 0.489) m.box("gear", [0, (r + 0.533) / 2, z], [a * 1.29, 0.533 - r, 0.191]);
    m.rod("frame", [-a, r, z], [a, r, z], 0.078, m.level ? 5 : 8, false);
  });
  for (const s of signs)
    wheel(t, id + sideName(s), s, z, r, driven, angle + (s < 0 ? Math.PI / 2 : 0));
}

/** @param t - Mutable car. @param side - Signed X. @param r - Crank wheel radius.
 * @param first - First axle station measured from rear. @param step - Pitch.
 * @param phase - Side-specific angle in radians. @param cylinder - Casting front.
 * One crank displacement drives every pin on this side. Solving the slider
 * position from a fixed link length prevents a detached rod at either dead
 * centre. The outer connecting rod clears the common inner coupling rod. */
function motion(
  t: Car,
  side: number,
  r: number,
  first: number,
  step: number,
  phase: number,
  cylinder: number,
) {
  const { p } = t,
    key = "frame" + sideName(side) + "Cylinder";
  const x = p.gauge * 0.5,
    mainX = side * (x + 0.254),
    linkX = side * (x + 0.143);
  const throwR = r * 0.373,
    dy = throwR * Math.sin(phase),
    dz = throwR * Math.cos(phase);
  const last = first + step * (p.driverCount - 1),
    drive = last - step;
  const pin: V = [mainX, r + dy, drive + dz];
  // Keep the slide at least one full throw behind the cylinder. The
  // triangle under the radical cannot collapse: drive is one axle pitch
  // behind the leading driver, with an additional boiler nose allowance.
  const rodLength = cylinder - 0.969 - throwR - drive;
  const headZ = pin[2] + Math.sqrt(rodLength ** 2 - dy ** 2);
  const head: V = [mainX, r, headZ];
  const casting: V = [mainX, r, cylinder - 0.38];
  const rad = Math.min(0.278, r * 0.55);
  t.add(key, "Cylinder", casting, ["gunmetal", "gear", "steel", p.boilerTrim], (m) => {
    const n = m.level === 0 ? 18 : m.level === 1 ? 10 : 6;
    turn(
      m,
      casting,
      "z",
      n,
      [-0.378, 0],
      ["steel", -0.378, rad],
      ["gunmetal", 0.378, rad],
      ["gear", 0.378, 0],
    );
    if (!m.level)
      for (const u of [-0.316, 0.316])
        turn(m, casting, "z", n, [u - 0.026, rad * 1.043], [p.boilerTrim, u + 0.026, rad * 1.043]);
    m.box("gear", [mainX - side * 0.236, r + 0.087, cylinder - 0.38], [0.51, rad * 1.32, 0.56]);
  });
  const a: V = [linkX, r + dy, first + dz],
    b: V = [linkX, r + dy, last + dz];
  t.add(key + ".coupling", "CouplingRod", middle(a, b), ["steel", p.driverPaint], (m) => {
    m.beam("steel", a, b, 0.069, 0.115);
    if (!m.level)
      m.box(
        p.driverPaint,
        [linkX + side * 0.036, a[1], (a[2] + b[2]) / 2],
        [0.01, 0.036, b[2] - a[2]],
      );
  });
  for (let j = 0; j < p.driverCount; j++) {
    const at: V = [side * x, r + dy, first + step * j + dz];
    const reach = j === p.driverCount - 2 ? 0.306 : 0.191;
    t.add(
      "frame.driver" + serial(j) + sideName(side) + ".pin",
      "CrankPin",
      at,
      ["steel", "gear"],
      (m) => {
        turn(
          m,
          at,
          side > 0 ? "x" : "-x",
          m.level ? 6 : 12,
          [0.022, 0.081],
          ["steel", reach, 0.081],
          ["gear", reach, 0],
        );
      },
      1,
    );
  }
  t.add(key + ".rod", "ConnectingRod", middle(pin, head), ["chrome"], (m) => {
    m.beam("chrome", pin, head, 0.061, 0.089);
  });
  t.box(key + ".slide", "Crosshead", "steel", head, [0.135, 0.144, 0.202]);
  bar(t, key + ".piston", "PistonRod", "chrome", head, [mainX, r, cylinder - 0.746], 0.043, 2);
  if (!p.valveGear) return;
  // The valve chest above the piston and its combination lever sit in a
  // third plane, outside both the rod and the rotating crank bosses.
  const leverX = mainX + side * 0.068;
  const chest: V = [mainX, r + rad * 1.16, cylinder - 0.38];
  t.box(key + ".chest", "ValveGear", "gear", chest, [0.298, 0.172, 0.589], 1);
  const top: V = [leverX, chest[1], headZ - 0.076],
    ecc: V = [leverX, pin[1] - 0.068, pin[2] - 0.076];
  bar(t, key + ".lever", "ValveGear", "steel", head, top, 0.032);
  bar(t, key + ".eccentric", "ValveGear", "gear", pin, ecc, 0.039);
  bar(t, key + ".return", "ValveGear", "steel", ecc, top, 0.028);
  bar(t, key + ".spindle", "ValveGear", "chrome", top, [leverX, chest[1], chest[2]], 0.026);
}

/** @param t - Steam locomotive. @param cabLength - Occupied rear run.
 * @returns The independent boiler and cylinder datums.
 * The steam frame replaces a conventional wide underfloor box. Only the
 * narrow backbone traverses the wheel spaces. Reserve the leading truck
 * and rear cab first, then distribute a bounded number of driving axles. */
export function runningGear(t: Car, cabLength: number): SteamFrame {
  const { d, p } = t,
    half = d.length * 0.5,
    rear = -half + 0.23 + cabLength;
  const front = half - 0.836,
    cylinder = front - 0.129;
  const pilotRun = Math.max(1.83, d.length * 0.142, p.leadingAxles * 0.977 + 0.214);
  const lo = rear + 0.128,
    hi = half - pilotRun;
  // The 34 mm side allowance is subtracted from each half-pitch,
  // guaranteeing a nonzero radial clearance at the highest axle count.
  const r = Math.min(
    0.6 + p.driverSize * 0.00456,
    ((hi - lo) * 0.5) / p.driverCount - 0.034,
    0.378 * d.height,
  );
  const span = hi - lo - 2 * r,
    step = Math.min(
      span / (p.driverCount - 1),
      Math.max(2.41 * r, (0.65 * span) / (p.driverCount - 1)),
    );
  const first = (hi + lo - step * (p.driverCount - 1)) / 2;
  const phase = (p.driverPhase * Math.PI) / 180;
  const board = Math.max(d.deck + 0.11, 2 * r + 0.173);
  const backbone: V = [0, (d.deck + 0.441) / 2, 0];
  t.box("frame", "LocomotiveFrame", "frame", backbone, [p.gauge * 0.68, d.deck - 0.441, d.length]);
  t.proxy("frame", backbone, [p.gauge * 0.68, d.deck - 0.441, d.length]);
  for (const s of signs) {
    t.box(
      "frame" + sideName(s) + "Beam",
      "LocomotiveFrame",
      "gear",
      [0, 0.86, s * (half - 0.116)],
      [d.width, 0.393, 0.232],
    );
    const x = s * d.width * 0.406;
    t.box(
      "frame" + sideName(s) + "Board",
      "RunningBoard",
      "frame",
      [x, board - 0.069, (rear + front) / 2],
      [d.width * 0.186, 0.138, front - rear],
    );
    t.box(
      "frame" + sideName(s) + "Edge",
      "RunningBoard",
      p.boilerTrim,
      [s * d.width * 0.498, board - 0.081, (rear + front) / 2],
      [0.024, 0.048, front - rear],
      1,
    );
  }
  t.box(
    "frame.floor",
    "CabFloor",
    "frame",
    [0, d.deck - 0.064, rear - cabLength * 0.5],
    [d.width, 0.128, cabLength],
  );
  t.box(
    "frame.saddle",
    "LocomotiveFrame",
    "gear",
    [0, (board + d.deck) / 2, (rear + front) / 2],
    [p.gauge * 0.68, board - d.deck + 0.053, front - rear],
  );
  // Tie the splash boards back to the saddle between wheels. The
  // upper face of a driver remains 35 mm clear of the running board.
  for (let j = 0; j < p.driverCount; j++) {
    axle(t, "frame.driver" + serial(j), first + j * step, r, true, phase);
    if (j)
      t.box(
        "frame.brace" + serial(j - 1),
        "Brace",
        "gear",
        [0, board - 0.083, first + (j - 0.5) * step],
        [d.width * 0.893, 0.091, 0.116],
        1,
      );
  }
  for (const s of signs) {
    const n = s > 0 ? p.leadingAxles : p.trailingAxles;
    const start = s > 0 ? hi : -half + 0.26;
    const run = s > 0 ? pilotRun - 0.285 : cabLength - 0.064;
    for (let j = 0; j < n; j++) {
      const rad = Math.min(0.448, (0.44 * run) / n, (d.deck - 0.183) * 0.5);
      axle(
        t,
        (s > 0 ? "frame.leading" : "frame.trailing") + serial(j),
        start + (run * (j + 0.5)) / n,
        rad,
        false,
        0,
      );
    }
    motion(t, s, r, first, step, phase + (s < 0 ? Math.PI / 2 : 0), cylinder);
  }
  return { board, rear, front, cylinder };
}
