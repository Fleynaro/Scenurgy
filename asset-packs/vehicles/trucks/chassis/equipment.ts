import type { Truck, Paint, V } from "../mesh";
import { railBottom, railX } from "./running-gear";

/** A free Z interval after subtracting axles, cab, couplings and end plates.
 * Front has a greater (usually less negative) local coordinate than rear. */
interface Bay {
  /** Forward bound in unit metres. */ readonly front: number;
  /** Back bound in unit metres. */ readonly rear: number;
}

/** @param t - Resolved unit. @returns Longest equipment bay or no bay.
 * Subtract keep-outs by sweeping towards -Z. Overlapping exclusions merely
 * move the cursor farther back. This also handles a lifted intermediate axle.
 * A 340 mm minimum accepts a compact locker with a 20 mm end gap at each end. */
function space(t: Truck): Bay | undefined {
  const { d } = t;
  let cursor = d.index ? -d.overlap - 0.18 : -d.cabLength - 0.18;
  // A 130 mm margin leaves 62 mm behind a full wing for a hose or mount.
  const radius = d.radius + 0.13;
  const blocked = d.axles.map((a) => ({ front: a.z + radius, rear: a.z - radius }));
  if (d.legZ !== undefined) blocked.push({ front: d.legZ + 0.19, rear: d.legZ - 0.19 });
  blocked.push({ front: -d.length + 0.3, rear: -d.length });
  let best: Bay | undefined,
    length = 0.34;
  for (const interval of blocked.sort((a, b) => b.front - a.front)) {
    const free = cursor - interval.front;
    if (free > length) {
      best = { front: cursor, rear: interval.front };
      length = free;
    }
    cursor = Math.min(cursor, interval.rear);
  }
  return best;
}

/** @param t - Parent plan. @param id - Cabinet identity. @param s - X sign.
 * @param at - Box centre in metres. @param size - Width, height and length.
 * @param battery - A ventilated battery cover or a lockable tool drawer.
 * @returns Nothing. The front plate is seated against the longitudinal bay
 * wall. Individual lock strikes and the lid remain selectable under the box. */
function locker(t: Truck, id: string, s: number, at: V, size: V, battery: boolean): void {
  const [x, y, z] = at,
    [w, h, l] = size;
  const face = x + (s * w) / 2;
  t.add(id, battery ? "BatteryBox" : "ToolBox", at, ["gunmetal", "frame"], (m) => {
    m.box("gunmetal", at, size);
    // Cantilevered carrier runs to the rail even with a narrow cabinet.
    m.beam("frame", [s * railX(t), railBottom(t) + 0.025, z], [x, y + 0.32 * h, z], 0.14, 0.072);
  });
  const lid = id + ".lid";
  const front: V = [face + s * 0.009, y, z];
  t.add(
    lid,
    "LockerDoor",
    front,
    ["steel", "plastic", "void"],
    (m) => {
      m.box(battery ? "plastic" : "steel", front, [0.018, 0.91 * h, 0.945 * l]);
      if (!m.level && battery) {
        // Inset dark slots describe the grille, without pretending the cover
        // is optically transparent through to the chassis.
        for (let i = -2; i <= 2; i++)
          m.box(
            "void",
            [face + s * 0.02, y - 0.14 * h + i * 0.075 * h, z],
            [0.005, 0.031 * h, 0.72 * l],
          );
      }
    },
    1,
  );
  for (const k of [-1, 1]) {
    const centre: V = [face + s * 0.026, y + 0.265 * h, z + k * 0.295 * l];
    t.add(
      lid + (k > 0 ? ".front" : ".back"),
      "LockerLatch",
      centre,
      ["gunmetal", "chrome"],
      (m) => {
        m.box("gunmetal", centre, [0.02, 0.17 * h, 0.12 * l]);
        m.box(
          "chrome",
          [centre[0] + s * 0.012, centre[1], centre[2]],
          [0.017, 0.094 * h, 0.066 * l],
        );
      },
      0,
    );
  }
}

/** @param t - Fitted truck. @param id - Stable left/right key.
 * @param s - Outward sign. @param at - Tank centre. @param r - Half-height.
 * @param length - Full end-to-end length. @param square - Squared pressed
 * cross section or circular spun vessel. @returns Nothing. A superellipse
 * gives both profiles the same closed surface, cap and strap construction. */
