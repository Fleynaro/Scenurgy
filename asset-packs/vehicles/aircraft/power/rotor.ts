import type { Aircraft, V } from "../mesh";
import { blades, duct } from "./blade";
import { tailDrive } from "./layout";
import type { Lift } from "./layout";
import { disc, dome, lathe, offset, rad, shaft, sides, turn } from "./shaft";
import type { Shaft } from "./shaft";

/** @param a - Receiver. @param parent - Mast occurrence.
 * @param foot - Vertical shaft root in metres. @param width - Gearbox radius.
 * @param length - Longitudinal fairing radius.
 * An elongated roof blister encloses the gearbox. Meridian radii vary
 * independently so the saddle can follow a long narrow cabin. The front
 * and rear end rings deliberately remain finite to close with triangles. */
function roof(a: Aircraft, parent: string, foot: V, width: number, length: number) {
  const id = parent + ".fairing",
    f = shaft(foot, [0, 0, 1]);
  a.add(id, "RotorFairing", foot, ["engine"], (m) => {
    const n = sides(m, 36),
      stop = 1.41;
    // 1.41 radians leaves about 16% of the half-width for the end plates.
    // Height is 65% of width for a shallow low-drag profile.
    m.grid(
      "engine",
      n,
      m.level === 0 ? 14 : m.level === 1 ? 8 : 4,
      (u, v) => {
        const t = turn * u,
          s = stop * (2 * v - 1),
          r = width * Math.cos(s);
        return [
          foot[0] + r * Math.cos(t),
          foot[1] + 0.65 * r * Math.sin(t),
          foot[2] + length * Math.sin(s),
        ];
      },
      (u, v) => f.direction(turn * u, 1, 2 * v - 1),
    );
    for (const side of [-1, 1]) {
      const z = side * length * Math.sin(stop),
        r = width * Math.cos(stop);
      /** @param i - Angular sample on the end ring. @returns World point. */
      const point = (i: number): V => [
        foot[0] + r * Math.cos((turn * i) / n),
        foot[1] + 0.65 * r * Math.sin((turn * i) / n),
        foot[2] + z,
      ];
      for (let j = 0; j < n; j++) m.face("engine", [0, 0, side], f.at(z), point(j), point(j + 1));
    }
  });
  if (!a.p.rotorExhaust) return;
  // Two short aft-facing pipes have a separate, recessed dark liner and
  // rolled steel rim. Hiding the option removes both semantic occurrences.
  for (const side of [-1, 1]) {
    const centre = offset(f.at(-0.9 * length), [side, 0.35, 0], 0.63 * width),
      out = shaft(centre, [0, 0, 1]),
      r = 0.235 * width;
    a.add(
      id + (side < 0 ? ".leftPipe" : ".rightPipe"),
      "ExhaustNozzle",
      centre,
      ["metal", "dark"],
      (m) => {
        const n = sides(m, 20);
        lathe(m, out, "metal", n, [
          [-0.15 * length, 0.84 * r],
          [-0.15 * length, r],
          [0.18 * length, 1.15 * r],
          [0.68 * length, 1.25 * r],
        ]);
        lathe(m, out, "dark", n, [
          [0, 0.84 * r],
          [-0.15 * length, 0.84 * r],
        ]);
        disc(m, out, "dark", n, 0, 0.84 * r, -1);
      },
      1,
    );
  }
}

/** @param a - Aircraft. @param id - Rotor occurrence. @param f - Blade plane.
 * @param spin - Signed handedness. @param bearing - Rotor head radius.
 * Swashplate links terminate at the actual feathering joints. Clocking is
 * offset by half a sector for a second rotor on the same installation. */
function head(a: Aircraft, id: string, f: Shaft, spin: number, bearing: number) {
  const p = a.p,
    r = p.rotorDiameter / 2,
    phase = p.rotorPhase + (spin < 0 ? 180 / p.rotorBlades : 0);
  a.add(id, "MainRotor", f.centre, ["metal"], (m) => {
    m.rod("metal", f.at(-0.23 * bearing), f.at(0.19 * bearing), bearing, sides(m, 32));
  });
  a.joint(id, f.centre, f.axis);
  a.add(id + ".cap", "RotorHead", f.at(0.19 * bearing), ["engine"], (m) => {
    dome(m, shaft(f.at(0.18 * bearing), f.axis), "engine", 0.78 * bearing, 0.34 * bearing);
  });
  a.add(
    id + ".plate",
    "Swashplate",
    f.at(-0.81 * bearing),
    ["chrome"],
    (m) => {
      m.rod("chrome", f.at(-0.9 * bearing), f.at(-0.74 * bearing), 0.88 * bearing, sides(m, 28));
    },
    1,
  );
  for (let i = 0; i < p.rotorBlades; i++) {
    const t = phase * rad + (turn * i) / p.rotorBlades,
      joint = f.at(0, 1.38 * bearing, t),
      base = f.at(-0.82 * bearing, 0.72 * bearing, t - 0.2 * spin);
    // The 0.2 radian azimuth offset leans each pitch link towards its blade.
    a.add(id + ".grip" + String(i), "RotorHead", joint, ["metal"], (m) => {
      m.rod("metal", f.at(0, 0.78 * bearing, t), joint, 0.155 * bearing, sides(m, 16));
    });
    a.add(
      id + ".link" + String(i),
      "PitchLink",
      base,
      ["chrome"],
      (m) => {
        m.rod("chrome", base, joint, 0.052 * bearing, sides(m, 10));
      },
      1,
    );
  }
  blades(a, id, f, {
    radius: r,
    root: 1.26 * bearing,
    count: p.rotorBlades,
    chord: (r * p.rotorChord) / 100,
    pitch: p.rotorPitch,
    twist: 5,
    sweep: p.rotorSweep,
    cone: p.rotorCone,
    phase,
    spin,
    tips: p.rotorTips,
    type: "RotorBlade",
  });
}

