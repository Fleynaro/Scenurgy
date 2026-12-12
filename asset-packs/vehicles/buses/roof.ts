import type { Bus, Paint, Pen, V } from "./mesh";

/** Physical roles in the roof equipment tree. The side builder owns the
 * supporting roof skin, including the rounded outer 90 mm on each side. */
export const roofTypes = [
  "RoofEquipment",
  "AirConditioner",
  "CondenserFan",
  "FanRotor",
  "FanGuard",
  "AirIntake",
  "RoofHatch",
  "HatchHandle",
  "HatchHinge",
  "RoofFairing",
  "BatteryTray",
  "BatteryPack",
  "SolarPanel",
  "SolarCell",
  "RoofRack",
  "RoofCrossbar",
  "RoofDome",
  "CollectorBase",
  "Insulator",
  "CollectorPole",
  "CollectorContact",
  "TensionSpring",
  "Antenna",
  "Beacon",
  "Lidar",
] as const;

/** One clear interval on a single rigid roof. All dimensions are metres,
 * prior to the uniform section scale and articulation transformation. */
interface Bay {
  /** Centre on the longitudinal axis. */ readonly z: number;
  /** Usable length without end clearance. */ readonly length: number;
  /** Full shelf width inside the gutter and optional fairings. */ readonly width: number;
}
/** @param m - Active detail writer. @param near - LOD0 samples.
 * @param mid - LOD1 samples. @param far - LOD2 samples.
 * @returns Chord count at the requested level only. */
function resolution(m: Pen, near: number, mid: number, far: number) {
  return m.level === 0 ? near : m.level === 1 ? mid : far;
}

/** @param m - Writer. @param paint - Finish on the formed housing.
 * @param base - Centre of its bottom face. @param width - Full X extent.
 * @param h - Vertical rise above the foot. @param length - Full Z extent.
 * @returns Nothing. Sweep a rounded plan around the four vertical edges.
 * The upper shoulder folds inward over the last 38% of the height. The
 * radius cannot consume a straight run even in the shortest allocation.
 * At far range a single low box preserves the mounting envelope. */
function casing(m: Pen, paint: Paint, base: V, width: number, h: number, length: number) {
  const [x, y, z] = base;
  if (m.level === 2) {
    m.box(paint, [x, y + h / 2, z], [width, h, length]);
    return;
  }
  const n = resolution(m, 4, 2, 1),
    radius = Math.min(width * 0.18, length * 0.18, 0.15);
  /** @param i - Perimeter corner sample. @param f - Normalized height.
   * @returns A point on the base, shoulder or inset lid perimeter. Each
   * quadrant includes both endpoints to leave an actual straight between. */
  function point(i: number, f: number): V {
    const k = i % (4 * (n + 1)),
      quad = Math.floor(k / (n + 1));
    const theta = ((quad + (k % (n + 1)) / n) * Math.PI) / 2;
    const r = radius * (f === 1 ? 0.47 : 1);
    const sx = quad === 0 || quad === 3 ? 1 : -1,
      sz = quad < 2 ? 1 : -1;
    return [
      x + sx * (width / 2 - radius) + Math.cos(theta) * r,
      y + h * f,
      z + sz * (length / 2 - radius) + Math.sin(theta) * r,
    ];
  }
  for (let i = 0; i < 4 * (n + 1); i++) {
    const a = point(i, 0),
      b = point(i + 1, 0),
      c = point(i + 1, 0.62),
      d = point(i, 0.62),
      e = point(i, 1),
      f = point(i + 1, 1);
    const out: V = [a[0] + b[0] - 2 * x, 0, a[2] + b[2] - 2 * z];
    m.face(paint, out, a, b, c, d);
    m.face(paint, [0, 1, 0], d, c, f, e);
    m.face(paint, [0, 1, 0], [x, y + h, z], e, f);
  }
}