function tank(
  t: Truck,
  id: string,
  s: number,
  at: V,
  r: number,
  length: number,
  square: boolean,
): void {
  const { p } = t;
  const [x, y, z] = at;
  const finish: Paint = (
    { alloy: "steel", polished: "chrome", black: "gunmetal", painted: "cab" } as const
  )[p.fuelFinish];
  // Circle n=2 or a rounded rectangular n=5 Lp ball. Use the signed 2/n
  // power so cos^2 + sin^2 = 1 still holds for |x|^n + |y|^n. Pin exact
  // cardinal samples to zero before exponentiation to close the end seam.
  const shape = (value: number) =>
    Math.abs(value) < 1e-10 ? 0 : square ? Math.sign(value) * Math.abs(value) ** 0.4 : value;
  const vertex = (angle: number, rad: number, depth: number): V => [
    x + rad * shape(Math.cos(angle)),
    y + rad * shape(Math.sin(angle)),
    z + depth,
  ];
  const normal = (v: V): V => {
    // Gradient of the same implicit section. This lets a steel surface
    // highlight move smoothly even over a coarsely sampled rounded corner.
    const dx = (v[0] - x) / r,
      dy = (v[1] - y) / r;
    return square ? [dx * Math.abs(dx) ** 3, dy * Math.abs(dy) ** 3, 0] : [dx, dy, 0];
  };
  const end = length / 2;
  const shoulder = Math.min(0.1 * r, 0.08 * length);
  t.add(id, "FuelTank", at, [finish], (m) => {
    const n = m.level === 0 ? 24 : m.level === 1 ? 12 : 8;
    const body = m.level === 2 ? end : end - shoulder;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n,
        b = (2 * Math.PI * (i + 1)) / n;
      const out = normal(vertex((a + b) / 2, r, 0));
      m.face(
        finish,
        out,
        vertex(a, r, -body),
        vertex(a, r, body),
        vertex(b, r, body),
        vertex(b, r, -body),
        normal,
      );
      for (const sign of [-1, 1]) {
        const cap = m.level === 2 ? r : 0.9 * r;
        const h = vertex(a, cap, sign * end),
          k = vertex(b, cap, sign * end);
        if (m.level < 2)
          m.face(
            finish,
            [out[0], out[1], sign],
            h,
            k,
            vertex(b, r, sign * body),
            vertex(a, r, sign * body),
          );
        m.face(finish, [0, 0, sign], [x, y, z + sign * end], h, k);
      }
    }
  });
  for (let i = 0; i < p.tankStraps; i++) {
    // Reserve the outer 16% of length for pressed caps and the fill neck.
    // Width shrinks on short tanks to keep four straps physically separate.
    const depth = length * 0.68 * (i / (p.tankStraps - 1) - 0.5);
    const half = Math.min(0.026, 0.047 * length);
    const band: V = [x, y, z + depth];
    t.add(
      id + ".band" + String(i + 1),
      "TankStrap",
      band,
      ["gunmetal", "frame", "chrome"],
      (m) => {
        const n = m.level ? 12 : 24;
        for (let j = 0; j < n; j++) {
          const a = (2 * Math.PI * j) / n,
            b = (2 * Math.PI * (j + 1)) / n;
          const out = normal(vertex((a + b) / 2, r, depth));
          // Two raised edges keep a bright retaining band legible in shadow.
          const strip = (lo: number, hi: number, finish: Paint) => {
            const at = (angle: number, k: number) => vertex(angle, r + 0.005, depth + k * half);
            m.face(finish, out, at(a, lo), at(a, hi), at(b, hi), at(b, lo), normal);
          };
          if (!m.level) {
            strip(-1, -0.6, "gunmetal");
            strip(-0.6, 0.6, "chrome");
            strip(0.6, 1, "gunmetal");
          } else strip(-1, 1, "gunmetal");
        }
        m.beam(
          "frame",
          [s * railX(t), railBottom(t) + 0.023, band[2]],
          [x - s * 0.91 * r, y, band[2]],
          0.065,
          0.085,
        );
      },
      1,
    );
  }
  // The neck lies halfway between the final pair of bands and protrudes
  // only 38 mm beyond the envelope, below the floor reserved by the bay.
  const neck: V = [
    x + s * 0.29 * r,
    y + r - 0.056 * r,
    z + 0.34 * length * (1 - 1 / (p.tankStraps - 1)),
  ];
  t.add(
    id + ".cap",
    "FuelCap",
    neck,
    ["gunmetal", "chrome"],
    (m) => {
      const radius = Math.min(0.048, 0.19 * r, (0.131 * length) / (p.tankStraps - 1));
      const top: V = [neck[0], neck[1] + 0.028, neck[2]];
      m.rod("gunmetal", [neck[0], neck[1] - 0.025, neck[2]], top, radius, 10);
      m.rod("chrome", top, [neck[0], top[1] + 0.01, neck[2]], radius * 1.18, 10);
    },
    0,
  );
}

/** @param t - Unit. @param key - Side-specific ID. @param s - Sign of X.
 * @param bay - Longitudinal limits already clear of wheels. @param outside -
 * Outboard X magnitude with the guard allowance removed. @returns Nothing.
 * Allow one battery, an opposite service locker, fuel and an air pair.
 * Trailers carry tools and air but no propulsion tanks or starter battery. */