/** @param a - Aircraft. @param t - Body fraction of this mast.
 * @param rear - Elevated tandem station. Tandem uses two independent
 * gearboxes. A coaxial installation shares the mast and fairing. */
function mast(a: Aircraft, t: number, rear: boolean) {
  const p = a.p,
    q = a.d.section(t),
    id = rear ? "rearMast" : "mast",
    tilt = rad * p.rotorTilt,
    axis: V = [0, Math.cos(tilt), Math.sin(tilt)],
    foot: V = [0, q.y + q.ry, a.d.z(t)],
    frame = shaft(foot, axis),
    // A tapered boom may end well below the cabin roof. Carry the mast
    // to at least the nominal roofline before adding its exposed height.
    rise = Math.max(0, a.d.cy + a.d.h - foot[1]),
    gap = (p.height * p.rotorSeparation) / 100,
    height = (rise + (p.height * p.rotorMast) / 100 + (rear ? gap : 0)) / axis[1],
    coax = p.rotorLayout === "coaxial",
    total = height + (coax ? gap : 0),
    bearing = Math.min((0.06 * p.rotorDiameter) / 2, 0.15 * p.width, 0.47 * height),
    width = Math.min(0.32 * p.width, 0.64 * height),
    length = Math.min(0.147 * p.length, width * 2.6);
  a.add(id, "RotorMast", foot, ["metal", "chrome"], (m) => {
    const n = sides(m, 24);
    m.rod("metal", frame.at(-0.15 * width), frame.at(total), 0.32 * bearing, n);
    m.rod("chrome", frame.at(0.21 * height), frame.at(0.56 * height), 0.44 * bearing, n);
  });
  a.joint(id, foot, axis, "mount");
  roof(a, id, foot, width, length);
  head(a, id + ".rotor", shaft(frame.at(height), axis), rear ? -1 : 1, bearing);
  if (coax) head(a, id + ".upper", shaft(frame.at(total), axis), -1, bearing);
}

/** @param a - Aircraft. Build the transverse drive from the same body
 * section used for clearance. The fenestron bridge ends at the outer
 * rim, never in the bore. Open drives instead use an outboard jackshaft. */
function tail(a: Aircraft) {
  const p = a.p,
    { root, hub, axis, r, ring } = tailDrive(p, a.d.cy),
    f = shaft(hub, axis),
    post: V = [0, hub[1] - (ring ? 1.075 * r : 0), hub[2]],
    id = "tailDrive";
  a.add(id, "RotorGearbox", root, ["engine", "metal"], (m) => {
    // The gearbox and mounting post share the same ownership. A zero
    // requested offset leaves a transverse shaft without a vertical leg.
    if (Math.abs(post[1] - root[1]) > 0.001 * r) m.beam("engine", root, post, 0.21 * r, 0.36 * r);
    if (ring) {
      m.rod("metal", f.at(-0.19 * r), f.at(0.04 * r), 0.16 * r, sides(m, 22));
    } else {
      m.rod("metal", post, hub, 0.105 * r, sides(m, 22));
    }
    m.rod("engine", f.at(-0.045 * r), f.at(0.06 * r), 0.176 * r, sides(m, 22));
  });
  a.joint(id, root, axis, "mount");
  if (ring) duct(a, id, f, r);
  a.add(id + ".rotor", "TailRotor", hub, ["metal"], (m) => {
    dome(m, shaft(f.at(0.052 * r), axis), "metal", 0.135 * r, 0.075 * r, 20);
  });
  a.joint(id + ".rotor", hub, axis);
  blades(a, id + ".rotor", f, {
    radius: r,
    root: 0.138 * r,
    count: p.tailBlades,
    chord: 0.126 * r,
    pitch: 14,
    twist: 11,
    sweep: ring ? 12 : 3,
    cone: 0,
    phase: 15,
    spin: 1,
    tips: p.rotorTips,
    type: "RotorBlade",
  });
}

