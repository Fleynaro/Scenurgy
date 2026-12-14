import type { MotionPath, MotionProp, MotionTrack, MotionValue } from "@scenurgy/asset-sdk";
import { actor, arc, fit, paint, prop, reach, world } from "./authoring";
import { accent, travel } from "./duet-staging";
import { flight, plants, sides } from "./stunt-tracks";

/** @param id - Independently addressable performer in the preview.
 * @param duration - Shared length in seconds. All actors start at zero.
 * @param mark - Floor X, Z in reference metres and yaw in radians.
 * @param tracks - Independent score in that performer's floor frame.
 * @param props - Optional equipment local to this performer.
 * @returns An SDK actor prop. Only the placement and the common clock link
 * the performances. No actor reads another player's solved joints. */
export function performer(
  id: string,
  duration: number,
  mark: readonly [number, number, number],
  tracks: readonly MotionTrack[],
  props: readonly MotionProp[] = [],
): MotionProp {
  const [x, z, yaw] = mark;
  return {
    ...prop(id, "actor", [1, 1, 1], paint.sea, fit(world(x, 0, z)), [0, yaw, 0]),
    actor: { version: 1, duration, tracks, props, seed: 4152 },
  };
}

/** @param value - Scalar in channel units as a function of normalized time.
 * @param spans - Chord count. A hundred includes all whole percentage beats.
 * @returns Editable keys, sampled only at authoring time. In particular,
 * retargeting a path changes its scale without resampling its clock. */
export function curve(value: (t: number) => number, spans = 100): MotionValue {
  return {
    ease: "linear",
    keys: Array.from({ length: spans + 1 }, (_, i) => [i / spans, value(i / spans)]),
  };
}

/** @param t - Current phase. @param start - Last phase before movement.
 * @param end - First phase at rest. @returns Clamped cubic progress in [0,1]. */
export function ease(t: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

/** @param duration - Total seconds.
 * @param centre - Phase at the top of the jump.
 * @param airtime - Seconds between toe-off and return to the same mark.
 * @param tuck - Extra knee lift, in reference metres.
 * @param spread - Outward travel per ankle at the apex, in reference metres.
 * @returns A leg and pelvis phrase. The existing ballistic sampler fixes
 * the rise. Actor-relative ankles cancel compression outside flight while
 * separate pins describe only the two intervals supported by the floor. */
export function jump(
  duration: number,
  centre: number,
  airtime: number,
  tuck: number,
  spread = 0,
): MotionTrack[] {
  const lift = centre - airtime / (2 * duration),
    land = centre + airtime / (2 * duration);
  const load = lift - 0.075,
    recoil = land + 0.073;
  // Maintain a little knee flexion at both ends of flight. Compression and
  // recoil use the exact opposite ankle path to avoid moving the soles.
  const height = flight(airtime, lift, land, -0.069, -0.069);
  if (typeof height !== "object" || !("keys" in height)) throw Error("Expected sampled flight");
  const rise: MotionValue = {
    ease: "linear",
    keys: [
      [lift - 0.16, -0.088],
      [load, -0.268],
      ...height.keys,
      [recoil, -0.294],
      [land + 0.16, -0.08],
    ],
  };
  const ankles = sides.map(([side, s]) => {
    const swing: MotionPath = [
      accent(lift, centre, land, s * 0.105, s * (0.105 + spread)),
      {
        ease: "linear",
        keys: rise.keys.map(([t, y]) => [
          t,
          0.0755 +
            (t >= lift && t <= land
              ? 0.069 + tuck * Math.sin((Math.PI * (t - lift)) / (land - lift)) ** 2
              : -y),
        ]),
      },
      accent(lift, centre, land, -0.006, -0.086),
    ];
    return reach(side + "Air", side + "Foot", fit(actor(...swing)), {
      turn: [accent(lift, centre, land, 0, 0.21), 0, 0],
    });
  });
  return [
    travel([0, rise, 0]),
    ...ankles,
    ...plants("launch", { duration: lift * duration }),
    ...plants("land", { start: land * duration }),
  ];
}

/** @param centre - Phase of maximum arm opening.
 * @param sign - Which hand leads, mirrored between performers.
 * @returns A diagonal from trailing hand to leading hand with a delayed
 * follow-through, suitable for a jump or a change of balance. */
export function fan(centre: number, sign: number): MotionTrack {
  const rotations: Record<string, MotionPath> = {};
  for (const [side, s] of sides) {
    const peak = centre - 0.03 * s * sign;
    rotations[side + "UpperArm"] = [
      arc([peak - 0.22, -0.16], [peak - 0.135, 0.64], [peak, -0.68], [peak + 0.21, -0.12]),
      0,
      accent(peak - 0.14, peak, peak + 0.21, 0.21 * s, 2 * s + 0.68 * sign),
    ];
    rotations[side + "Forearm"] = [accent(peak - 0.1, peak, peak + 0.18, -0.81, -0.14), 0, 0];
  }
  return { kind: "pose", id: "fan", rotations };
}
