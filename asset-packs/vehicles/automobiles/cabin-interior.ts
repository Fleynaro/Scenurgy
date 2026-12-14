import { seatStation } from "./boarding";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import type { Canopy } from "./cabin";
import { doorBays } from "./side-doors";
import { mix, previewCabinDatums } from "./layout";
import type { Car, Paint, Pen, V } from "./mesh";

/** Component symbols belong to the preview overlay; the signed v1 registry
 * does not silently acquire different construction or surfaces. */
export const interiorTypes = [
  "PassengerCompartment",
  "FloorMat",
  "SeatCushion",
  "SeatRail",
  "SeatBelt",
  "BeltBuckle",
  "DoorCard",
  "Armrest",
  "InteriorDoorRelease",
  "DoorPocket",
  "CentreConsole",
  "GearSelector",
  "CupHolder",
  "InstrumentCluster",
  "InstrumentDial",
  "DashDisplay",
  "AirVent",
  "ClimateControl",
  "GloveBox",
  "Pedal",
] as const;

/** Preview-only controls, in normalized integer percentages. Display mode
 * varies the actual instrument components, not the design of the entire car. */
export interface CabinDetail {
  /** Enables the additional passenger-compartment construction. */
  readonly cabinDetails: boolean;
  /** Extra rise and thickness of the side support pads, from 0 to 100. */
  readonly seatBolster: number;
  /** Height from a shallow tunnel to a raised centre console, from 0 to 100. */
  readonly consoleHeight: number;
  /** Automatic selects gauges from the design era; a forced mode is independent. */
  readonly cockpitDisplay: "automatic" | "analog" | "digital";
}

export const defaultCabinDetail: CabinDetail = {
  cabinDetails: true,
  seatBolster: 58,
  consoleHeight: 52,
  cockpitDisplay: "automatic",
};

const group = "Cabin detail";
export const cabinDetailFields = [
  { key: "cabinDetails", label: "Detailed cabin", kind: "toggle", group },
  { key: "seatBolster", label: "Seat bolster", kind: "range", min: 0, max: 100, step: 1, group },
  {
    key: "consoleHeight",
    label: "Centre console height",
    kind: "range",
    min: 0,
    max: 100,
    step: 1,
    group,
  },
  {
    key: "cockpitDisplay",
    label: "Instrument panel",
    kind: "select",
    group,
    options: [
      { value: "automatic", label: "From design era" },
      { value: "analog", label: "Analogue gauges" },
      { value: "digital", label: "Digital display" },
    ],
  },
] as const satisfies readonly GalleryField[];

/** @param values - Trusted object boundary, untrusted sparse field values.
 * @returns The independent preview controls. Invalid persisted values are
 * rejected, rather than coerced or put into the historical World codec. */
export function readCabinDetail(values: Readonly<Record<string, unknown>>): CabinDetail {
  const read = (key: keyof CabinDetail): unknown =>
    Object.hasOwn(values, key) ? values[key] : defaultCabinDetail[key];
  const cabinDetails = read("cabinDetails"),
    seatBolster = read("seatBolster"),
    consoleHeight = read("consoleHeight"),
    cockpitDisplay = read("cockpitDisplay");
  const percent = (value: unknown): value is number =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
  const reject = (key: keyof CabinDetail): never => {
    throw new ContractFault(
      "InvalidRequirement",
      "/automobiles/preview/" + key,
      "Invalid cabin detail value",
    );
  };
  return {
    cabinDetails: typeof cabinDetails === "boolean" ? cabinDetails : reject("cabinDetails"),
    seatBolster: percent(seatBolster) ? seatBolster : reject("seatBolster"),
    consoleHeight: percent(consoleHeight) ? consoleHeight : reject("consoleHeight"),
    cockpitDisplay:
      cockpitDisplay === "automatic" || cockpitDisplay === "analog" || cockpitDisplay === "digital"
        ? cockpitDisplay
        : reject("cockpitDisplay"),
  };
}