/** @param a - Aircraft plan. Resolve the number and position of main drive
 * towers independently of the presence of an anti-torque drive. */
export function helicopter(a: Aircraft) {
  const p = a.p;
  mast(a, p.rotorPosition / 100, false);
  if (p.rotorLayout === "tandem")
    mast(a, Math.min(0.95, (p.rotorPosition + p.rotorSpacing) / 100), true);
  if (p.tailRotor !== "none") tail(a);
}

/** @param a - Receiver. @param pod - Independent hinge, lift hub and arm.
 * Outrunner bells use smooth metal shoulders and a recessed lateral
 * winding band. The tilt hinge belongs to the motor, the spin hinge to
 * the rotor. Neither changes the carrier attachment. */
export function lift(a: Aircraft, pod: Lift) {
  const { id, axis, pivot, foot, hub, spin } = pod,
    p = a.p,
    r = pod.radius,
    w = (r * p.armWidth) / 100,
    bell = (r * p.liftMotor) / 100,
    f = shaft(pivot, axis),
    disk = shaft(hub, axis),
    motor = id + ".motor";
  a.add(id, "LiftArm", foot, ["engine", "accent"], (m) => {
    // A round spar runs from a section inside the carrier to the pivot.
    // The outer collar also connects a very short arm to the bearing.
    const run = Math.hypot(foot[0] - pivot[0], foot[1] - pivot[1], foot[2] - pivot[2]);
    if (run > 0.001 * w) m.rod("engine", foot, pivot, 0.45 * w, sides(m, 20));
    else m.box("engine", pivot, [w, w, w]);
    m.rod(
      "accent",
      offset(pivot, [1, 0, 0], -1.12 * bell),
      offset(pivot, [1, 0, 0], 1.12 * bell),
      0.46 * bell,
      sides(m, 20),
    );
  });
  a.joint(id, foot, [0, 1, 0], "mount");
  a.add(motor, "ElectricMotor", pivot, ["engine", "metal"], (m) => {
    const n = sides(m, 28);
    // Fixed axial radii keep the motor in front of the carrier when
    // horizontal and preserve a gap between the bell and the blades.
    lathe(m, f, "engine", n, [
      [-0.15 * r, 0.67 * bell],
      [-0.11 * r, 0.92 * bell],
      [-0.065 * r, bell],
      [0.09 * r, bell],
    ]);
    lathe(m, f, "metal", n, [
      [0.09 * r, bell],
      [0.144 * r, 0.9 * bell],
      [0.175 * r, 0.63 * bell],
    ]);
    disc(m, f, "engine", n, -0.15 * r, 0.67 * bell, -1);
    disc(m, f, "metal", n, 0.175 * r, 0.63 * bell);
    m.rod("metal", f.at(0.16 * r), hub, 0.32 * bell, sides(m, 16));
  });
  a.joint(motor, pivot, [1, 0, 0]);
  // An alternating metallic band represents slots around the armature.
  // This entire contiguous winding is one component, omitted at distance.
  a.add(
    motor + ".winding",
    "MotorWinding",
    pivot,
    ["dark", "chrome"],
    (m) => {
      const n = sides(m, 28);
      lathe(m, f, "dark", n, [
        [-0.035 * r, 1.01 * bell],
        [0.06 * r, 1.01 * bell],
      ]);
      for (let i = 0; i < 14; i++) {
        m.grid(
          "chrome",
          1,
          1,
          (u, v) =>
            f.at((-0.025 + 0.074 * v) * r, 1.023 * bell, (turn * (i + 0.24 * u + 0.14 * v)) / 14),
          (u, v) => f.direction((turn * (i + 0.24 * u + 0.14 * v)) / 14),
        );
      }
    },
    0,
  );
  if (p.liftDuct) duct(a, motor, disk, r, p.liftCount);
  const rotor = motor + ".rotor",
    cap = 0.68 * bell;
  a.add(rotor, "LiftRotor", hub, ["prop", "metal"], (m) => {
    m.rod("metal", disk.at(-0.26 * cap), disk.at(0.14 * cap), cap, sides(m, 20));
    dome(m, shaft(disk.at(0.135 * cap), axis), "prop", cap, 0.68 * cap, 20);
  });
  a.joint(rotor, hub, axis);
  blades(a, rotor, disk, {
    radius: r,
    root: 0.89 * cap,
    count: p.liftBlades,
    chord: (r * p.liftChord) / 100,
    pitch: 16,
    twist: 23,
    sweep: 13,
    cone: 0,
    phase: spin * 19,
    spin,
    tips: true,
    type: "PropellerBlade",
  });
}