/** @param b - Section assembly. @param id - Individual impeller address.
 * @param centre - Axis on the lid. @param radius - Fan outer radius.
 * @returns Nothing. The rotor has seven swept blades. Each tip trails its
 * root by 0.25 rad and stops short of the casing. Four guard wires span
 * chords of the circular rim. A far view retains the intake silhouette. */
function fan(b: Bus, id: string, centre: V, radius: number) {
  const [x, y, z] = centre;
  b.add(id, "CondenserFan", centre, ["gunmetal", "black"], (m) => {
    const n = resolution(m, 24, 12, 6);
    // The rim and wall share one angular origin. A generic rod could
    // rotate the lower hexagon half a facet away from the far cap.

    // A flush black disc and a thin steel annulus avoid a hidden lower cap.
    /** @param i - Perimeter index. @param f - Fraction of rim radius.
     * @param lift - Height above the seat. @returns A spoke station. */
    const point = (i: number, f: number, lift = 0.024): V => [
      x + radius * f * Math.cos((2 * Math.PI * i) / n),
      y + lift,
      z + radius * f * Math.sin((2 * Math.PI * i) / n),
    ];
    for (let i = 0; i < n; i++) {
      const l = point(i, 0.88),
        r = point(i + 1, 0.88);
      m.face(
        "gunmetal",
        [l[0] - x, 0, l[2] - z],
        point(i, 1, 0),
        point(i + 1, 1, 0),
        point(i + 1, 1),
        point(i, 1),
      );
      m.face("gunmetal", [0, 1, 0], l, r, point(i + 1, 1), point(i, 1));
      m.face("black", [0, 1, 0], [x, y + 0.024, z], l, r);
    }
  });
  b.add(
    id + ".rotor",
    "FanRotor",
    [x, y + 0.033, z],
    ["disc", "steel"],
    (m) => {
      const point = (a: number, f: number): V => [
        x + radius * f * Math.cos(a),
        y + 0.031,
        z + radius * f * Math.sin(a),
      ];
      for (let j = 0; j < 7; j++) {
        const a = (j * Math.PI * 2) / 7;
        m.face(
          "disc",
          [0, 1, 0],
          point(a, 0.13),
          point(a + 0.47, 0.13),
          point(a + 0.28, 0.831),
          point(a - 0.25, 0.831),
        );
      }
      m.rod("steel", [x, y + 0.026, z], [x, y + 0.042, z], radius * 0.18, resolution(m, 10, 6, 4));
    },
    1,
  );
  b.add(
    id + ".guard",
    "FanGuard",
    [x, y + 0.047, z],
    ["steel"],
    (m) => {
      // Pythagoras limits each wire to the rim. The guard shares a stable
      // owner while its parallel strands are batched into one surface range.
      for (const f of [-0.66, -0.22, 0.22, 0.66]) {
        const half = radius * Math.sqrt(0.97 ** 2 - f * f);
        m.beam(
          "steel",
          [x - half, y + 0.047, z + radius * f],
          [x + half, y + 0.047, z + radius * f],
          0.011,
          0.012,
        );
      }
    },
    0,
  );
}

/** @param b - Section assembly. @param id - Unit address.
 * @param bay - Free stock. @returns Nothing. Choose row count from the
 * actual aspect ratio. Bound the fan diameter independently by both pitches
 * so even four fans fit on the narrowest module without overlapping. */
