import {
  rotateVector,
  type AssetRig,
  type MotionQuat as Q,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import { performanceLayer } from "../synthesis/performance";
import {
  add,
  clamp,
  arc,
  euler,
  inverse,
  length,
  multiply,
  rest,
  scale,
  slerp,
  sub,
  unit,
  zero,
} from "./geometry";
import { solveLinks } from "./links";

/** Seat target independent of any vehicle builder. Coordinates in local metres,
 * +Z facing forward, +Y up. The occupant is carried by this frame, not by
 * either an animated prop or the terrain under it. */
export interface SeatedContact {
  /** Point of contact on top of the cushion. */
  readonly support: V;
  /** Floor, underside of roof and longitudinal footwell limit. */
  readonly floor: number;
  readonly ceiling: number;
  readonly toeStop: number;
  /** Absent on passenger seats. The wheel lies in the plane spanned by
   * local X and up, with lock radians of rotation at full right input. */
  readonly steering?: {
    readonly hub: V;
    readonly radius: number;
    readonly up: V;
    readonly lock: number;
  };
}

/** One contact path. The clock is actual, unwrapped column travel, not
 * elapsed time. A reversed command follows the very same path backwards.
 * @param lock - Signed excursion in radians at full positive input.
 * @returns A side-specific sampler: hand angle relative to its own end
 * of the horizontal diameter, and release weight (0 means fully locked). */
export function compileWheelTransfer(lock: number) {
  if (!Number.isFinite(lock)) throw RangeError("Invalid wheel limit");
  const limit = Math.abs(lock);
  // Hold the ordinary driving arc with both hands. Beyond it, aim
  // for quarter-turn strokes and make the ends land between releases.
  // One whole pair of strokes resets the two grips; use exactly twice
  // the pitch even for short custom locks, never a wrapped wheel phase.
  const direct = 0.3;
  const stroke = limit - direct;
  const passes =
    limit < 1.5 ? 0 : Math.max(Math.ceil(stroke / 2), Math.round(stroke / (Math.PI * 0.5)));
  const pitch = passes ? stroke / passes : 1;
  // ~24 degrees above horizontal at the standard lock. At other ratios,
  // adjust the initial spread to leave room for both wrists in the cross.
  const restAngle = passes ? clamp(2.02 - pitch, 0.1, 0.91) : 0.42;
  return (sign: -1 | 1, steering: number) => {
    const travel = steering * lock;
    const initial = sign * restAngle;
    if (!passes) return { angle: initial + travel, release: 0 };
    // The descending hand goes first. Only one hand can release in a
    // pass; for the first and last 10% of each, both stay locked.
    const direction = travel < 0 ? -1 : 1;
    const step = (Math.abs(travel) - direct) / pitch;
    const offset = sign === direction ? 1 : 0;
    const complete = Math.max(0, Math.floor((step - offset) / 2));
    const t = clamp((step - offset - complete * 2 - 0.1) / 0.8);
    // Zero endpoint velocity relative to the rim at release and catch.
    const advance = t * t * (3 - 2 * t);
    const release = 16 * t * t * (1 - t) * (1 - t);
    return { angle: initial + travel - direction * 2 * pitch * (complete + advance), release };
  };
}

/** @param rig - Parent-first human with metre-based bind positions.
 * @param crown - Actual maximum model Y including hair, in bind metres.
 * @param seat - The installed cushion and its available clearance.
 * @returns Constant mount transform and absolute animation samples. No scene,
 * controller or producer callback is required after compilation. */
export function compileSeatedContact(rig: AssetRig, crown: number, seat: SeatedContact) {
  const joints = new Map(rig.joints.map(({ id, at }, index) => [id, { index, at }]));
  const joint = (id: string) => {
    const item = joints.get(id);
    if (!item) throw Error("Missing seated joint: " + id);
    return item;
  };
  const hips = joint("hips").at;
  const lift = (rig.stature ?? crown) * 0.053;
  // One uniform scale leaves all bones and the inverse bind palette intact.
  // Seat registration is independent of shoe height or the local root offset.
  const size = Math.min(1, (seat.ceiling - seat.support[1]) / (crown - hips[1] + lift));
  if (
    !Number.isFinite(size) ||
    size < 0.51 ||
    seat.floor >= seat.support[1] ||
    seat.toeStop <= seat.support[2]
  )
    throw RangeError("Insufficient seated clearance");
  const origin = sub(add(seat.support, [0, lift * size, 0]), scale(hips, size));
  const local = (point: V) => scale(sub(point, origin), 1 / size);
  const base: Q[] = rig.joints.map(() => rest);
  const translations = rig.joints.map(() => zero);
  const face = {};
  const wheel = seat.steering;
  const handoff = compileWheelTransfer(wheel?.lock ?? 0);
  const tilt = wheel ? euler([Math.atan2(wheel.up[2], wheel.up[1]), 0, 0]) : rest;
  const towardDriver: V = wheel ? [0, wheel.up[2], -wheel.up[1]] : zero;
  const arms = (["left", "right"] as const).map((side) => {
    // The character rig faces +Z; its anatomical left is positive X.
    const sign: -1 | 1 = side === "left" ? 1 : -1;
    const thigh = joint(side + "Thigh"),
      knee = joint(side + "Shin"),
      foot = joint(side + "Foot");
    const upper = sub(knee.at, thigh.at),
      lower = sub(foot.at, knee.at);
    const y = local([0, seat.floor, 0])[1] + foot.at[1] + 0.012;
    const drop = y - thigh.at[1];
    // Stop before hyperextension. Taller seat pedestals reserve more of the
    // available leg length for the drop and less for forward displacement.
    const reach = Math.sqrt(
      Math.max(0, ((length(upper) + length(lower)) * 0.967) ** 2 - drop ** 2),
    );
    const dz = Math.min(reach, (seat.toeStop - seat.support[2]) / size - 0.205);
    const leg = solveLinks(
      { upper, lower, flex: 2.68, bindPole: [0, 0, 1] },
      [sign * 0.022, drop, dz],
      [0, 0, 1],
    );
    base[thigh.index] = leg.rotation;
    base[knee.index] = leg.hinge;
    base[foot.index] = inverse(multiply(leg.rotation, leg.hinge));
    // Reuse the motion pack's thumb opposition, phalanx curls and handedness.
    const grip = performanceLayer(
      { kind: "grip", id: "hold", side, curl: wheel ? 0.72 : 0.13 },
      1,
      1,
    )(0, 0);
    // Two existing grip layers, compiled only once. The free fingers
    // soften on withdrawal and reclose before the next stroke, instead
    // of a rigid fist corkscrewing through the other wrist.
    const open = wheel
      ? performanceLayer(
          { kind: "grip", id: "release", side, curl: 0.19, spread: 0.15 },
          1,
          1,
        )(0, 0).rotations
      : undefined;
    const fingers = Object.entries(grip.rotations ?? {}).map(([id, angles]) => {
      const index = joint(id).index;
      const closed = euler(angles);
      base[index] = closed;
      const loose = open?.[id];
      return { index, closed, relaxed: loose ? euler(loose) : closed };
    });
    const shoulder = joint(side + "UpperArm"),
      elbow = joint(side + "Forearm"),
      hand = joint(side + "Hand");
    const chain = {
      upper: sub(elbow.at, shoulder.at),
      lower: sub(hand.at, elbow.at),
      flex: 2.64,
      bindPole: [0, 0, -1] as const,
    };
    // A wrist centred on the rim leaves the fingers hanging beyond it.
    // Register the root of the curled middle finger, slightly into the palm.
    const neutral = sub(joint(side + "Middle1").at, hand.at);
    const offset: V = [-sign * 0.017, 0, 0];
    const grasp = add(neutral, offset);
    return (angles: Q[], steering: number) => {
      let palm: V, turn: Q;
      if (wheel) {
        const { angle, release } = handoff(sign, steering);
        const radial = add([sign * Math.cos(angle), 0, 0], scale(wheel.up, sign * Math.sin(angle)));
        // The leading hand reaches over the other wrist; the following
        // hand pulls back across the hub, not through the crossing arm.
        // A smaller yoke also needs a smaller radial clearance. Neither
        // hand inherits the column transform a second time.
        const above = sign * steering * wheel.lock < 0;
        const reach =
          wheel.radius +
          (above ? Math.min(0.055, 0.35 * wheel.radius) : -Math.min(0.112, 0.7 * wheel.radius)) *
            release;
        const lift = scale(towardDriver, (above ? 0.066 : 0.052) * release);
        palm = local(add(wheel.hub, add(lift, scale(radial, reach))));
        turn = multiply(tilt, euler([-Math.PI / 2, 0, angle]));
        if (release > 0)
          for (const { index, closed, relaxed } of fingers)
            angles[index] = slerp(closed, relaxed, release);
      } else {
        // Passenger rests both hands on the lap, not on a second invisible wheel.
        palm = add(hips, [sign * 0.146, 0.11, 0.282]);
        turn = euler([-Math.PI / 2, -sign * 0.17, 0]);
      }
      let target = sub(palm, rotateVector(grasp, turn));
      // Crossing with both elbow poles down would leave the palms
      // correctly placed but the forearms passing through one another. Bring
      // the upper pole to horizontal, never up across the horizon.
      const over = wheel ? clamp((-sign * wheel.lock * steering) / (Math.PI / 2)) : 0;
      const pole: V = [sign * (wheel ? 0.12 + over * 0.5 : 0.4), -1 + over, -0.38];
      let result = solveLinks(chain, sub(target, shoulder.at), pole);
      if (wheel) {
        // Turning the entire palm rigidly with the column would kink
        // the wrist at crossover. Roll part way toward the solved
        // forearm, preserving the *same knuckle* in the wheel frame.
        // A single second solve, never an unbounded iterative IK loop.
        const forearm = sub(sub(target, shoulder.at), rotateVector(chain.upper, result.rotation));
        const knuckle = sub(palm, rotateVector(offset, turn));
        const heading = rotateVector(neutral, turn);
        const roll = arc(unit(heading, zero), unit(forearm, zero));
        turn = multiply(slerp(rest, roll, 0.45), turn);
        target = sub(knuckle, rotateVector(neutral, turn));
        result = solveLinks(chain, sub(target, shoulder.at), pole);
      }
      angles[shoulder.index] = result.rotation;
      angles[elbow.index] = result.hinge;
      angles[hand.index] = multiply(inverse(multiply(result.rotation, result.hinge)), turn);
      return size * result.residual;
    };
  });
  return {
    origin,
    size,
    /** @param steering - Signed rack input, not a wrapped wheel-turn phase.
     * @returns Parent-local GPU palette and worst grip reach error in metres. */
    sample(steering: number) {
      if (!Number.isFinite(steering) || Math.abs(steering) > 1)
        throw RangeError("Invalid steering");
      const rotations = base.slice();
      let residual = 0;
      for (const arm of arms) residual = Math.max(residual, arm(rotations, steering));
      return { rotations, translations, face, residual };
    },
  };
}