const root = "cabin.interior";
const leftRight = [-1, 1] as const;

/** @param car - Author's cabin geometry and shared metre-based datums.
 * @param at - Rear-to-front glasshouse evaluator.
 * @returns A common layout for the seats, tunnel, trim, and dash. Reusing the
 * legacy seat positions makes upgrades additive without pushing through glass. */
function frame(car: Car, at: Canopy, articulated: boolean) {
  const { d, p } = car;
  const span = d.frontBase - d.rearBase;
  return {
    ...(articulated
      ? previewCabinDatums(d)
      : { floor: d.belt - 0.17, trim: d.belt - 0.17, seat: d.belt - 0.17 }),
    span,
    articulated,
    width: d.glassWidth,
    dashBack: d.frontBase - 0.445, // Backmost point of the legacy fascia.
    rearRow: p.doors !== "two" && span >= 1.94,
    z: (t: number) => at(0, t, 0)[2],
  };
}
type CabinFrame = ReturnType<typeof frame>;

/** @param m - Selected surface owner. @param paint - One finish.
 * @param origin - Box center. @param size - Overall width, height and depth.
 * @param bevel - Corner clearance applied in the horizontal section.
 * An eight-edge footprint catches real highlights while the medium variant
 * retains only four edges. Unlike a plate over a cuboid there are no coplanar
 * overlap surfaces around the chamfer. */
function padded(m: Pen, paint: Paint, origin: V, size: V, bevel: number): void {
  if (m.level > 0) {
    m.box(paint, origin, size);
    return;
  }
  const [x, y, z] = origin;
  const w = size[0] / 2,
    h = size[1] / 2,
    l = size[2] / 2;
  const b = Math.min(bevel, w * 0.45, l * 0.45);
  const path = [
    [-w + b, -l],
    [w - b, -l],
    [w, -l + b],
    [w, l - b],
    [w - b, l],
    [-w + b, l],
    [-w, l - b],
    [-w, -l + b],
  ] as const;
  for (const [i, a] of path.entries()) {
    const next = path[(i + 1) % path.length] ?? path[0];
    const a0: V = [x + a[0], y - h, z + a[1]],
      a1: V = [a0[0], y + h, a0[2]];
    const b0: V = [x + next[0], y - h, z + next[1]],
      b1: V = [b0[0], y + h, b0[2]];
    m.face(paint, [a[0] + next[0], 0, a[1] + next[1]], a0, b0, b1, a1);
    m.face(paint, [0, 1, 0], [x, y + h, z], a1, b1);
    m.face(paint, [0, -1, 0], [x, y - h, z], a0, b0);
  }
}

/** @param car - Selected automobile. @param at - Glasshouse roof evaluator.
 * @param f - Common frame. @param settings - Seat support amount.
 * @returns Stable per-occupant geometry, including upholstery, rails and
 * three-point belts. Second-row availability exactly matches the existing backs. */