function climate(b: Bus, id: string, bay: Bay) {
  const { z, width, length } = bay,
    y = b.d.height,
    h = b.p.moduleHeight;
  b.add(id, "AirConditioner", [0, y, z], ["roof"], (m) => {
    casing(m, "roof", [0, y, z], width, h, length);
  });
  b.proxy(id, [0, y + h / 2, z], [width, h, length]);
  const count = b.p.fanCount;
  const cols = Math.min(count, Math.max(1, Math.round(Math.sqrt((width * count) / length))));
  const rows = Math.ceil(count / cols),
    pitch = (width * 0.78) / cols,
    step = (length * 0.8) / rows;
  // Keep a ten percent margin inside each rectangular fan cell for the
  // raised shroud and a service gap between neighbouring rotors.
  const radius = Math.min(0.344, 0.44 * Math.min(pitch, step));
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols),
      last = Math.min(cols, count - row * cols);
    const x = ((i % cols) - (last - 1) / 2) * pitch;
    fan(b, id + ".fan" + String(i), [x, y + h, z + (row - (rows - 1) / 2) * step], radius);
  }
  for (const s of [-1, 1]) {
    const at: V = [(s * width) / 2, y + 0.335 * h, z];
    b.add(
      id + (s < 0 ? ".left" : ".right"),
      "AirIntake",
      at,
      ["black", "steel"],
      (m) => {
        m.box("black", at, [0.012, h * 0.41, length * 0.59]);
        if (!m.level)
          for (const offset of [-1, 0, 1])
            m.box(
              "steel",
              [s * (width / 2 + 0.007), at[1] + offset * h * 0.116, z],
              [0.012, 0.011, length * 0.57],
            );
      },
      1,
    );
  }
}

/** @param b - Section assembly. @param id - Escape cover key.
 * @param bay - Clear interval outside the cooling and power modules.
 * @returns Nothing. Model a closed static emergency cover with its own
 * rubber seating and hinges. The underlying ceiling remains solid. */
function hatch(b: Bus, id: string, bay: Bay) {
  const width = Math.min(0.86, bay.width * 0.91),
    length = Math.min(0.76, bay.length);
  const y = b.d.height,
    z = bay.z;
  b.add(id, "RoofHatch", [0, y, z], ["rubber", "roof"], (m) => {
    casing(m, "rubber", [0, y, z], width, 0.026, length);
    casing(m, "roof", [0, y + 0.026, z], width * 0.93, 0.066, length * 0.91);
  });
  for (const side of [-1, 1])
    b.box(
      id + (side < 0 ? ".left" : ".right"),
      "HatchHinge",
      "steel",
      [side * width * 0.32, y + 0.063, z + length * 0.413],
      [0.086, 0.067, 0.071],
      1,
    );
  b.box(
    id + ".pull",
    "HatchHandle",
    "rail",
    [0, y + 0.104, z - length * 0.24],
    [0.217, 0.033, 0.042],
    1,
  );
}

/** @param b - Last section. @param id - Collector mounting frame.
 * @param bay - Clear interval at the trailing edge.
 * @returns Nothing. Both pole lengths are measured along the shaft.
 * Positive elevation turns the rearward (-Z) direction upwards. Maximum
 * pole rise is 6.2 sin 42° ≈ 4.15 m. The contact fits the 6.4 m rear
 * allowance because its toe projects only 0.135 m beyond the tip. */
