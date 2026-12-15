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

/** Mutable support state belongs to one actor, never to the shared cycle. */
interface Plant {
  /** World-space stance anchor. Empty once the shoe starts to swing. */
  anchor?: Pick<SoleFrame, "x" | "z">;
  /** Last correction in actor metres. Release this *offset*
   * rather than following a stale world point through the next swing. */
  offset: V;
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
    const plant: Plant = { offset: zero, age: 1 };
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
  let effort = 0;

  /** Drop stale anchors on a teleport, jump, changed deck or vehicle transfer. */
  function reset() {
    effort = 0;
    for (const { plant } of legs) {
      delete plant.anchor;
      plant.age = 1;
      plant.offset = zero;
    }
  }

  /** @param source - Shared-phase walk/run sample. Left midstance at 0, right at 0.5.
   * @param at - Accepted world pose plus normalised cycle and run blend, both [0,1].
   * @param change - Signed pace increment in m/s over the last tick, not acceleration.
   * @param dt - Elapsed seconds, not a render-frame estimate.
   * @returns A fresh corrected pose; source and shared clips are never mutated. */
  function solve(
    source: Pose,
    at: SoleFrame & { phase: number; run: number },
    change: number,
    dt: number,
  ): Pose {
    if (!(dt > 0 && dt <= 0.1)) {
      reset();
      return source;
    }
    // Only a gradual pace change recruits new contacts. A plant that
    // started during the transfer must finish its stance and release before
    // handing back the unmodified steady-state palette.
    const transferring = Math.abs(change) > 1e-6;
    const follow = 1 - Math.exp(-dt / 0.063);
    effort += (clamp(change / (dt * 14), -1, 1) - effort) * follow;
    const brace = Math.abs(effort);
    if (!transferring && brace < 0.001 && legs.every(({ plant }) => plant.age >= 0.083)) {
      reset();
      return source;
    }
    const pelvis = add(root.at, source.translations[root.index] ?? zero);
    const basis = source.rotations[root.index] ?? rest;
    // Reserve a little more depth for the loaded knee. The lateral carrier
    // changes sign exactly at the exchange of support, not on a key press.
    const shift = leg * 0.023 * Math.cos(2 * Math.PI * at.phase) * brace;
    let drop = leg * 0.026 * brace;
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
        (transferring || plant.anchor) &&
        distance <= width &&
        ankle[1] - foot.at[1] < 0.026 * span
      ) {
        const [x, , z] = rotateVector(ankle, world);
        const anchor = (plant.anchor ??= { x: at.x + x, z: at.z + z });
        const offset = rotateVector([anchor.x - at.x - x, 0, anchor.z - at.z - z], inverse(world));
        // Yield to overlarge displacements (blocked or redirected steps)
        // instead of hyperextending a knee.
        const limit = span * 0.23;
        const fade = 1 - ease((length(offset) - limit) / limit);
        plant.offset = scale(offset, fade);
        plant.age = 0;
      } else {
        delete plant.anchor;
        plant.age += dt;
        release = 1 - ease(plant.age / 0.083);
      }
      const target = add(ankle, scale(plant.offset, release));
      const [x, y, z] = sub(add(hip, [shift, 0, 0]), target);
      const reach = span * (1 - 0.01 * brace);
      drop = Math.max(drop, y - Math.sqrt(Math.max(0, reach * reach - x * x - z * z)));
      return { hip, target, orientation: footQ };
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
    // The spine pitches into acceleration or rocks back during braking,
    // and the hands follow via the arm chains from the original gait sample.
    for (const part of [spine, chest]) {
      const lean = euler([0.055 * effort, 0, 0]);
      rotations[part.index] = multiply(lean, source.rotations[part.index] ?? rest);
    }
    return { ...source, rotations, translations };
  }
  return { solve, reset };
}