function seating(car: Car, at: Canopy, f: CabinFrame, settings: CabinDetail): void {
  const rise = car.p.height - car.d.belt;
  for (const rear of [false, true]) {
    if (rear && !f.rearRow) continue;
    const t = seatStation(car, at, rear, f.articulated);
    const depth = Math.min(rear ? 0.345 : 0.445, f.span * (rear ? 0.134 : 0.168));
    for (const s of leftRight) {
      const [x, , back] = at(s * 0.48, t, 0.48);
      const z = back + depth * 0.54 + 0.02;
      const halfWidth = Math.min(0.249, f.width * 0.315);
      const id = root + "." + (rear ? "rear" : "front") + (s < 0 ? "Left" : "Right");
      const y = f.seat + 0.074;
      const part: V = [x, y, z];
      car.add(
        id,
        "SeatCushion",
        part,
        ["seat"],
        (m) => {
          padded(m, "seat", part, [2 * halfWidth, 0.092, depth], 0.048);
        },
        1,
      );
      // Recess the volume of the cushion around the hinge to meet the stock
      // seat-back. Cant the shoulder pads above the seat, not into its rails.
      const strength = settings.seatBolster / 100;
      if (strength > 0)
        for (const inner of leftRight) {
          const edge: V = [x + inner * halfWidth * 0.755, y + 0.04 + 0.018 * strength, z];
          car.add(
            id + (inner < 0 ? ".leftBolster" : ".rightBolster"),
            "SeatCushion",
            edge,
            ["seat"],
            (m) => {
              padded(
                m,
                "seat",
                edge,
                [halfWidth * 0.32, 0.034 + 0.064 * strength, depth * 0.88],
                0.028,
              );
            },
            1,
          );
        }
      if (!rear) {
        for (const edge of leftRight) {
          const rail: V = [x + edge * halfWidth * 0.61, f.seat + 0.016, z];
          car.add(
            id + (edge < 0 ? ".leftRail" : ".rightRail"),
            "SeatRail",
            rail,
            ["gunmetal"],
            (m) => {
              m.box("gunmetal", rail, [0.026, 0.03, depth * 0.94]);
            },
            0,
          );
        }
      }
      const anchor = at(s * 0.9, t - 0.055, rear ? 0.45 : 0.51);
      const outer: V = [anchor[0], anchor[1] - 0.013, anchor[2] + 0.017];
      const inner: V = [x - s * halfWidth * 0.78, y + 0.079, back + depth * 0.45];
      const shoulder: V = [
        x + s * halfWidth * 0.72,
        car.d.belt + rise * (rear ? 0.305 : 0.395) - (f.trim - f.seat),
        back + 0.104,
      ];
      car.add(
        id + ".belt",
        "SeatBelt",
        shoulder,
        ["black"],
        (m) => {
          const tape = (a: V, b: V) => {
            // Narrow strip in the seating plane; the 24 mm edges are a visible
            // PBR face, rather than a tube that incorrectly reads as a cable.
            const shift = (v: V, dx: number): V => [v[0] + dx, v[1], v[2]];
            m.face(
              "black",
              [0, 0, 1],
              shift(a, -0.023),
              shift(a, 0.023),
              shift(b, 0.023),
              shift(b, -0.023),
            );
          };
          tape(outer, shoulder);
          tape(shoulder, inner);
        },
        0,
      );
      car.add(
        id + ".buckle",
        "BeltBuckle",
        inner,
        ["black", "brake"],
        (m) => {
          m.box("black", inner, [0.047, 0.068, 0.039]);
          m.box("brake", [inner[0], inner[1] + 0.034, inner[2]], [0.034, 0.006, 0.027]);
        },
        0,
      );
    }
  }
}

/** @param car - Automobile shell. @param f - Usable tub frame on the stock
 * body. @returns Inset door cards and two independent front footwell mats.
 * Door cards are clipped to the number of door bays and remain inside the
 * sill. Small controls appear only on the closest representation. */