function collectors(b: Bus, id: string, bay: Bay) {
  const y = b.d.height,
    z = bay.z,
    w = Math.min(1.09, bay.width * 0.92);
  const theta = (b.p.poleAngle * Math.PI) / 180;
  // The tips splay out by 119 mm each. Subtract that transverse offset
  // in quadrature from the PLAN projection so both the physical shaft
  // length and requested elevation remain exact. The shortest projection
  // is 3 cos 42° > 2 m, well clear of the square-root singularity.
  const splay = 0.119;
  const rise = Math.sin(theta) * b.p.poleLength,
    run = -Math.sqrt((Math.cos(theta) * b.p.poleLength) ** 2 - splay ** 2);
  b.add(id, "CollectorBase", [0, y, z], ["steel"], (m) => {
    casing(m, "steel", [0, y, z], w, 0.099, bay.length);
  });
  for (const s of [-1, 1]) {
    const x = s * w * 0.29,
      key = id + (s < 0 ? ".left" : ".right");
    const foot: V = [x, y + 0.278, z],
      tip: V = [x + s * splay, foot[1] + rise, z + run];
    b.add(key, "CollectorPole", foot, ["gunmetal", "rail"], (m) => {
      // The insulating sleeve ends 32% up the shaft. Keeping the same axis
      // for both segments prevents a kink as elevation changes.
      const split: V = [x + s * splay * 0.32, foot[1] + 0.32 * rise, z + 0.32 * run];
      const n = resolution(m, 12, 7, 4);
      m.rod("rail", foot, split, 0.041, n);
      m.rod("gunmetal", split, tip, 0.028, n);
    });
    b.add(key + ".foot", "Insulator", [x, y + 0.18, z], ["black", "trim"], (m) => {
      m.rod("black", [x, y + 0.091, z], foot, 0.067, resolution(m, 12, 8, 4));
      m.rod("trim", [x, y + 0.184, z], [x, y + 0.213, z], 0.103, resolution(m, 14, 8, 4));
      if (!m.level)
        for (const level of [0.132, 0.237])
          m.rod("trim", [x, y + level, z], [x, y + level + 0.02, z], 0.103, 14);
    });
    b.add(key + ".shoe", "CollectorContact", tip, ["steel", "black"], (m) => {
      m.box("steel", tip, [0.074, 0.082, 0.256]);
      m.box("black", [tip[0], tip[1] + 0.047, tip[2]], [0.054, 0.027, 0.27]);
    });
    const spring: V = [x, y + 0.095, z + bay.length * 0.32];
    b.add(
      key + ".spring",
      "TensionSpring",
      spring,
      ["steel"],
      (m) => {
        // A spring-loaded strut supports the shaft 6% along its length.
        // The outer sleeve covers its first two thirds. Three collars at
        // equal pitch read as individual coils from the near camera.
        const piston = (f: number): V => [
          x + s * splay * 0.06 * f,
          spring[1] + f * (foot[1] + 0.06 * rise - spring[1]),
          spring[2] + f * (z + 0.06 * run - spring[2]),
        ];
        m.rod("steel", spring, piston(0.66), 0.032, 8);
        m.rod("steel", piston(0.66), piston(1), 0.018, 6);
        if (!m.level)
          for (const i of [0.16, 0.33, 0.5]) m.rod("steel", piston(i), piston(i + 0.067), 0.043, 8);
      },
      1,
    );
  }
}

/** @param b - Rigid section. @param id - Shared tray key.
 * @param bay - Stock reserved independently of roof ventilation.
 * @returns Nothing. A roof power pack sits on an insulating tray. Fit
 * cassettes in two columns for large counts rather than producing a stack
 * with ever thinner longitudinal slices. */
function batteries(b: Bus, id: string, bay: Bay) {
  const y = b.d.height,
    { z, width, length } = bay;
  const h = b.p.moduleHeight,
    count = b.p.batteryPacks;
  const cols = count > 3 ? 2 : 1,
    rows = Math.ceil(count / cols);
  const pitch = (length * 0.924) / rows,
    cell = (width * 0.921) / cols;
  b.add(id, "BatteryTray", [0, y, z], ["gunmetal"], (m) => {
    casing(m, "gunmetal", [0, y, z], width, 0.076, length);
  });
  b.proxy(id, [0, y + (h + 0.076) / 2, z], [width, h + 0.076, length]);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols),
      x = ((i % cols) - (Math.min(cols, count - row * cols) - 1) / 2) * cell;
    const station = z + pitch * (row - (rows - 1) / 2);
    const key = id + ".cell" + String(i);
    b.add(key, "BatteryPack", [x, y + 0.076, station], ["roof", "accent"], (m) => {
      casing(m, "roof", [x, y + 0.076, station], cell * 0.956, h, pitch * 0.935);
      m.box("accent", [x, y + 0.076 + h, station], [0.055, 0.014, pitch * 0.78]);
    });
  }
}

/** @param b - Unit owner. @param id - Rack address.
 * @param bay - Maximum working interval. @returns Nothing. Span an open
 * luggage deck between raised socket rails. Rack bars include the front and
 * rear stations. A minimum three bars permits a denominator of count − 1. */
