import type { Bike } from "./assembly";
import { sides, hand, mix, move, spring, type V } from "./forms";

/** @param t - Single static frame. @returns Nothing. All styles share the
 * swing pivot, headstock and contact plane. Only the paths joining them
 * change. A step-through needs a low central bridge instead of a top beam. */
export function chassis(t: Bike) {
  const { p, d } = t,
    r = p.railSize / 2000;
  // Keep the axis at least 80 mm above the case bottom and 35 mm
  // above the rear axle so the arms slope down towards the wheel.
  // The backbone meets the seat rails just below the cushion.
  const pivot: V = [0, Math.max(d.lower + 0.08, d.rear.r + 0.035), d.back + 0.036];
  const crown: V = [0, d.crown, d.neck],
    socket: V = [0, d.seat - 0.095, d.rider];
  const x = Math.max(0.087, p.engineWidth * 0.38);
  t.group("frame", "Frame", pivot);
  t.rod(
    "frame.pivot",
    "SwingPivot",
    "trim",
    move(pivot, -x - 0.026),
    move(pivot, x + 0.026),
    0.039,
  );
  t.rod("frame.head", "SteeringHead", "frame", move(crown, 0, -0.133), crown, 0.049);
  if (p.frame === "spine") t.rod("frame.spine", "Backbone", "frame", socket, crown, 2 * r);
  for (const s of sides) {
    const name = "frame." + hand(s);
    const a = move(pivot, s * x),
      b = move(crown, s * 0.039, -0.086),
      c = move(socket, s * x);
    const bottom: V = [s * x, d.lower, d.ahead - 0.055];
    t.group(name, "FrameSide", a);
    t.rod(name + ".post", "FrameTube", "frame", a, c, r);
    if (p.frame === "twinSpar") {
      const end = move(b, 0, -0.025);
      t.part(name + ".spar", "FrameSpar", mix(a, end), ["alloy"], (m) => {
        m.beam("alloy", a, end, r * 2.25, 0.095);
      });
    } else if (p.frame === "trellis") {
      // Alternate fifth points on opposing rails. A Warren truss has
      // repeated triangular bays; one long diagonal would leave daylight.
      t.rod(name + ".top", "FrameTube", "frame", c, b, r);
      const q = move(b, 0, -0.108);
      t.rod(name + ".lower", "FrameTube", "frame", a, q, r);
      let last = a;
      for (let i = 1; i <= 5; i++) {
        const next = i % 2 ? mix(c, b, i / 5) : mix(a, q, i / 5);
        t.rod(name + ".web" + String(i), "FrameBrace", "frame", last, next, r * 0.69);
        last = next;
      }
    } else if (!d.step && p.frame !== "spine") t.rod(name + ".tank", "FrameTube", "frame", c, b, r);
    if (p.frame === "cradle" || p.frame === "spine" || d.step)
      t.tube(
        name + ".down",
        "FrameTube",
        "frame",
        [a, [s * x, d.lower, d.back], bottom, move(bottom, 0, 0.085, 0.024), b],
        r,
      );
    const end: V = [s * 0.085, d.tailTop - 0.101, d.tail + 0.084];
    // Follow the actual kick under the tail; a straight diagonal
    // through the rider would protrude through a steep saddle.
    t.tube(
      name + ".seat",
      "SeatRail",
      "hub",
      [c, [s * 0.085, d.seat - 0.087, d.seatBack], end],
      r * 0.75,
    );
    const axle = move(d.rear.at, s * d.rear.leg);
    if (s < 0 || p.swing !== "single") {
      // A single-sided swingarm is drawn 85 mm wide instead of the
      // paired 51 mm members. This is visual stock, not a stiffness claim.
      const arm = p.swing === "single" ? 0.085 : 0.051;
      t.part(name + ".arm", "SwingArm", mix(axle, a), ["alloy"], (m) => {
        m.beam("alloy", axle, a, arm, arm * 1.24);
      });
      if (p.swing === "triangular")
        t.tube(name + ".brace", "SwingBrace", "frame", [axle, mix(c, a, 0.49), a], r);
    }
    if (p.shock === "twin")
      shock(t, name, mix(axle, [axle[0], a[1], a[2]], 0.19), [
        axle[0],
        end[1],
        (end[2] + c[2]) / 2,
      ]);
    if (p.crashBars) {
      const side = s * (p.engineWidth / 2 + 0.126);
      t.tube(
        name + ".protection",
        "CrashBar",
        "trim",
        [
          a,
          [side, d.lower + 0.06, d.crank],
          [side, d.lower + 0.07, d.ahead - 0.05],
          [side, d.upper - 0.065, d.ahead - 0.012],
          b,
        ],
        0.016,
      );
    }
    // The foot control is measured from the bay, not the overall bike.
    // Forward controls sit just aft of the front wheel reserve; boards
    // follow the crank so they move back on a step-through.
    const z = {
      mid: d.back + 0.14,
      rearSet: d.back - 0.01,
      forward: d.ahead - 0.09,
      boards: d.crank,
    }[p.footrest];
    const peg: V = [s * (p.engineWidth / 2 + 0.06), d.lower + 0.105, z];
    t.rod(name + ".pegArm", "FootrestBracket", "alloy", a, peg, 0.016);
    if (p.footrest === "boards")
      t.box(
        name + ".peg",
        "FootBoard",
        "rubber",
        peg,
        [0.136, 0.024, Math.min(0.4, d.bay * 0.75)],
        2,
        true,
      );
    else t.rod(name + ".peg", "FootPeg", "rubber", peg, move(peg, s * 0.105), 0.016);
    t.port(name + ".peg", "footrest", move(peg, s * (p.footrest === "boards" ? 0 : 0.055), 0.016));
    if (p.passenger) {
      const at: V = [s * (d.rear.leg + 0.068), d.rear.r + 0.1, d.back - 0.093];
      t.rod(name + ".support", "FootrestBracket", "alloy", c, at, 0.012);
      t.rod(name + ".rearPeg", "FootPeg", "rubber", at, move(at, s * 0.085), 0.014);
    }
  }
  if (p.shock === "monoshock")
    shock(t, "frame", move(pivot, 0, 0, -0.09), [0, d.seat - 0.097, d.back + 0.135]);
  if (d.step)
    t.box(
      "frame.floor",
      "Floorboard",
      "rubber",
      [0, d.lower + 0.041, d.crank + d.bay * 0.36],
      [0.36, 0.045, d.bay * 0.6],
      2,
      true,
    );
  if (p.skid)
    t.box(
      "frame.plate",
      "SkidPlate",
      "alloy",
      [0, p.clearance + 0.014, d.crank],
      [p.engineWidth * 0.93, 0.028, d.bay * (d.step ? 0.42 : 0.72)],
      2,
      true,
    );
  // Put the shoe on the road, never below it. The inclined round tube
  // terminates above the plate by more than its cross-section radius.
  if (p.stand !== "none")
    for (const s of sides) {
      if (p.stand === "side" && s > 0) continue;
      const name = "frame." + hand(s) + "Stand";
      const foot: V = [s * (p.stand === "side" ? 0.35 : 0.177), 0.018, d.back + 0.1];
      t.rod(name, "Stand", "hub", move(pivot, s * x), foot, 0.014);
      t.box(name + ".shoe", "StandFoot", "rubber", move(foot, 0, -0.01), [0.053, 0.016, 0.082]);
    }
  fork(t, crown);
}