function trimAndFloor(car: Car, f: CabinFrame): void {
  const bays = doorBays(car);
  for (const s of leftRight) {
    const side = s < 0 ? "left" : "right";
    const foot: V = [
      s * f.width * 0.49,
      f.floor + 0.008,
      f.dashBack - Math.min(0.19, 0.09 * f.span),
    ];
    car.add(
      root + "." + side + "Mat",
      "FloorMat",
      foot,
      ["rubber"],
      (m) => {
        padded(m, "rubber", foot, [f.width * 0.54, 0.013, Math.min(0.35, f.span * 0.14)], 0.03);
      },
      1,
    );
    for (const [n, { from, to }] of bays.entries()) {
      const id = root + "." + side + "Door" + String(n + 1);
      // Leave 8% at each edge so padded trim clears the fixed posts and
      // never bridges two leaves (especially on a two-door long roof).
      const { front, rear, r, gap } = car.d;
      const z0 = Math.max(mix(from, to, 0.08), rear + r + gap + 0.005),
        z1 = Math.min(mix(from, to, 0.92), front - r - gap - 0.005);
      // A cab-over or extreme short-wheelbase design may leave too little
      // straight sheet to fit even a release. Keep its main liner only.
      if (z1 - z0 < 0.2) continue;
      const depth = z1 - z0,
        z = (z0 + z1) / 2;
      const x = s * (f.width - 0.039);
      const panel: V = [x, f.trim + 0.083, z];
      car.add(
        id,
        "DoorCard",
        panel,
        ["plastic", "seat"],
        (m) => {
          padded(m, "plastic", panel, [0.035, 0.158, depth], 0.02);
          padded(
            m,
            "seat",
            [x - s * 0.021, f.trim + 0.109, z],
            [0.024, 0.071, depth * 0.85],
            0.019,
          );
        },
        1,
      );
      const grip: V = [x - s * 0.048, f.trim + 0.106, z + depth * 0.08];
      car.add(
        id + ".armrest",
        "Armrest",
        grip,
        ["dash"],
        (m) => {
          padded(m, "dash", grip, [0.062, 0.028, depth * 0.55], 0.025);
        },
        0,
      );
      const handle: V = [x - s * 0.033, f.trim + 0.147, z + depth * 0.31];
      car.add(
        id + ".handle",
        "InteriorDoorRelease",
        handle,
        ["trim"],
        (m) => {
          m.box("trim", handle, [0.018, 0.021, Math.min(depth * 0.16, 0.095)]);
        },
        0,
      );
      const pocket: V = [x - s * 0.034, f.trim + 0.031, z - depth * 0.055];
      car.add(
        id + ".pocket",
        "DoorPocket",
        pocket,
        ["dash"],
        (m) => {
          m.box("dash", pocket, [0.041, 0.054, depth * 0.65]);
        },
        0,
      );
    }
  }
}

/** @param m - Selected cupholder. @param at - Centre of the opening.
 * @param r - Consumer cup diameter / 2, in metres. Hollow radial walls
 * terminate against the console tray; the black base is actual geometry. */
function cupwell(m: Pen, at: V, r: number): void {
  const n = 12;
  const point = (i: number, radius: number, dy: number): V => {
    const t = (2 * Math.PI * (i % n)) / n;
    return [at[0] + radius * Math.cos(t), at[1] + dy, at[2] + radius * Math.sin(t)];
  };
  for (let i = 0; i < n; i++) {
    const a = point(i, r, 0),
      b = point(i + 1, r, 0);
    const c = point(i, r * 0.9, -0.034),
      d = point(i + 1, r * 0.9, -0.034);
    m.face("trim", [0, 1, 0], a, b, point(i + 1, r + 0.008, 0), point(i, r + 0.008, 0));
    m.face("black", [at[0] - a[0], 0, at[2] - a[2]], a, b, d, c);
    m.face("black", [0, 1, 0], [at[0], at[1] - 0.034, at[2]], c, d);
  }
}

/** @param car - Resolved shell. @param f - Passenger frame.
 * @param detail - Independent tunnel height. Keeping the tunnel below the
 * sill limits intrusion into driver sight lines in a shallow sports cabin. */