function rack(b: Bus, id: string, bay: Bay) {
  const y = b.d.height,
    z = bay.z,
    x = bay.width * 0.465,
    run = bay.length * 0.45;
  const h = b.p.moduleHeight;
  b.add(id, "RoofRack", [0, y, z], ["gunmetal", "steel"], (m) => {
    for (const s of [-1, 1]) {
      m.box("gunmetal", [s * x, y + 0.041, z], [0.052, 0.082, 2 * run + 0.05]);
      m.beam("steel", [s * x, y + h, z - run], [s * x, y + h, z + run], 0.041, 0.044);
      for (const i of [-1, 0, 1])
        m.box("steel", [s * x, y + h / 2, z + i * run], [0.038, h, 0.037]);
    }
  });
  for (let i = 0; i < b.p.rackBars; i++) {
    const station = z + run * ((2 * i) / (b.p.rackBars - 1) - 1);
    b.box(
      id + ".bar" + String(i),
      "RoofCrossbar",
      "steel",
      [0, y + 0.096, station],
      [2 * x, 0.031, 0.043],
      i % 2 ? 1 : 2,
    );
  }
}

/** @param b - Section owner. @param id - Panel assembly.
 * @param bay - Available mounting footprint. @returns Nothing. A bed of
 * dark coated modules with metallic grid contacts. Rows follow the usable
 * length, so the pitch keeps approximately the same scale across sections. */
function solar(b: Bus, id: string, bay: Bay) {
  const { z, width, length } = bay,
    y = b.d.height;
  const rows = Math.max(2, Math.ceil(length / 0.54));
  const columns = Math.max(2, Math.round(width / 0.4));
  const pitch = (length * 0.938) / rows,
    span = (width * 0.961) / columns;
  b.add(id, "SolarPanel", [0, y, z], ["steel", "display"], (m) => {
    m.box("steel", [0, y + 0.034, z], [width, 0.068, length]);
    m.box("display", [0, y + 0.071, z], [width * 0.968, 0.011, length * 0.965]);
  });
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const x = span * (i - (columns - 1) / 2),
        station = z + pitch * (j - (rows - 1) / 2);
      const at: V = [x, y + 0.081, station];
      b.add(
        id + ".cell" + String(i) + "x" + String(j),
        "SolarCell",
        at,
        ["gunmetal", "steel"],
        (m) => {
          m.box("gunmetal", at, [span * 0.956, 0.01, pitch * 0.947]);
          if (!m.level)
            for (const side of [-1, 1])
              m.box(
                "steel",
                [x + side * span * 0.18, y + 0.086, station],
                [0.006, 0.002, pitch * 0.88],
              );
        },
        1,
      );
    }
}

/** @param b - Section assembly. @param key - Radome key.
 * @param bay - Clear projection. @returns Nothing. An ellipsoidal
 * upper hemisphere samples latitude up to the last ring. A triangular fan
 * meets the axial pole, eliminating coincident vertices on that ring. */
function dome(b: Bus, key: string, bay: Bay) {
  const { z, width, length } = bay,
    y = b.d.height;
  b.add(key, "RoofDome", [0, y, z], ["black", "roof"], (m) => {
    const n = resolution(m, 24, 12, 8),
      k = resolution(m, 6, 3, 2);
    const r = Math.min(width, length) * 0.45;
    m.rod("black", [0, y, z], [0, y + 0.045, z], r * 1.03, n, false);
    const point = (i: number, j: number): V => {
      const q = (2 * Math.PI * i) / n,
        t = (Math.PI * j) / (2 * k);
      return [
        r * Math.cos(q) * Math.cos(t),
        y + 0.045 + b.p.moduleHeight * Math.sin(t),
        z + r * Math.sin(q) * Math.cos(t),
      ];
    };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < k - 1; j++)
        m.face(
          "roof",
          [0, 1, 0],
          point(i, j),
          point(i + 1, j),
          point(i + 1, j + 1),
          point(i, j + 1),
        );
      m.face("roof", [0, 1, 0], point(i, k - 1), point(i + 1, k - 1), [
        0,
        y + 0.045 + b.p.moduleHeight,
        z,
      ]);
    }
  });
}