/** @param t - Assembly. @param parent - Side rail or common spine.
 * @param a - Swing eye. @param b - Upper eye, same x. @returns Nothing.
 * The outer third at each end remains exposed on the damper shaft. */
function shock(t: Bike, parent: string, a: V, b: V) {
  const id = parent + ".shock";
  t.rod(id, "Damper", "trim", a, b, 0.019);
  t.part(id + ".coil", "Spring", mix(a, b), ["coil"], (m) => {
    spring(m, "coil", mix(a, b, 0.18), mix(a, b, 0.84), 0.036, t.p.coilCount);
  });
}

/** @param t - Assembly. @param crown - Steering axis top centre.
 * @returns Nothing. The telescopic sleeve can be installed above or below
 * the polished stanchion. Girder links and springers use the same axis. */
function fork(t: Bike, crown: V) {
  const { p, d } = t,
    r = p.legSize / 2000,
    spread = d.front.leg;
  t.group("fork", "Fork", crown);
  for (const n of [0, 1]) {
    const at = mix(crown, d.front.at, n * 0.19);
    t.box(
      "fork.clamp" + String(n),
      "TripleClamp",
      "hub",
      at,
      [2 * spread + 2 * r, 0.032, 0.081],
      2,
      true,
    );
  }
  for (const s of sides) {
    const name = "fork." + hand(s),
      a = move(d.front.at, s * spread),
      b = move(crown, s * spread);
    // Use a fractional sleeve split so long rakes retain the polished
    // inner leg. Inverting the fork swaps which end gets the larger sleeve.
    // The gaiter also switches sides of this same seal, not world up.
    const cut = p.fork === "inverted" ? 0.47 : 0.43;
    const inverted = p.fork === "inverted";
    // Leave 22% of the fork length empty inside the closed sleeve,
    // beyond the 16.5% hard stop. Otherwise compression punches the
    // polished leg through the crown (or through the lower axle boss).
    // Only the hidden end changes; retain the sealed parent datum.
    t.rod(
      name,
      "Stanchion",
      "trim",
      inverted ? a : mix(a, b, 0.22),
      inverted ? mix(a, b, 0.78) : b,
      r * 0.86,
      2,
      mix(a, b),
    );
    t.rod(
      name + ".slider",
      "ForkSlider",
      "fork",
      inverted ? mix(a, b, cut) : a,
      inverted ? b : mix(a, b, cut),
      r * 1.18,
    );
    if (p.fork === "girder" || p.fork === "springer") {
      const c = move(a, 0, 0.04, 0.068),
        e = move(b, 0, -0.07, 0.087);
      t.tube(name + ".link", "ForkLink", "frame", [a, c, e, b], r * 0.63);
      if (p.fork === "springer")
        t.part(name + ".coil", "Spring", mix(c, e, 0.77), ["trim"], (m) => {
          spring(m, "trim", mix(c, e, 0.61), e, r * 1.28, p.coilCount);
        });
    }
    const pos = mix(a, b, cut);
    t.rod(name + ".seal", "ForkSeal", "black", pos, move(pos, 0, 0.012), r * 1.36, 1);
    if (p.forkGaiters)
      t.part(
        name + ".boot",
        "ForkBoot",
        mix(a, b, inverted ? 0.32 : 0.58),
        ["rubber"],
        (m) => {
          const dir = inverted ? -1 : 1;
          const n = m.level === 0 ? 11 : 1;
          for (let i = 0; i < n; i++)
            m.rod(
              "rubber",
              mix(a, b, cut + (dir * 0.26 * i) / n),
              mix(a, b, cut + (dir * 0.26 * (i + 0.88)) / n),
              r * 1.4,
              10,
            );
        },
        1,
      );
    // A single brake hose hugs the trailing edge instead of floating in
    // front of the lamp. Keep its routing independent of the control bar.
    if (p.frontBrake === "twinDisc" || s < 0)
      t.tube(
        name + ".line",
        "BrakeHose",
        "rubber",
        [move(a, 0, 0, -0.1), move(a, 0, 0.15, -0.106), move(b, 0, -0.1, -0.043), crown],
        0.004,
        1,
      );
  }
}