function tunnel(car: Car, f: CabinFrame, detail: CabinDetail): void {
  const half = f.width * 0.117;
  const front = f.dashBack - 0.024;
  const back = Math.min(front - 0.3, f.z(0.46));
  const length = front - back;
  const top = f.floor + mix(0.065, 0.153, detail.consoleHeight / 100);
  const c: V = [0, (top + f.floor) / 2, (front + back) / 2];
  const id = root + ".console";
  const apertureStart = back + length * 0.12,
    apertureEnd = back + length * 0.48;
  car.add(
    id,
    "CentreConsole",
    c,
    ["dash"],
    (m) => {
      const h = top - f.floor;
      if (m.level !== 0) {
        m.box("dash", c, [2 * half, h, length]);
        return;
      }
      // Four rails instead of a solid box near the camera. The square recess
      // is the carrying tray below the round removable cupholder insert.
      for (const s of leftRight)
        m.box("dash", [s * half * 0.85, c[1], c[2]], [half * 0.3, h, length]);
      for (const [lo, hi] of [
        [back, apertureStart],
        [apertureEnd, front],
      ] as const)
        m.box("dash", [0, c[1], (lo + hi) / 2], [half * 1.4, h, hi - lo]);
      m.box(
        "dash",
        [0, f.floor + 0.016, (apertureStart + apertureEnd) / 2],
        [half * 1.4, 0.032, apertureEnd - apertureStart],
      );
    },
    1,
  );
  const gear: V = [0, top + 0.052, back + length * 0.68];
  car.add(
    id + ".gear",
    "GearSelector",
    gear,
    ["plastic", "chrome"],
    (m) => {
      m.rod("chrome", [0, top, gear[2] + 0.023], gear, 0.01, 6);
      padded(m, "plastic", gear, [0.049, 0.039, 0.068], 0.012);
    },
    1,
  );
  const cup: V = [0, top - 0.004, (apertureStart + apertureEnd) / 2];
  const radius = Math.min(half * 0.62, (apertureEnd - apertureStart) * 0.39, 0.041);
  car.add(
    id + ".cupholder",
    "CupHolder",
    cup,
    ["trim", "black"],
    (m) => {
      cupwell(m, cup, radius);
    },
    0,
  );
  const rest: V = [0, top + 0.018, (apertureStart + back) / 2];
  car.add(
    id + ".armrest",
    "Armrest",
    rest,
    ["seat"],
    (m) => {
      padded(m, "seat", rest, [half * 1.76, 0.04, apertureStart - back], 0.018);
    },
    1,
  );
}

/** @param car - Complete layout including exterior light power. @param f -
 * Common frame. @param detail - Independent cluster hardware selection.
 * Instrument bodies mount to the existing dash; full surfaces use the same
 * PBR shader as the rest of the stock, with no baked lighting. */
