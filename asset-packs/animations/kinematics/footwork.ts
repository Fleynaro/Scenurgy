import {
  rotateVector,
  type MotionFrame,
  type MotionVec as V,
  type RigJoint,
} from "@scenurgy/asset-sdk";
import {
  add,
  clamp,
  ease,
  euler,
  inverse,
  length,
  multiply,
  rest,
  scale,
  sub,
  zero,
} from "./geometry";
import { solveLinks } from "./links";

/** Local skinning palette, with world locomotion applied once by the host. */
type Pose = Pick<MotionFrame, "rotations" | "translations" | "face">;

/** Absolute (not floating origin) metres, +Z forward, heading towards +X. */
interface SoleFrame {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** Shortest angular error, in radians, including across the signed π seam. */
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** @param heading - Last accepted yaw, radians.
 * @param goal - Requested heading in the same frame.
 * @param dt - Fixed step in seconds.
 * @returns A bounded facing and a *pre-sweep* horizontal pace multiplier.
 * The host still owns collisions. A rapid reversal trades translation for
 * steps, not an instantaneous backwards slide followed by a rotating body.
 * At 90° the first steps brake, then open out along the exit tangent. */
export function turnStride(heading: number, goal: number, dt: number) {
  const delta = wrap(goal - heading);
  // A half-turn takes about 0.55 s. The outer 15° are ordinary steering;
  // above 124° the actor should change support before departing.
  const sweep = Math.max(0, dt) * turnRate;
  return {
    yaw: heading + clamp(delta, -sweep, sweep),
    pace: 1 - ease((Math.abs(delta) - 0.37) / 1.8),
  };
}

const turnRate = 5.7;

/** Mutable support state belongs to one actor, never to the shared cycle. */
interface Plant {
  /** World-space stance anchor. Empty once the shoe starts to swing. */
  anchor?: SoleFrame;
  /** Last correction in actor metres and radians. Release this *offset*
   * rather than following a stale world point through the next swing. */
  offset: V;
  yaw: number;
  /** Seconds since the last stance frame. */
  age: number;
}

/** @param joints - Installed human bind palette, in metres.
 * @returns An actor-local, fixed-step transfer and foot contact pass for
 * level strides. Invoke once per accepted tick, never per draw. A solver
 * updates the two legs and pelvis, not the collision capsule or world root. */
export function compileFootwork(joints: readonly RigJoint[]) {
  /** @param id - Required anatomical role. @returns Bind point and palette index. */
  function joint(id: string) {
    const index = joints.findIndex((j) => j.id === id);
    const bind = joints[index];
    if (!bind) throw RangeError("Missing footwork joint: " + id);
    return { ...bind, index };
  }
  const root = joint("hips"),
    spine = joint("spine"),
    chest = joint("chest");
  const legs = ["left", "right"].map((side, index) => {
    const thigh = joint(side + "Thigh"),
      shin = joint(side + "Shin"),
      foot = joint(side + "Foot");
    if (
      root.parent !== -1 ||
      thigh.parent !== root.index ||
      shin.parent !== thigh.index ||
      foot.parent !== shin.index
    )
      throw RangeError("Expected direct human leg chains");
    const upper = sub(shin.at, thigh.at),
      lower = sub(foot.at, shin.at);
    const pole: V = [0, 0, 1];
    const plant: Plant = { offset: zero, yaw: 0, age: 1 };
    return {
      thigh,
      shin,
      foot,
      plant,
      pole,
      mid: index / 2,
      origin: sub(thigh.at, root.at),
      span: length(upper) + length(lower),
      chain: { upper, lower, flex: 2.68, bindPole: pole },
    };
  });
  const leg = root.at[1] - joint("leftFoot").at[1];
  let spin = 0,
    effort = 0;

  /** Drop stale anchors on a teleport, jump, changed deck or vehicle transfer. */
  function reset() {
    spin = effort = 0;
    for (const { plant } of legs) {
      delete plant.anchor;
      plant.age = 1;
      plant.offset = zero;
      plant.yaw = 0;
    }
  }

  /** @param source - Shared-phase walk/run sample. Left midstance at 0, right at 0.5.
   * @param at - Accepted world pose plus normalised cycle and run blend, both [0,1].
   * @param movement - Accepted yaw increment (radians) and signed pace increment (m/s), plus rest flag.
   * @param dt - Elapsed seconds, not a render-frame estimate.
   * @returns A fresh corrected pose; source and shared clips are never mutated. */
  function solve(
    source: Pose,
    at: SoleFrame & { phase: number; run: number },
    movement: { turn: number; acceleration: number; still: boolean },
    dt: number,
  ): Pose {
    if (!(dt > 0 && dt <= 0.1)) {
      reset();
      return source;
    }
    // Filter angular velocity and effort over a fraction of one step.
    // ±14 m/s² brackets the game's short walk/run ramp, not a gravity scale.
    const follow = 1 - Math.exp(-dt / 0.063);
    spin += (clamp(movement.turn / (dt * turnRate), -1, 1) - spin) * follow;
    effort += (clamp(movement.acceleration / (dt * 14), -1, 1) - effort) * follow;
    const pivot = Math.abs(spin);
    const brace = Math.max(pivot, Math.abs(effort));
    // Return to the unmodified breathing loop only after the release tail.
    const active = brace >= 0.001 || Math.abs(movement.acceleration) > 1e-6;
    if (!active && legs.every(({ plant }) => plant.age >= 0.083)) {
      reset();
      return source;
    }
    const pelvis = add(root.at, source.translations[root.index] ?? zero);
    const basis = source.rotations[root.index] ?? rest;
    // Reserve a little more depth for the loaded knee. The lateral carrier
    // changes sign exactly at the exchange of support, not on a key press.
    const shift = leg * (0.023 * Math.cos(2 * Math.PI * at.phase) * brace + 0.016 * spin);
    let drop = leg * (0.055 * pivot + 0.026 * Math.abs(effort));
    const world = euler([0, at.yaw, 0]);
    const goals = legs.map(({ thigh, shin, foot, plant, mid, origin, chain, span }) => {
      const hip = add(pelvis, rotateVector(origin, basis));
      const upperQ = multiply(basis, source.rotations[thigh.index] ?? rest);
      const lowerQ = multiply(upperQ, source.rotations[shin.index] ?? rest);
      const footQ = multiply(lowerQ, source.rotations[foot.index] ?? rest);
      const ankle = add(
        hip,
        add(rotateVector(chain.upper, upperQ), rotateVector(chain.lower, lowerQ)),
      );
      const delta = Math.abs(at.phase - mid);
      const distance = Math.min(delta, 1 - delta);
      // Half of the existing walk/run *flat* stance durations. Never pin
      // the raised foot of a blended cycle or treat flight as a planted step.
      const width = 0.255 - 0.175 * at.run;
      let release = 1;
      if (
        (active || plant.anchor) &&
        !movement.still &&
        distance <= width &&
        ankle[1] - foot.at[1] < (plant.anchor ? 0.064 : 0.026) * span
      ) {
        const [x, , z] = rotateVector(ankle, world);
        if (!plant.anchor) {
          // If support changes twice in the release interval, catch the sole
          // where it was last corrected. Dropping the previous correction
          // in one frame would slide it across the floor on a fast reversal.
          const weight = 1 - ease(plant.age / 0.083);
          const [rx, , rz] = rotateVector(scale(plant.offset, weight), world);
          plant.anchor = { x: at.x + x + rx, z: at.z + z + rz, yaw: at.yaw + weight * plant.yaw };
        }
        const anchor = plant.anchor;
        const offset = rotateVector([anchor.x - at.x - x, 0, anchor.z - at.z - z], inverse(world));
        // Reach is measured at the hip, not by how far the *free* gait
        // sample travelled. In a planted pivot the latter can exceed half
        // a leg length while the anchor is still directly below the pelvis.
        const goal = add(ankle, offset);
        const horizontal = Math.hypot(hip[0] + shift - goal[0], hip[2] - goal[2]);
        const fade = 1 - ease((horizontal / span - 0.42) / 0.22);
        plant.offset = scale(offset, fade);
        plant.yaw = clamp(wrap(anchor.yaw - at.yaw), -0.56, 0.56) * fade;
        plant.age = 0;
      } else {
        delete plant.anchor;
        plant.age += dt;
        release = 1 - ease(plant.age / 0.083);
      }
      // At zero forward speed the base clip is idle. The free foot must
      // still lift during the half-step; double support remains untouched.
      const lift = span * 0.092 * pivot * ease((distance - 0.26) / 0.24) * (1 - at.run);
      const target = add(add(ankle, scale(plant.offset, release)), [0, lift, 0]);
      const [x, y, z] = sub(add(hip, [shift, 0, 0]), target);
      const reach = span * (1 - 0.01 * brace);
      drop = Math.max(drop, y - Math.sqrt(Math.max(0, reach * reach - x * x - z * z)));
      return { hip, target, orientation: multiply(euler([0, plant.yaw * release, 0]), footQ) };
    });
    const rotations = source.rotations.slice(),
      translations = source.translations.slice();
    const correction: V = [shift, -Math.min(drop, leg * 0.13), 0];
    translations[root.index] = add(source.translations[root.index] ?? zero, correction);
    for (const [i, { thigh, shin, foot, chain, pole }] of legs.entries()) {
      const goal = goals[i];
      if (!goal) throw Error("Missing leg goal");
      const solved = solveLinks(chain, sub(goal.target, add(goal.hip, correction)), pole);
      rotations[thigh.index] = multiply(inverse(basis), solved.rotation);
      rotations[shin.index] = solved.hinge;
      rotations[foot.index] = multiply(
        inverse(multiply(solved.rotation, solved.hinge)),
        goal.orientation,
      );
    }
    // The torso anticipates the turn; the spine pitches into acceleration
    // and the hands follow via the arm chains from the original gait sample.
    for (const part of [spine, chest]) {
      const lean = euler([0.055 * effort, 0.108 * spin, -0.067 * spin]);
      rotations[part.index] = multiply(lean, source.rotations[part.index] ?? rest);
    }
    return { ...source, rotations, translations };
  }
  return { solve, reset };
}
