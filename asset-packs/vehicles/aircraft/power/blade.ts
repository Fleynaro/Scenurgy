import type { Aircraft, Paint, Pen, V } from "../mesh";
import { lathe, offset, rad, sides, turn } from "./shaft";
import type { Shaft } from "./shaft";

/** Dimensions and angular laws shared by axial fans and exposed propulsors. */
export interface Disk {
  /** Physical tip radius in metres. */ readonly radius: number;
  /** Root bearing radius in metres. */ readonly root: number;
  /** Symmetric repeated sectors. */ readonly count: number;
  /** Width at the broadest station in metres. */ readonly chord: number;
  /** Degrees of tip incidence. */ readonly pitch: number;
  /** Additional degrees at the root. */ readonly twist: number;
  /** Angular lag at the tip, degrees. */ readonly sweep: number;
  /** Degrees from the plane of rotation. */ readonly cone: number;
  /** Clocking of blade zero, degrees. */ readonly phase: number;
  /** Opposite signs reverse pitch and sweep together. */ readonly spin: number;
  /** Contrasting outer strip. */ readonly tips: boolean;
  /** Selects the profile family and directly identifies every blade. */
  readonly type: "PropellerBlade" | "RotorBlade" | "FanBlade";
}

/** @param m - Geometry writer. @param f - Hub axis and centre.
 * @param b - Rotor assignment. @param phase - This blade's root azimuth.
 * @param finish - Structural finish of the airfoil.
 * @param dense - Bank of many repeated vanes. Keep the silhouette and lower sample density.
 * Loft closed lenticular sections. The chord line rotates in the local
 * tangent/axis plane, so pitch never alters the root bearing or the tip
 * station. Camber and angle of attack are artistic, not air data. */
function blade(m: Pen, f: Shaft, b: Disk, phase: number, finish: Paint, dense: boolean) {
  const fan = b.type === "FanBlade",
    long = b.type === "RotorBlade",
    // The fan disk is recessed. Spend fewer samples there than along an
    // exposed rotor's much longer and more strongly silhouetted blades.
    rows =
      m.level === 2
        ? 2
        : m.level === 1
          ? fan
            ? 3
            : dense
              ? 4
              : 6
          : fan
            ? dense
              ? 4
              : 6
            : dense
              ? 7
              : 13,
    sections =
      m.level === 2 ? 4 : m.level === 1 ? (dense ? 4 : 6) : fan ? (dense ? 4 : 6) : dense ? 6 : 12,
    length = b.radius - b.root,
    cone = Math.tan(rad * b.cone),
    sweep = -b.spin * rad * b.sweep;
  /** @param u - Fraction of blade span. @param v - Ellipse perimeter turn.
   * @param mode - Surface, central cap point, or exterior half-space.
   * @returns Position in aircraft metres or an exterior direction. */
  function sample(u: number, v: number, mode: "surface" | "centre" | "normal"): V {
    // Fan widths grow with circumference. A main rotor tapers only near
    // the tip. A propeller grows from a narrow ferrule to a broad paddle.
    const radius = b.root + u * length,
      chord =
        b.chord *
        (fan ? 0.38 + 0.62 * u : long ? 1 - 0.38 * u ** 8 : 0.4 + 0.6 * Math.sin(Math.PI * u)),
      angle = phase + sweep * u * u,
      pitch = rad * b.spin * (b.pitch + b.twist * (1 - u) ** 2),
      across = Math.cos(pitch),
      up = Math.sin(pitch),
      x = Math.cos(turn * v),
      y = Math.sin(turn * v);
    if (mode === "normal")
      return f.direction(angle + Math.PI / 2, x * across - y * up, x * up + y * across);
    const point = f.at(length * u * cone, radius, angle);
    if (mode === "centre") return point;
    // Full thickness is 13% chord. A two-percent parabolic camber term
    // vanishes at both edges, so each station has just one closed contour.
    const dx = 0.5 * chord * x,
      dy = chord * (0.065 * y + 0.02 * (1 - x * x));
    return offset(
      point,
      f.direction(angle + Math.PI / 2, dx * across - dy * up, dx * up + dy * across),
      1,
    );
  }
  /** @param low - Inboard boundary. @param high - Outboard boundary.
   * @param steps - Radial rows. @param paint - Coating for this span. */
  function strip(low: number, high: number, steps: number, paint: Paint) {
    m.grid(
      paint,
      steps,
      sections,
      (u, v) => sample(low + (high - low) * u, v, "surface"),
      (u, v) => sample(low + (high - low) * u, v, "normal"),
    );
  }
  // Keep a physical contrasting outer 8% at every level. A small separate
  // strip avoids a floating sticker and preserves optical material identity.
  const last: Paint = b.tips ? "stripe" : finish;
  strip(0, b.tips ? 0.92 : 1, rows, finish);
  if (b.tips) strip(0.92, 1, m.level === 0 ? 2 : 1, last);
  for (const u of [0, 1]) {
    const point = sample(u, 0, "centre"),
      normal = f.direction(phase + sweep * u * u, u ? 1 : -1);
    for (let j = 0; j < sections; j++)
      m.face(
        u ? last : finish,
        normal,
        point,
        sample(u, j / sections, "surface"),
        sample(u, (j + 1) / sections, "surface"),
      );
  }
}

