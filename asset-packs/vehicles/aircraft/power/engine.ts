import type { Aircraft, Paint, V } from "../mesh";
import { blades, duct } from "./blade";
import { driven } from "./layout";
import type { Station } from "./layout";
import { disc, dome, lathe, offset, shaft, sides, turn } from "./shaft";
import type { Shaft } from "./shaft";

/** Each local envelope owns one centre datum, even on a mirrored pair. */
interface Cowling {
  /** Stable engine inventory address. */ readonly id: string;
  /** Oriented forward for tractor units, aft for pushers. */ readonly f: Shaft;
  /** Circumferential resolution before per-level decimation. */ readonly rings: number;
  /** Maximum radius in metres. */ readonly r: number;
  /** Total nominal length, excluding the spinner and blades. */ readonly l: number;
}

/** @param a - Receiver. @param e - Engine geometry. @param mount - Wing or
 * fuselage anchor. A pylon is a tapered, swept strut with a rounded leading
 * edge. The sectional chord follows Z, thickness lies perpendicular to
 * both Z and the direction towards the carrier. */
function pylon(a: Aircraft, e: Cowling, mount: Station) {
  const { id, f, r, l } = e,
    foot = mount.foot,
    c = f.centre,
    dx = foot[0] - c[0],
    dy = foot[1] - c[1],
    dz = foot[2] - c[2],
    span = Math.hypot(dx, dy),
    half = (r * a.p.pylonWidth) / 100;
  // An inline engine is embedded at the leading edge. A short saddle
  // bridges the gap when extra forward lead pulls the cowling clear.
  if (span < 0.01 * r) {
    a.box(
      id + ".pylon",
      "EnginePylon",
      "wing",
      [c[0], c[1], c[2] + dz / 2],
      [2 * half, 0.73 * r, Math.abs(dz) + 0.16 * l],
    );
    return;
  }
  const lateral: V = [dy / span, -dx / span, 0];
  a.add(id + ".pylon", "EnginePylon", foot, ["wing"], (m) => {
    // Section minor radius follows a cosine but loses breadth aft.
    // The root is wider than the shoe at the engine. A quarter-length
    // extension past each datum embeds the two open end rings in stock.
    m.grid(
      "wing",
      m.level === 2 ? 1 : 3,
      sides(m, 24),
      (u, v) => {
        const t = turn * v,
          b = Math.cos(t),
          h = half * (0.8 + 0.32 * u) * Math.sin(t) * (1 + 0.42 * b);
        return offset(
          [c[0] + dx * u, c[1] + dy * u, c[2] + dz * u + l * (0.27 + 0.08 * u) * b],
          lateral,
          h,
        );
      },
      (_, v) => offset([0, 0, Math.cos(turn * v)], lateral, Math.sin(turn * v)),
    );
  });
}

/** @param a - Aircraft plan. @param e - Engine.
 * Shared nacelle shell. The long cylindrical midsection carries the two
 * inspection rings, so a change in lip or nozzle diameter cannot float them.
 * Axial fractions rise from negative (exhaust) to positive (inlet). */
function cowling(a: Aircraft, e: Cowling) {
  const { id, f, r, l } = e,
    p = a.p,
    prop = driven(p),
    tail = prop
      ? 0.58
      : p.propulsion === "turbojet"
        ? Math.max(0.76, p.nozzleRatio / 100 + 0.08)
        : 0.87;
  a.add(id + ".cowl", "Nacelle", f.centre, ["engine"], (m) => {
    const start = prop ? -0.5 : -0.27;
    lathe(
      m,
      f,
      "engine",
      sides(m, e.rings),
      m.level === 2
        ? [
            [start * l, tail * r],
            [0, r],
            [0.43 * l, 0.95 * r],
          ]
        : [
            [start * l, tail * r],
            [start * 0.75 * l, (tail + 0.065) * r],
            [-0.085 * l, r],
            [0.28 * l, r],
            [0.37 * l, 0.983 * r],
            [0.43 * l, 0.95 * r],
          ],
    );
    if (prop) disc(m, f, "engine", sides(m, e.rings), start * l, tail * r, -1);
  });
  if (p.cowlBand)
    for (const [i, t] of [0.005, 0.254].entries()) {
      const h = l * t;
      // Raised rings use the identical angular grid as the skin. The 0.5%
      // standoff is enough to keep a seam above a cylindrical polygon face.
      a.add(
        id + ".cowl.band" + String(i),
        "ServiceBand",
        f.at(h),
        ["seam", "metal"],
        (m) => {
          const n = sides(m, e.rings);
          lathe(m, f, "seam", n, [
            [h - 0.003 * l, 1.005 * r],
            [h + 0.003 * l, 1.005 * r],
          ]);
          lathe(m, f, "metal", n, [
            [h + 0.003 * l, 1.005 * r],
            [h + 0.01 * l, 1.005 * r],
          ]);
        },
        1,
      );
    }
}