function instruments(car: Car, f: CabinFrame, detail: CabinDetail): void {
  const digital =
    detail.cockpitDisplay === "digital" ||
    (detail.cockpitDisplay === "automatic" && car.p.era >= 70);
  const width = f.width * 0.33,
    x = -0.46 * f.width,
    z = f.dashBack - 0.003,
    y = car.d.belt - 0.028;
  const cluster = root + ".cluster";
  car.add(
    cluster,
    "InstrumentCluster",
    [x, y, z],
    ["dash"],
    (m) => {
      padded(m, "dash", [x, y, z], [1.28 * width, 0.107, 0.064], 0.018);
    },
    1,
  );
  if (digital) {
    car.add(
      cluster + ".display",
      "DashDisplay",
      [x, y, z - 0.035],
      ["lens", "reflector"],
      (m) => {
        m.box("lens", [x, y, z - 0.035], [1.07 * width, 0.076, 0.008]);
        if (m.level === 0)
          for (let i = 0; i < 7; i++)
            m.box(
              "reflector",
              [x + (i - 3) * 0.11 * width, y - 0.012, z - 0.04],
              [0.07 * width, 0.011 + (i % 3) * 0.007, 0.002],
            );
      },
      1,
    );
  } else {
    const meters = Math.min(0.037, width * 0.17);
    for (const s of leftRight) {
      const u = x + s * width * 0.27;
      const at: V = [u, y, z - 0.033];
      car.add(
        cluster + (s < 0 ? ".speed" : ".tachometer"),
        "InstrumentDial",
        at,
        ["lens", "trim", "white"],
        (m) => {
          m.rod("trim", at, [u, y, z - 0.038], meters + 0.004, 12);
          m.rod("lens", [u, y, z - 0.038], [u, y, z - 0.04], meters, 12);
          if (m.level === 0) {
            m.rod(
              "white",
              [u, y, z - 0.042],
              [u + s * 0.47 * meters, y + 0.63 * meters, z - 0.042],
              0.0022,
              4,
            );
            for (const t of [-1.7, -0.85, 0, 0.85, 1.7]) {
              const mark = (r: number): V => [u + r * Math.sin(t), y + r * Math.cos(t), z - 0.042];
              m.rod("white", mark(meters * 0.64), mark(meters * 0.83), 0.0015, 4);
            }
          }
        },
        1,
      );
    }
  }

  const center = root + ".centreStack";
  car.add(
    center,
    "DashDisplay",
    [0, y + 0.022, z - 0.024],
    ["plastic", "lens"],
    (m) => {
      const h = digital ? 0.11 : 0.067;
      padded(m, "plastic", [0, y + 0.021, z - 0.031], [width * 0.92, h, 0.067], 0.018);
      m.box("lens", [0, y + 0.027, z - 0.066], [width * 0.72, h * 0.63, 0.004]);
    },
    1,
  );
  for (const s of leftRight) {
    const u = s * 0.86 * f.width;
    car.add(
      root + (s < 0 ? ".leftVent" : ".rightVent"),
      "AirVent",
      [u, y, z],
      ["black", "gunmetal"],
      (m) => {
        m.box("black", [u, y, z - 0.012], [0.112, 0.064, 0.03]);
        for (let i = 0; i < (m.level === 0 ? 4 : 2); i++)
          m.box(
            "gunmetal",
            [u, y - 0.021 + i * (m.level === 0 ? 0.014 : 0.038), z - 0.028],
            [0.094, 0.005, 0.007],
          );
      },
      1,
    );
  }
  const hvac = root + ".climate";
  car.add(
    hvac,
    "ClimateControl",
    [0, f.trim + 0.077, z],
    ["dash", "trim"],
    (m) => {
      m.box("dash", [0, f.trim + 0.077, z - 0.016], [width * 0.76, 0.051, 0.045]);
      for (const s of [-1, 0, 1]) {
        const xx = s * 0.24 * width;
        m.rod("trim", [xx, f.trim + 0.077, z - 0.039], [xx, f.trim + 0.077, z - 0.051], 0.012, 8);
      }
    },
    0,
  );
  const glove: V = [0.5 * f.width, f.trim + 0.094, z - 0.009];
  car.add(
    root + ".glovebox",
    "GloveBox",
    glove,
    ["dash", "trim"],
    (m) => {
      padded(m, "dash", glove, [f.width * 0.46, 0.1, 0.036], 0.022);
      m.box("trim", [glove[0], glove[1] + 0.028, glove[2] - 0.019], [0.09, 0.012, 0.007]);
    },
    0,
  );
  for (const [id, offset, size] of [
    ["brakePedal", -0.046, 0.065],
    ["accelerator", 0.051, 0.052],
  ] as const) {
    const pedal: V = [x + offset, f.floor + 0.035, z - 0.115];
    car.add(
      root + "." + id,
      "Pedal",
      pedal,
      ["rubber", "gunmetal"],
      (m) => {
        m.rod("gunmetal", [pedal[0], pedal[1] + 0.055, pedal[2] + 0.052], pedal, 0.009, 6);
        m.box("rubber", pedal, [size, 0.044, 0.013]);
      },
      0,
    );
  }
}

/** @param car - Preview assembly. @param at - Same continuous analytic canopy
 * as the existing cabin. @param settings - Preview-only detail settings.
 * Adds only separately identified parts, never faces to the old dashboard or
 * body. The far LOD intentionally shows the original simplified cockpit. */
export function detailedInterior(
  car: Car,
  at: Canopy,
  settings: CabinDetail,
  articulated = false,
): void {
  if (!settings.cabinDetails) return;
  const f = frame(car, at, articulated);
  car.add(root, "PassengerCompartment", [0, f.floor, f.z(0.5)], [], () => undefined, -1);
  trimAndFloor(car, f);
  seating(car, at, f, settings);
  tunnel(car, f, settings);
  instruments(car, f, settings);
}