/** @param a - Aircraft inventory. @param parent - Existing rotating drive.
 * @param f - Shaft plane. @param b - Physical blade family and clocking.
 * Each child origin is its own root rather than a common point at the hub. */
export function blades(a: Aircraft, parent: string, f: Shaft, b: Disk) {
  // A full bank can carry hundreds of physical blades. At 48 or more
  // exposed blades (100 internal vanes) the near grid steps down from
  // 384 to 120 triangles per paddle or from 84 to 40 per internal vane.
  // The budget follows installed sectors only, independent of the seed.
  const p = a.p,
    count = p.engineMount === "nose" || p.engineMount === "pusher" ? 1 : p.engineCount,
    forward = p.propulsion === "none" ? 0 : count * (p.contraProp ? 2 : 1) * p.propBlades,
    lift = p.family === "multirotor" || p.family === "tiltrotor" ? p.liftCount * p.liftBlades : 0,
    dense =
      b.type === "FanBlade"
        ? count * b.count >= 100
        : b.type === "PropellerBlade" &&
          (p.propulsion === "turbojet" || p.propulsion === "turbofan" ? 0 : forward) + lift >= 48,
    paint: Paint = b.type === "FanBlade" ? "metal" : "prop";
  for (let i = 0; i < b.count; i++) {
    const phase = b.phase * rad + (turn * i) / b.count,
      id = parent + ".blade" + String(i);
    a.add(
      id,
      b.type,
      f.at(0, b.root, phase),
      b.tips ? [paint, "stripe"] : [paint],
      (m) => {
        blade(m, f, b, phase, paint, dense);
      },
      b.type === "FanBlade" ? 1 : 2,
    );
  }
}

/** @param a - Assembly. @param parent - Static carrier, never a blade.
 * @param f - Aperture centre. @param r - Clear rotor radius in metres.
 * @param repeats - Number of units along this drive bank.
 * Model an actual annulus. The 3% tip gap absorbs the blade's tangential
 * projection. The three ribs sit aft of the rotor plane so the aperture
 * stays optically open between the motor, blades and ring. */
export function duct(a: Aircraft, parent: string, f: Shaft, r: number, repeats = 1) {
  const id = parent + ".duct";
  a.add(id, "RotorDuct", f.centre, ["engine", "metal"], (m) => {
    // A repeated duct bank shares the circumferential sample budget.
    // 36 samples still limit near radial error to 1-cos(π/36) < 0.4%.
    const n = sides(m, repeats > 5 ? 36 : 52);
    // Leading lip rolls from the outside back to the bore. The aft edge
    // contracts to a narrower land to suggest a converging flow passage.
    lathe(
      m,
      f,
      "engine",
      n,
      m.level === 2
        ? [
            [-0.16 * r, 1.09 * r],
            [0.13 * r, 1.14 * r],
            [0.16 * r, 1.07 * r],
          ]
        : [
            [-0.16 * r, 1.09 * r],
            [-0.11 * r, 1.126 * r],
            [0, 1.15 * r],
            [0.1 * r, 1.144 * r],
            [0.15 * r, 1.115 * r],
            [0.16 * r, 1.07 * r],
          ],
    );
    lathe(m, f, "metal", n, [
      [0.16 * r, 1.07 * r],
      [0.115 * r, 1.03 * r],
      [-0.16 * r, 1.03 * r],
      [-0.16 * r, 1.09 * r],
    ]);
  });
  for (let i = 0; i < 3; i++) {
    const angle = (i * turn) / 3;
    a.add(
      id + ".strut" + String(i),
      "DuctStrut",
      f.at(-0.125 * r, 0.52 * r, angle),
      ["metal"],
      (m) => {
        m.beam("metal", f.at(-0.125 * r), f.at(-0.125 * r, 1.06 * r, angle), 0.04 * r, 0.032 * r);
      },
    );
  }
}