/** @param a - Receiver. @param e - Local shell.
 * Return the polished inlet through the dark acoustic liner into the
 * recessed first stage. The spinner, individual twisted vanes and backing
 * disk have separate optical owners. No opaque front face covers the fan. */
function intake(a: Aircraft, e: Cowling) {
  const { id, f, r, l } = e,
    p = a.p,
    bore = (r * p.inletRatio) / 100,
    hub = (bore * p.spinnerSize) / 100,
    fan = shaft(f.at(0.24 * l), f.axis);
  a.add(id + ".lip", "IntakeLip", f.at(0.5 * l), ["chrome"], (m) => {
    const n = sides(m, e.rings);
    // A half ellipse rolls around the leading land. Start at the exact
    // exterior radius and return to the independently chosen bore.
    const rows = m.level === 0 ? 9 : m.level === 1 ? 5 : 3;
    lathe(
      m,
      f,
      "chrome",
      n,
      Array.from({ length: rows + 1 }, (_, i) => {
        const t = (Math.PI * i) / rows;
        return [
          l * (0.43 + 0.07 * Math.sin(t)),
          bore + (0.95 * r - bore) * (0.5 + 0.5 * Math.cos(t)),
        ] as const;
      }),
    );
  });
  a.add(id + ".inlet", "InletDuct", f.at(0.32 * l), ["dark", "rubber"], (m) => {
    const n = sides(m, e.rings);
    lathe(m, f, "dark", n, [
      [0.43 * l, bore],
      [0.32 * l, 0.98 * bore],
      [0.13 * l, bore],
    ]);
    disc(m, f, "rubber", n, 0.13 * l, bore);
  });
  a.add(id + ".fan", "Fan", fan.centre, ["metal"], (m) => {
    m.rod("metal", f.at(0.12 * l), fan.at(0.015 * l), hub, sides(m, 24));
  });
  a.joint(id + ".fan", fan.centre, f.axis);
  const cap = shaft(fan.at(0.012 * l), f.axis),
    length = Math.min(0.18 * l, 1.47 * hub);
  a.add(id + ".fan.spinner", "Spinner", cap.centre, ["prop"], (m) => {
    dome(m, cap, "prop", hub, length);
  });
  if (p.spinnerMark) {
    // The airframe-colour rotation witness follows a 1.15-turn
    // stripe on the spinner ellipse. Trim both ends clear of the mounting
    // flange and tip land. Offset by 0.6% so the 48 chord segments cannot
    // disappear into the convex surface between consecutive samples.
    a.add(
      id + ".fan.spinner.mark",
      "SpinnerMark",
      cap.at(0.7 * length),
      ["skin"],
      (m) => {
        m.grid(
          "skin",
          48,
          1,
          (u, v) => {
            const angle = 0.18 + 1.12 * u + 0.13 * v;
            return cap.at(
              length * 1.006 * Math.sin(angle),
              hub * 1.006 * Math.cos(angle),
              turn * 1.15 * u,
            );
          },
          (u) => cap.direction(turn * 1.15 * u, 1, 1),
        );
      },
      0,
    );
  }
  // Blade width scales with sector pitch at the tip. The second bound
  // prevents a deep root pitch from piercing a very short inlet.
  blades(a, id + ".fan", fan, {
    radius: 0.982 * bore,
    root: 0.92 * hub,
    count: p.fanBlades,
    chord: Math.min(0.2 * l, (1.05 * turn * bore) / p.fanBlades),
    pitch: 29,
    twist: 25,
    sweep: p.fanSweep,
    cone: 0,
    phase: 0,
    spin: 1,
    tips: false,
    type: "FanBlade",
  });
}

/** @param a - Receiver. @param e - Engine frame.
 * The bypass annulus and inner nozzle meet a recessed disk. Two independent
 * flow paths remain visible from behind a turbofan. A turbojet instead has
 * a single longer metal tailpipe. All profiles share their rim samples. */