function fitSide(t: Truck, key: string, s: number, bay: Bay, outside: number): void {
  const { d, p } = t;
  const inside = railX(t) + 0.063;
  const height = d.deck - d.clearance - 0.088;
  const w = outside - inside;
  const y = d.clearance + height / 2;
  const length = bay.front - bay.rear;
  const battery = !d.index && s > 0 && p.batteryBox;
  const tools = s < 0 && p.toolBox;
  const fuel = !d.index && p.fuelTanks !== "none" && (s < 0 || p.fuelTanks === "both");
  // A minimum 300 mm is needed for a real enclosure. Reserve the opposite
  // end for fuel or the brake reservoirs. On compact primary units the tank
  // takes precedence over optional tools.
  const reserve = fuel ? 0.38 : p.airTanks && s > 0 ? 0.32 : 0;
  const box =
    (battery || tools) && length > reserve + 0.35 ? Math.min(0.84, length - reserve - 0.05) : 0;
  if (box) {
    const at: V = [s * ((inside + outside) / 2 - 0.021), y, bay.front - box / 2 - 0.015];
    locker(
      t,
      key + (battery ? "Battery" : "Tools"),
      s,
      at,
      [w - 0.042, height * 0.91, box],
      battery,
    );
  }
  const free = length - box - 0.05;
  if (fuel) {
    const l = (free * p.tankLength) / 100;
    const r = (0.5 * Math.min(w - 0.02, height, 0.77) * p.tankDiameter) / 100;
    const centre: V = [s * (outside - r - 0.009), y, bay.rear + free / 2 + 0.021];
    tank(t, key + "Fuel", s, centre, r, l, p.fuelTanks === "square");
  } else if (s > 0 && p.airTanks) {
    // Horizontal stacked air cylinders share one frame bracket. Limit length
    // in large trailer bays to leave the empty central span visually open.
    const length = Math.min(0.87, free);
    const r = Math.min(0.117, 0.215 * height, w * 0.39);
    for (const sign of [-1, 1]) {
      const at: V = [s * (outside - r - 0.022), y + sign * 1.1 * r, bay.rear + 0.018 + length / 2];
      t.add(
        key + (sign > 0 ? "TopAir" : "BottomAir"),
        "AirTank",
        at,
        ["steel", "gunmetal", "frame"],
        (m) => {
          const sample = (depth: number): V => [at[0], at[1], at[2] + depth * length];
          m.rod("gunmetal", sample(-0.5), sample(0.5), r, m.level ? 8 : 16);
          for (const k of [-0.31, 0.31]) {
            m.rod(
              "steel",
              sample(k - 0.026),
              sample(k + 0.026),
              r + 0.005,
              m.level ? 8 : 16,
              false,
            );
            m.beam(
              "frame",
              [s * railX(t), railBottom(t) + 0.022, sample(k)[2]],
              sample(k),
              0.045,
              0.037,
            );
          }
        },
        1,
      );
    }
  }
}

/** @param t - Unit. @param key - Side ID. @param s - Sign of X. @param bay -
 * Wheel-free interval. @returns Nothing. A side guard follows the outer
 * chassis line. The clear air between individual rails remains open. */
function guard(t: Truck, key: string, s: number, bay: Bay): void {
  const { p, d } = t;
  const mode = d.index ? p.trailerGuard : p.sideGuard;
  if (mode === "none") return;
  const l = bay.front - bay.rear,
    z = (bay.front + bay.rear) / 2;
  const x = s * (d.width / 2 - 0.042);
  const h = 0.84 * (d.deck - d.clearance),
    y = d.deck - 0.073 - h / 2;
  const at: V = [x, y, z];
  const id = key + "Guard";
  const skirt = mode === "skirt";
  t.add(id, "SideGuard", at, ["frame", "cab", "body", "accent"], (m) => {
    // Fold a pair of mounting straps around the ends of the equipment. A
    // long trailer requires more brackets, at a maximum pitch near 2 m.
    const count = Math.max(2, Math.ceil(l / 2) + 1);
    for (let i = 0; i < count; i++) {
      const station = z + (l - 0.09) * (i / (count - 1) - 0.5);
      const top: V = [x - s * 0.033, d.deck - 0.048, station];
      m.beam("frame", [s * railX(t), top[1], station], top, 0.042, 0.045);
      m.beam("frame", top, [top[0], y - 0.41 * h, station], 0.04, 0.043);
    }
    if (skirt) {
      // Folded lower edge and a narrow high-contrast rubbing strip.
      m.box(d.index ? "body" : "cab", at, [0.047, 0.94 * h, l]);
      m.box("accent", [x + s * 0.012, y - 0.45 * h, z], [0.054, 0.094 * h, l]);
    }
  });
  if (!skirt) {
    for (let i = 0; i < p.guardRails; i++) {
      const dy = p.guardRails === 1 ? 0 : 0.69 * h * (i / (p.guardRails - 1) - 0.5);
      t.box(
        id + ".row" + String(i + 1),
        "GuardRail",
        "steel",
        [x, y + dy, z],
        [0.04, Math.min(0.106, 0.22 * h), l],
      );
    }
  }
  if (p.sideMarkers) {
    const count = Math.ceil(l / 1.85);
    const dy = skirt || p.guardRails === 1 ? 0 : 0.345 * h;
    for (let i = 0; i < count; i++) {
      const at: V = [x + s * 0.031, y + dy, bay.rear + (l * (i + 0.5)) / count];
      t.add(
        id + ".amber" + String(i + 1),
        "SideMarker",
        at,
        ["amber", "black"],
        (m) => {
          m.box("black", at, [0.023, 0.07, 0.154]);
          m.box("amber", [at[0] + s * 0.015, at[1], at[2]], [0.015, 0.045, 0.126]);
        },
        1,
      );
    }
  }
}