/** @param b - Leading section. @param z - Dedicated front mounting centre.
 * @returns Nothing. The shallow blade, whip, optical puck or amber beacon
 * occupies a separate mounting pad ahead of all roof plant. */
function aerial(b: Bus, z: number) {
  const mode = b.p.antenna;
  if (mode === "none") return;
  const y = b.d.height,
    at: V = [0, y, z];
  const type = mode === "lidar" ? "Lidar" : mode === "beacon" ? "Beacon" : "Antenna";
  const lens: Paint = mode === "beacon" ? "amber" : mode === "lidar" ? "display" : "black";
  b.add(
    "plant.aerial",
    type,
    at,
    mode === "lidar" ? ["black", lens, "steel"] : [lens, "steel"],
    (m) => {
      const n = resolution(m, 20, 12, 6);
      m.rod("steel", at, [0, y + 0.035, z], 0.111, n);
      if (mode === "whip") {
        m.rod("black", [0, y + 0.033, z], [0, y + 0.635, z - 0.113], 0.009, 6);
      } else if (mode === "fin") {
        m.beam("black", [0, y + 0.032, z + 0.055], [0, y + 0.161, z - 0.091], 0.047, 0.085);
      } else {
        m.rod(lens, [0, y + 0.035, z], [0, y + 0.161, z], 0.095, n);
        if (mode === "lidar") m.rod("black", [0, y + 0.161, z], [0, y + 0.195, z], 0.099, n);
      }
    },
    1,
  );
}

/** @param b - Section owner. @param x - Signed centre of an edge rail.
 * @param id - Fairing owner. @returns Nothing. Bring both ends of the
 * raised screen down towards the roof over 12% of the available run.
 * Keep a small positive nose height so no end quad collapses. */
function fairing(b: Bus, x: number, id: string) {
  const y = b.d.height,
    front = b.d.front - 0.092,
    rear = b.d.back + 0.092,
    mid = (front + rear) / 2;
  // Full-height screens clear the standard 76 mm battery foot and
  // its 7 mm strap, with another 10 mm allowance for assembly.
  const h = b.p.moduleHeight + 0.093;
  b.add(id, "RoofFairing", [x, y, mid], ["body", "roof"], (m) => {
    const edge = (i: number, s: number, top: boolean): V => {
      const u = i === 0 ? 0 : i === 1 ? 0.12 : i === 2 ? 0.88 : 1;
      return [
        x + s * 0.027,
        y + (top ? h * (i === 0 || i === 3 ? 0.124 : 1) : 0),
        front + u * (rear - front),
      ];
    };
    for (let i = 0; i < 3; i++) {
      m.face(
        "roof",
        [0, 1, 0],
        edge(i, -1, true),
        edge(i, 1, true),
        edge(i + 1, 1, true),
        edge(i + 1, -1, true),
      );
      for (const side of [-1, 1])
        m.face(
          "body",
          [side, 0, 0],
          edge(i, side, false),
          edge(i, side, true),
          edge(i + 1, side, true),
          edge(i + 1, side, false),
        );
    }
    for (const i of [0, 3])
      m.face(
        "body",
        [0, 0, i ? -1 : 1],
        edge(i, -1, false),
        edge(i, 1, false),
        edge(i, 1, true),
        edge(i, -1, true),
      );
  });
}

/** @param b - Single section in assembly order.
 * @returns Nothing. Allocate independent roof equipment inside the flat
 * skin only. User count controls are requested maxima per section. Reserve
 * a 170 mm end margin and, on the lead, a separate aerial socket. Fit a
 * cooling unit per roughly 3.1 m and a hatch per 2.4 m, keeping at least
 * one when requested. Shared compression keeps long equipment and short
 * hatch bays disjoint. No module bridges an articulation. Only the free
 * trailing section may carry rearward-sloping overhead collectors. */