function exhaust(a: Aircraft, e: Cowling) {
  const { id, f, r, l } = e,
    p = a.p,
    core = (p.nozzleRatio * r) / 100,
    dual = p.propulsion === "turbofan",
    rear = dual ? 0.87 * r : Math.max(0.76 * r, core + 0.08 * r),
    lip = -0.5 * l;
  if (dual)
    a.add(id + ".bypass", "BypassDuct", f.at(-0.27 * l), ["metal", "dark"], (m) => {
      const n = sides(m, e.rings);
      // On the inward return increasing h would face outwards, so the
      // dark inner liner runs from its deep end back towards the rim.
      lathe(m, f, "metal", n, [
        [-0.27 * l, 0.96 * rear],
        [-0.27 * l, rear],
      ]);
      lathe(m, f, "dark", n, [
        [-0.15 * l, 0.96 * rear],
        [-0.27 * l, 0.96 * rear],
      ]);
      disc(m, f, "dark", n, -0.15 * l, 0.96 * rear, -1);
    });
  a.add(id + ".nozzle", "ExhaustNozzle", f.at(lip), ["metal", "dark", "chrome"], (m) => {
    // Use an even sample count per chevron so both crests and valleys
    // survive at medium detail. Distant views retain a plain nozzle.
    const teeth = m.level === 2 ? 0 : p.nozzleChevrons,
      n = teeth ? 2 * teeth * Math.ceil(sides(m, 40) / (2 * teeth)) : sides(m, e.rings),
      height = 0.042 * l,
      wall = core * 0.915,
      base = dual ? -0.144 * l : -0.27 * l,
      shoulder = dual ? Math.min(0.8 * r, core * 1.22) : rear;
    lathe(
      m,
      f,
      "metal",
      n,
      [
        [lip, core],
        [-0.395 * l, core * 1.045],
        [base, shoulder],
      ],
      teeth,
      height,
    );
    // The rolled end follows exactly the same triangular wave on both
    // sides. Its finite width catches a highlight at grazing angles.
    m.grid(
      "chrome",
      n,
      1,
      (u, v) =>
        f.at(
          lip + (teeth ? height * (1 - Math.abs(2 * ((u * teeth) % 1) - 1)) : 0),
          wall + v * (core - wall),
          turn * u,
        ),
      () => [0, 0, -1],
      false,
    );
    lathe(
      m,
      f,
      "dark",
      n,
      [
        [-0.34 * l, wall],
        [lip, wall],
      ],
      teeth,
      height,
      true,
    );
    disc(m, f, "dark", n, -0.34 * l, wall, -1);
  });
  a.add(id + ".nozzle.cone", "ExhaustCone", f.at(-0.43 * l), ["metal"], (m) => {
    const n = sides(m, 28);
    lathe(m, f, "metal", n, [
      [-0.543 * l, 0.07 * core],
      [-0.475 * l, 0.34 * core],
      [-0.34 * l, 0.52 * core],
    ]);
    disc(m, f, "metal", n, -0.543 * l, 0.07 * core, -1);
  });
}

/** @param a - Receiver. @param e - Housing.
 * Vents hug the local surface instead of using offset boxes on a curved
 * barrel. An electric housing exposes the bright cooling fins while a
 * piston or reduction gearbox has dark inset louvers and a lower exhaust. */
function cooling(a: Aircraft, e: Cowling) {
  const { id, f, r, l } = e,
    p = a.p,
    electric = p.propulsion === "electric",
    paint: Paint = electric ? "metal" : "dark";
  a.add(
    id + ".cover",
    electric ? "ElectricMotor" : "IntakeLip",
    f.at(0.46 * l),
    [electric ? "metal" : "engine", "dark"],
    (m) => {
      const n = sides(m, e.rings);
      lathe(m, f, electric ? "metal" : "engine", n, [
        [0.43 * l, 0.95 * r],
        [0.475 * l, 0.87 * r],
        [0.5 * l, 0.61 * r],
        [0.5 * l, 0.44 * r],
      ]);
      disc(m, f, "dark", n, 0.5 * l, 0.44 * r);
    },
  );
  for (let i = 0; i < p.intakeVents; i++)
    for (const side of [0, 1]) {
      // Both rows occupy the central 21% of the cowl. Run each cut on
      // a slight bias, leaving 42% solid stock between neighbours.
      const pitch = (0.21 * l) / p.intakeVents,
        h = 0.025 * l + (i + 0.5) * pitch,
        t = side * Math.PI;
      a.add(
        id + ".cowl.slot" + String(side) + "x" + String(i),
        electric ? "MotorWinding" : "CoolingVent",
        f.at(h, r, t),
        [paint],
        (m) => {
          m.grid(
            paint,
            1,
            5,
            (u, v) =>
              f.at(
                h + pitch * (0.58 * (u - 0.5) + 0.26 * (v - 0.5)),
                1.007 * r,
                t + 0.58 * (v - 0.5),
              ),
            (_, v) => f.direction(t + 0.58 * (v - 0.5)),
          );
        },
        0,
      );
    }
  if (!electric)
    for (const side of [-1, 1]) {
      const tip = f.at(-0.39 * l, 0.95 * r, side > 0 ? -0.91 : Math.PI + 0.91);
      a.add(
        id + (side > 0 ? ".rightPipe" : ".leftPipe"),
        "ExhaustNozzle",
        tip,
        ["metal", "dark"],
        (m) => {
          const start = f.at(-0.105 * l, 0.68 * r, side > 0 ? -0.91 : Math.PI + 0.91);
          m.rod("metal", start, tip, 0.115 * r, sides(m, 16));
          m.rod("dark", tip, offset(tip, f.axis, -0.02 * l), 0.087 * r, sides(m, 16));
        },
        1,
      );
    }
}