/** @param t - Unit. @param bay - Principal open length. @returns Nothing.
 * A stored wheel lies horizontally, below the frame in a drop cradle. The
 * arm and the spare are omitted together if the shaft or lockers occupy it. */
function spare(t: Truck, bay: Bay): void {
  const { p, d } = t;
  if (!p.spareWheel) return;
  const r = d.radius,
    width = d.tyreWidth;
  // Only use space clear of the shaft line and side lockers, including a
  // 55 mm allowance for the carrier. Short bays keep their tools instead.
  const top = Math.min(railBottom(t) - 0.026, !d.index && p.driveshaft ? r - 0.082 : d.deck);
  if (top - width < d.clearance + 0.055 || r + 0.036 > railX(t)) return;
  if (bay.front - bay.rear < 2 * r + 0.08) return;
  const z = (bay.front + bay.rear) / 2;
  const id = "chassis.spare";
  const y = top - width / 2;
  t.add(
    id,
    "SpareWheel",
    [0, y, z],
    ["tyre", "rim"],
    (m) => {
      // A low-sided reserve carcass sits in its cradle. The steel hub cap
      // projects down through the retaining sling, clear of the ground.
      m.rod("tyre", [0, top - width, z], [0, top, z], r, m.level === 0 ? 28 : 14);
      m.rod(
        "rim",
        [0, top - width - 0.01, z],
        [0, top - width + 0.008, z],
        (r * p.rimSize) / 100,
        m.level === 0 ? 20 : 12,
      );
    },
    1,
  );
  t.add(
    id + ".cradle",
    "WheelCarrier",
    [0, top - width, z],
    ["gear"],
    (m) => {
      for (const s of [-1, 1]) {
        const a: V = [s * railX(t), top - width - 0.019, z];
        m.beam("gear", a, [0, a[1], z], 0.078, 0.039);
        m.beam("gear", a, [a[0], railBottom(t) + 0.02, z], 0.063, 0.061);
      }
    },
    1,
  );
}

/** @param t - One cab unit or trailer. @returns Nothing. Absence of a free
 * interval means absence of side equipment at every representation level. */
export function equipment(t: Truck): void {
  const { p, d } = t;
  const bay = space(t);
  if (!bay) return;
  const mode = d.index ? p.trailerGuard : p.sideGuard;
  const outside = d.width / 2 - (mode === "none" ? 0.049 : 0.117);
  for (const s of [-1, 1]) {
    const key = s < 0 ? "chassis.left" : "chassis.right";
    fitSide(t, key, s, bay, outside);
    guard(t, key, s, bay);
  }
  spare(t, bay);
  if (!d.index && p.catwalk && d.bodyKind === "none") {
    const length = Math.min(bay.front - bay.rear, 0.97);
    const x = railX(t),
      y = d.deck - 0.015,
      z = bay.front - length / 2;
    t.add(
      "chassis.walkway",
      "Walkway",
      [0, y, z],
      ["steel", "gunmetal"],
      (m) => {
        // The bars are inset between the upper flanges. Small transverse
        // serrations correct the visually flat centre of a bare tractor.
        m.box("gunmetal", [0, y - 0.012, z], [2 * x, 0.022, length]);
        const steps = m.level ? 5 : 16;
        for (let i = 0; i < steps; i++)
          m.box(
            "steel",
            [0, y, z + length * ((i + 0.5) / steps - 0.5)],
            [2 * x - 0.111, 0.019, (length * 0.72) / steps],
          );
      },
      1,
    );
  }
}