export function roof(b: Bus): void {
  const { p, d } = b;
  const antenna = !d.index && p.antenna !== "none";
  const gear = p.roofGear === "collectors" && !d.last ? "none" : p.roofGear;
  if (!antenna && !p.roofFairing && !p.hatches && !p.hvac && gear === "none") return;
  const start = d.front - 0.17 - (antenna ? 0.354 : 0),
    end = d.back + 0.17,
    span = start - end;
  // A side screen at an inset of 143 mm with 27 mm half-thickness
  // leaves 38.5 mm for air intake lips. Without it leave 131.5 mm
  // per side for the 90 mm roof roll and the same vent allowance.
  const width = Math.min(
    (d.width * p.equipmentWidth) / 100,
    d.width - (p.roofFairing ? 0.417 : 0.263),
  );
  b.add("plant", "RoofEquipment", [0, d.height, (start + end) / 2], [], () => {}, -1);
  if (antenna) aerial(b, d.front - 0.288);
  if (p.roofFairing)
    for (const s of [-1, 1])
      fairing(b, s * (d.width / 2 - 0.143), s < 0 ? "plant.left" : "plant.right");
  const cool = Math.min(p.hvac, Math.max(1, Math.floor(span / 3.1)));
  const covers = Math.min(p.hatches, Math.max(1, Math.floor(span / 2.4)));
  // A collector pair needs an uninterrupted rearward sweep, especially
  // at the minimum elevation of three degrees. Reserve a dedicated 1.14 m
  // pivot bay first, with all roof apertures and condensers ahead of it.
  // Measure the preferred 4.4 m setback from the actual rear face including
  // the rounded tail. The usual 5.4 m pole then overhangs by about 0.7 m
  // at 19°. A short roof moves the pivot aft just enough for a compressed
  // condenser (1.18 m pitch) and hatch (0.53 m pitch) per requested bay.
  const plantDemand = cool * 2.04 + covers * 0.91;
  let available = span;
  if (gear === "collectors") {
    const pivotPitch = 1.14;
    const forward = Math.min(plantDemand * 0.58, span - pivotPitch);
    const centre = Math.max(
      end + pivotPitch / 2,
      Math.min(4.4 - d.length, start - forward - pivotPitch / 2),
    );
    collectors(b, "plant.collectors", { width, z: centre, length: pivotPitch * 0.92 });
    available = start - centre - pivotPitch / 2;
  }
  // Target lengths describe allocation priorities, not minimum vehicle
  // lengths. When roof space is abundant let the gaps absorb surplus with
  // a small edge margin. In a short body compress all pitches uniformly.
  const extra =
    gear === "none" || gear === "collectors"
      ? 0
      : gear === "dome"
        ? 1.42
        : Math.min(4.65, 0.58 * span);
  const demand = plantDemand + extra;
  if (!demand) return;
  const count = cool + covers + (extra ? 1 : 0);
  const fit = Math.min(1, available / demand),
    gap = (available - fit * demand) / (count + 1);
  let cursor = start - gap;
  /** @param weight - Nominal pitch including service margin (m).
   * @returns Next bay, with 8% of the pitch reserved for fitting clearance. */
  function take(weight: number): Bay {
    const pitch = weight * fit,
      z = cursor - pitch / 2;
    cursor -= pitch + gap;
    return { z, width, length: pitch * 0.92 };
  }
  for (let i = 0; i < Math.max(cool, covers); i++) {
    if (i < covers) hatch(b, "plant.hatch" + String(i), take(0.91));
    if (i < cool) climate(b, "plant.ac" + String(i), take(2.04));
  }
  if (gear !== "none" && gear !== "collectors") {
    const draw = { battery: batteries, rack, solar, dome }[gear];
    draw(b, "plant." + gear, take(extra));
  }
}