/** @param a - Receiver. @param e - Engine. @param scale - Bank fit factor.
 * One or two independently addressable bearings share a continuous spindle. */
function propeller(a: Aircraft, e: Cowling, scale: number) {
  const { id, f, r, l } = e,
    p = a.p,
    R = (p.propDiameter * scale) / 2,
    hub = Math.min(0.31 * R, Math.max(0.09 * R, (r * p.spinnerSize) / 100)),
    gap = p.contraProp ? 0.26 * R : 0,
    inner = 0.5 * l + (p.propDuct ? 0.18 : 0.105) * R,
    tip = inner + gap;
  a.add(id + ".shaft", "RotorGearbox", f.at(0.5 * l), ["metal"], (m) => {
    m.rod("metal", f.at(0.48 * l), f.at(tip), 0.82 * hub, sides(m, 28));
  });
  if (p.propDuct)
    duct(
      a,
      id,
      shaft(f.at(inner), f.axis),
      R,
      p.engineMount === "nose" || p.engineMount === "pusher" ? 1 : p.engineCount,
    );
  for (let i = 0; i < (p.contraProp ? 2 : 1); i++) {
    const hubFrame = shaft(f.at(tip - i * gap), f.axis),
      drive = id + ".prop" + String(i);
    a.add(drive, "Propeller", hubFrame.centre, ["chrome"], (m) => {
      m.rod("chrome", hubFrame.at(-0.28 * hub), hubFrame.at(0.25 * hub), hub, sides(m, 28));
    });
    a.joint(drive, hubFrame.centre, f.axis);
    if (!i)
      a.add(drive + ".spinner", "Spinner", hubFrame.at(0.24 * hub), ["engine"], (m) => {
        dome(m, shaft(hubFrame.at(0.24 * hub), f.axis), "engine", hub, 1.62 * hub);
      });
    blades(a, drive, hubFrame, {
      radius: R,
      root: 0.84 * hub,
      count: p.propBlades,
      chord: (R * p.propChord) / 100,
      pitch: p.propPitch,
      twist: p.propTwist,
      sweep: p.propSweep,
      cone: 0,
      phase: p.propPhase + (i * 180) / p.propBlades,
      spin: i ? -1 : 1,
      tips: p.propTips,
      type: "PropellerBlade",
    });
  }
}

/** @param a - Aircraft inventory. @param mount - Layout and load anchor.
 * Collision represents the solid cowl barrel only. The lip, aperture,
 * spinner and blades retain individual optical surface identities. */
export function engine(a: Aircraft, mount: Station) {
  const { p } = a,
    id = "engine" + mount.id,
    f = shaft(mount.centre, [0, 0, mount.sense]),
    r = (p.engineDiameter * mount.scale) / 2,
    l = p.engineLength * mount.scale,
    // Keep all connected rings on one lattice. With more than four
    // units 32 shared sides keep near sagitta below 0.5% of radius.
    e = { id, f, r, l, rings: !mount.embedded && p.engineCount > 4 ? 32 : 48 };
  a.add(id, "Engine", f.centre, [], () => {}, -1);
  a.joint(id, mount.foot, [0, 0, 1], "mount");
  if (!mount.embedded) pylon(a, e, mount);
  cowling(a, e);
  a.collider(id + ".cowl", f.centre, [1.4 * r, 1.4 * r, 0.7 * l]);
  if (driven(p)) {
    cooling(a, e);
    propeller(a, e, mount.scale);
  } else {
    intake(a, e);
    exhaust(a, e);
  }
}
