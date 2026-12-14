import {
  rotateVector,
  type AssetRig,
  type MotionQuat as Q,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import { performanceLayer } from "../synthesis/performance";
import { add, clamp, euler, inverse, length, multiply, rest, scale, sub, zero } from "./geometry";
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
  const arms = (["left", "right"] as const).map((side) => {
    // The character rig faces +Z; its anatomical left is positive X.
    const sign = side === "left" ? 1 : -1;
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
    for (const [id, angles] of Object.entries(grip.rotations ?? {}))
      base[joint(id).index] = euler(angles);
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
    const grasp = add(sub(joint(side + "Middle1").at, hand.at), [-sign * 0.017, 0, 0]);
    return (angles: Q[], steering: number) => {
      let palm: V, turn: Q;
      if (wheel) {
        // Follow the column exactly in the central range. At deep lock the
        // rim slides through the grips instead of crossing arms through one
        // another. The sliding contact is still on the tilted ring.
        const a = clamp(wheel.lock * steering, -0.96, 0.96) + sign * 0.33;
        const radial = add([sign * Math.cos(a), 0, 0], scale(wheel.up, sign * Math.sin(a)));
        palm = local(add(wheel.hub, scale(radial, wheel.radius)));
        turn = multiply(
          euler([Math.atan2(wheel.up[2], wheel.up[1]), 0, 0]),
          euler([-Math.PI / 2, 0, a]),
        );
      } else {
        // Passenger rests both hands on the lap, not on a second invisible wheel.
        palm = add(hips, [sign * 0.146, 0.11, 0.282]);
        turn = euler([-Math.PI / 2, -sign * 0.17, 0]);
      }
      const target = sub(palm, rotateVector(grasp, turn));
      const result = solveLinks(chain, sub(target, shoulder.at), [sign * 0.4, -1, -0.38]);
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
