import { easeUnit, jumpTiming, type JumpCue } from "./locomotion";
import { footSpeed } from "./walk";
import {
  compileLevelStride,
  compileSeatedContact,
  euler,
  inverse,
  multiply,
  slerp,
  solveLinks,
  type SeatedContact,
} from "@scenurgy/animations-pack/kinematics";
import {
  rotateVector,
  type AssetRig,
  type MotionFrame,
  type MotionQuat as Q,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";

/** The exact palette consumed by RigPlayer. No skeleton or GPU state is mutated here. */
type Pose = Pick<MotionFrame, "rotations" | "translations" | "face">;
const rest: Q = [0, 0, 0, 1],
  zero: V = [0, 0, 0];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V, w: number): V => [a[0] * w, a[1] * w, a[2] * w];
const mix = (a: V, b: V, w: number): V => add(a, scale(sub(b, a), w));

/** @param t - Clip time. @param from - Start of stroke. @param to - End.
 * @returns Saturating blend weight with stationary endpoints. */
function ease(t: number, from: number, to: number) {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

/** @param a - Earlier pose. @param b - Later pose on the same rig.
 * @param w - Unit weight. @returns A skin palette, never a blend of mesh coordinates. */
function blend(a: Pose, b: Pose, w: number): Pose {
  if (w <= 0) return a;
  if (w >= 1) return b;
  return {
    rotations: a.rotations.map((q, i) => slerp(q, b.rotations[i] ?? rest, w)),
    translations: a.translations.map((v, i) => mix(v, b.translations[i] ?? zero, w)),
    face: {},
  };
}

/** @param rig - Driver palette. @returns The same relaxed stance at either end of a transfer. */
function stance(rig: AssetRig) {
  const chest = rig.joints.findIndex((j) => j.id === "chest"),
    head = rig.joints.findIndex((j) => j.id === "head");
  const translations = rig.joints.map(() => zero);
  const relaxed = rig.joints.map((j) => (j.id.endsWith("Forearm") ? euler([-0.1, 0, 0]) : rest));
  return (seconds: number): Pose => {
    const breath = Math.sin((2 * Math.PI * seconds) / 4.2);
    const rotations = relaxed.slice();
    rotations[chest] = euler([-0.023 * breath, 0.012 * breath, 0]);
    rotations[head] = euler([0.018 * breath, 0.045 * breath, 0]);
    return { rotations, translations, face: {} };
  };
}

interface AirPose {
  /** Vertical velocity in m/s; missing while on the street or a roof. */
  readonly vy?: number;
  /** Metres to the closest support beneath the soles. */
  readonly clearance?: number;
}
interface Stride {
  /** Uniform pace, e.g. the short approach to a door. */
  (distance: number, speed: number, seconds: number, air?: AirPose): Pose;
  /** Full left-to-left period in metres for distance integration. */
  stride(speed: number): number;
  /** Share the exact walk/run blend with post-sample contact correction. */
  runWeight(speed: number): number;
  /** Blend both cycles at one shared fraction, not two unrelated footfalls. */
  atPhase(phase: number, speed: number, seconds: number, air?: AirPose, cue?: JumpCue): Pose;
}

/** A support pose: fold both leg chains around the ankle rather than
 * moving the physics body. Fit by leg length and compensate hip height so
 * the shoes remain at the support plane. */
function jumpSupport(
  rig: AssetRig,
  strength: number,
  knee: number,
  lean: number,
  arms: number,
): Pose {
  const neutral = stance(rig)(0);
  const span = (rig.stature ?? 1.73) * 0.477;
  const fold = knee * strength;
  const shift = span * (1 - Math.cos(fold / 2));
  return {
    ...neutral,
    translations: rig.joints.map((j) => (j.parent === -1 ? [0, -shift, 0] : zero)),
    rotations: rig.joints.map(({ id }, i) => {
      const side = id.startsWith("left") ? 1 : -1;
      if (id.endsWith("Thigh")) return euler([-fold * 0.5, 0, 0]);
      if (id.endsWith("Shin")) return euler([fold, 0, 0]);
      if (id.endsWith("Foot")) return euler([-fold * 0.5, 0, 0]);
      if (id.endsWith("UpperArm")) return euler([arms * strength, 0, side * 0.13 * strength]);
      if (id.endsWith("Forearm")) return euler([-0.36 * strength, 0, 0]);
      if (id === "spine" || id === "chest") return euler([lean * strength * 0.5, 0, 0]);
      return neutral.rotations[i] ?? rest;
    }),
  };
}

/** Airborne tuck settles into an extended absorption pose before contact.
 * Vertical position remains owned by the collision solver, not captured root motion. */
function airborne(rig: AssetRig, tuck: number, forward: number): Pose {
  const neutral = stance(rig)(0);
  return {
    ...neutral,
    rotations: rig.joints.map(({ id }, i) => {
      const left = id.startsWith("left"),
        side = left ? 1 : -1;
      const split = (left ? 0.16 : -0.16) * forward * tuck;
      if (id.endsWith("Thigh")) return euler([-0.22 - 0.48 * tuck + split, 0, 0]);
      if (id.endsWith("Shin")) return euler([0.35 + 1.02 * tuck + split, 0, 0]);
      if (id.endsWith("Foot")) return euler([-0.18 - 0.1 * tuck, 0, 0]);
      if (id.endsWith("UpperArm"))
        return euler([-0.27 - 0.27 * tuck + 0.12 * side * forward, 0, side * 0.32]);
      if (id.endsWith("Forearm")) return euler([-0.31 - 0.49 * tuck, 0, 0]);
      if (id === "spine") return euler([0.08 + 0.13 * tuck, 0, 0]);
      return neutral.rotations[i] ?? rest;
    }),
  };
}
// Cloned parked cars share one performer. Reuse its solved cycles when a
// handle is a few steps away, without retaining a retired scene's geometry.
const pedestrians = new WeakMap<AssetRig, Stride>();

/** @param rig - Anatomical bind landmarks from the installed performer, even
 * when the worker deliberately strips showroom clips. @returns An in-place
 * idle/walk/run sampler. Pass actual horizontal travel in metres (not input),
 * speed in m/s and elapsed seconds. A blocked walk cannot cycle indefinitely. */
export function compilePedestrian(rig: AssetRig): Stride {
  const cached = pedestrians.get(rig);
  if (cached) return cached;
  const idle = stance(rig);
  const walk = compileLevelStride(rig.joints, false, footSpeed.walk),
    run = compileLevelStride(rig.joints, true, footSpeed.run);
  const fast = (speed: number) => ease(speed, 1.8, 4.4);
  const stride = (speed: number) => 2 * (walk.step + fast(speed) * (run.step - walk.step));
  function grounded(phase: number, speed: number, seconds: number): Pose {
    if (![phase, speed, seconds].every(Number.isFinite))
      throw RangeError("Invalid pedestrian clock");
    const move = ease(speed, 0, 1.35);
    if (!move) return idle(seconds);
    const f = (Math.abs(phase) % 1) * walk.frames.length;
    const a = Math.floor(f);
    const read = ({ frames }: typeof walk) => {
      const first = frames[a],
        next = frames[(a + 1) % frames.length];
      if (!first || !next) throw RangeError("Invalid walking distance");
      return blend(first, next, f - a);
    };
    const weight = fast(speed);
    if (weight === 1) return read(run);
    const walking = read(walk);
    if (weight) return blend(walking, read(run), weight);
    return move === 1 ? walking : blend(idle(seconds), walking, move);
  }
  function atPhase(
    phase: number,
    speed: number,
    seconds: number,
    air?: AirPose,
    cue?: JumpCue,
  ): Pose {
    const walking = grounded(phase, speed, seconds);
    if (air?.vy !== undefined) {
      // Fast gameplay apex is deliberately above the measured reference.
      // Shape blend follows actual velocity and floor/roof clearance.
      const altitude = easeUnit((air.clearance ?? 0) / 0.43);
      const tuck = easeUnit(1 - Math.abs(air.vy) / 5.4);
      const forward = cue?.forward ?? easeUnit(speed / footSpeed.walk);
      const entering =
        air.vy >= 0
          ? jumpSupport(
              rig,
              0.43,
              1.63 - 0.17 * forward,
              0.31 + 0.18 * forward,
              -1.04 + 0.36 * forward,
            )
          : jumpSupport(rig, 0.36, 1.35 - 0.1 * forward, 0.28, -0.19);
      return blend(entering, airborne(rig, tuck, forward), altitude);
    }
    if (!cue || cue.stage === "flight") return walking;
    if (cue.stage === "prepare") {
      // Most measured countermovement occurs before the push. Compress the
      // timing for a keyboard action, while preserving the shape and a toe-off.
      const t = cue.time / jumpTiming.prepare;
      const load = t < 0.62 ? easeUnit(t / 0.62) : 1 - 0.57 * easeUnit((t - 0.62) / 0.38);
      const pose = jumpSupport(
        rig,
        load,
        1.63 - 0.17 * cue.forward,
        0.31 + 0.18 * cue.forward,
        0.59 + 0.36 * cue.forward - 1.63 * easeUnit((t - 0.36) / 0.64),
      );
      return blend(walking, pose, easeUnit(t * 4));
    }
    const t = cue.time;
    const compression =
      t <= jumpTiming.absorb
        ? 0.36 + 0.64 * easeUnit(t / jumpTiming.absorb)
        : 1 - easeUnit((t - jumpTiming.absorb) / jumpTiming.recover);
    const resume = easeUnit((t - jumpTiming.absorb) / jumpTiming.recover);
    return blend(
      jumpSupport(rig, compression, 1.35 - 0.1 * cue.forward, 0.28, -0.19 + 0.24 * resume),
      walking,
      resume,
    );
  }
  const sample = Object.assign(
    (distance: number, speed: number, seconds: number, air?: AirPose) =>
      atPhase(distance / stride(speed), speed, seconds, air),
    { stride, atPhase, runWeight: fast },
  );
  pedestrians.set(rig, sample);
  return sample;
}

/** Door metadata uses the live hinge's full excursion, not damage's partial stroke. */
interface Leaf {
  readonly pivot: V;
  readonly latch: V;
  readonly radians: number;
}

/** @param rig - Asset-local bind rig, looking along +Z.
 * @param crown - Highest undeformed vertex including hair in metres.
 * @param seat - Installed seat with footwell and steering contacts.
 * @param outside - Standing origin at the soles, in chassis-local metres.
 * @param heading - Outside yaw from +Z towards +X, radians.
 * @param doorX - Signed lateral position of this door.
 * @param steering - Normalized rack position held across the hand-off.
 * @param leaf - Optional moving handle reference.
 * @param startPose - Current on-foot palette, for a seamless transition from either side.
 * @returns A reversible passage: sample(0) is on foot, sample(1) is the
 * exact seated driving pose. Play the same normalized clock backwards to exit.
 * Neither direction needs accumulated deltas, wall time or a new actor. */
export function compileBoarding(
  rig: AssetRig,
  crown: number,
  seat: SeatedContact,
  outside: V,
  heading: number,
  doorX: number,
  steering = 0,
  leaf?: Leaf,
  startPose?: Pose,
) {
  if (![...outside, heading, doorX].every(Number.isFinite) || !doorX || seat.straddle)
    throw RangeError("Invalid car doorway");
  const sign = Math.sign(doorX);
  const fitted = compileSeatedContact(rig, crown, seat);
  const seated = fitted.sample(steering),
    idle = stance(rig)(0);
  const [x, y, z] = seat.support;
  const { pivot, latch, radians } = leaf ?? {
    pivot: [doorX, y + 0.08, seat.toeStop - 0.12] as V,
    latch: [doorX, y + 0.32, z - 0.25] as V,
    radians: -sign * 1.1,
  };
  const handle = add(latch, [0, 0.042, 0.18 * (pivot[2] - latch[2])]);
  const fore = -sign * 1.06;
  const turn = Math.atan2(Math.sin(heading - fore), Math.cos(heading - fore));
  const joints = new Map(rig.joints.map(({ id, at }, index) => [id, { at, index }]));
  const joint = (name: string) => {
    const value = joints.get(name);
    if (!value) throw Error("Missing boarding joint: " + name);
    return value;
  };
  const hips = joint("hips"),
    spine = joint("spine"),
    chest = joint("chest"),
    neck = joint("neck");
  const sides = (["left", "right"] as const).map((side) => {
    // +X is anatomical left in the human rig. The inboard foot clears the
    // sill first while the other remains on the ground carrying the pelvis.
    const outward = sign === (side === "left" ? 1 : -1);
    const thigh = joint(side + "Thigh"),
      knee = joint(side + "Shin"),
      ankle = joint(side + "Foot");
    const upper = sub(knee.at, thigh.at),
      lower = sub(ankle.at, knee.at);
    const hip = seated.rotations[thigh.index] ?? rest,
      shin = seated.rotations[knee.index] ?? rest;
    const end = add(thigh.at, rotateVector(add(upper, rotateVector(lower, shin)), hip));
    const target = add(fitted.origin, scale(end, fitted.size));
    return {
      outward,
      thigh,
      knee,
      ankle,
      target,
      chain: { upper, lower, flex: 2.68, bindPole: [0, 0, 1] as V },
    };
  });
  const arm = sign < 0 ? "right" : "left";
  const shoulder = joint(arm + "UpperArm"),
    elbow = joint(arm + "Forearm"),
    hand = joint(arm + "Hand");
  const reach = {
    upper: sub(elbow.at, shoulder.at),
    lower: sub(hand.at, elbow.at),
    flex: 2.64,
    bindPole: [0, 0, -1] as V,
  };
  // Stand slightly behind the free edge while opening, then step forward
  // into the empty bay. A close door would otherwise sweep through the hip.
  const ready: V = [doorX + sign * 0.44, outside[1], Math.min(z - 0.16, latch[2] - 0.13)];
  const threshold: V = [doorX + sign * 0.24, outside[1], z + 0.056];
  // A long leaf can have its latch a full step aft of the driver. Do
  // not pull the person sideways through the panel to hit a fixed time.
  const near: V = [ready[0], ready[1], z - ready[2] > 0.59 ? z - 0.29 : ready[2]];
  const distance = Math.hypot(ready[0] - outside[0], ready[2] - outside[2]);
  const aisle = near[2] - ready[2];
  const before = Math.max(0, distance - 0.25) / 1.72;
  const after = aisle / 1.52;
  const duration = 1.6 + before + after;
  const gait = compilePedestrian(rig);
  return {
    duration,
    /** @param progress - Unit passage time, monotone in either direction.
     * @returns Transform to apply to the standing mesh under the chassis,
     * local bone palette and simultaneous normalized opening of its leaf. */
    sample(progress: number) {
      let t = progress;
      if (!Number.isFinite(t)) throw RangeError("Invalid passage clock");
      if (t <= 0)
        return {
          origin: outside,
          yaw: heading,
          size: 1,
          door: 0,
          pose: startPose ?? idle,
        };
      if (t >= 1)
        return {
          origin: fitted.origin,
          yaw: 0,
          size: fitted.size,
          door: 0,
          pose: seated,
        };
      const seconds = t * duration;
      // Insert extra time only into the walking windows; opening the door
      // and folding under the roof still take the same time on every car.
      const toHandle = 0.14 * 1.6 + before,
        toSill = 0.28 * 1.6 + before;
      if (seconds < toHandle) t = (0.14 * seconds) / toHandle;
      else if (seconds < toSill) t = (seconds - before) / 1.6;
      else if (seconds < toSill + after) t = 0.28;
      else t = (seconds - before - after) / 1.6;
      const door = ease(t, 0.12, 0.28) * (1 - ease(t, 0.78, 0.95));
      const approach = ease(t, 0, 0.14),
        step = ease(t, 0.28, 0.49);
      const sit = ease(t, 0.42, 0.72),
        lower = ease(t, 0.295, 0.51);
      const yaw = fore * (1 - ease(t, 0.16, 0.32)) + turn * (1 - approach);
      const size = 1 + (fitted.size - 1) * lower;
      const forward = after ? ease(seconds, toSill, toSill + after) : 0;
      const start = mix(mix(outside, ready, approach), near, forward);
      const stepTo = mix(start, threshold, step);
      // Duck *before* crossing the rail. Root Y includes the seat's calibrated
      // pelvis offset; the foot bones, not the unposed origin, clear the floor.
      const origin: V = [
        stepTo[0] + (x - stepTo[0]) * sit,
        outside[1] + (fitted.origin[1] - outside[1]) * lower,
        stepTo[2] + (fitted.origin[2] - stepTo[2]) * sit,
      ];
      const approaching = seconds < toHandle;
      const travel = approaching ? distance : aisle;
      const progressOnFoot = approaching ? approach : forward;
      const stepping = travel > 0.2 && progressOnFoot > 0 && progressOnFoot < 1;
      const stepPose = stepping ? gait(travel * progressOnFoot, footSpeed.walk, seconds) : idle;
      const walking = blend(
        idle,
        stepPose,
        ease(progressOnFoot, 0, 0.3) * (1 - ease(progressOnFoot, 0.7, 1)),
      );
      const base = approaching && startPose ? blend(startPose, walking, approach) : walking;
      const pose = blend(base, seated, ease(t, 0.38, 0.73));
      const rotations = pose.rotations.slice();
      const pull =
        ease(seconds, Math.max(0, toHandle - 0.19), toHandle - 0.03) * (1 - ease(t, 0.19, 0.28));
      const duck = ease(t, 0.28, 0.49) * (1 - ease(t, 0.57, 0.74));
      const bow = pull * 0.29 + duck * 0.52;
      if (bow) {
        rotations[spine.index] = multiply(
          rotations[spine.index] ?? rest,
          euler([bow, 0, sign * duck * 0.24]),
        );
        rotations[chest.index] = multiply(
          rotations[chest.index] ?? rest,
          euler([bow * 0.32, sign * duck * 0.16, sign * duck * 0.06]),
        );
        rotations[neck.index] = multiply(
          rotations[neck.index] ?? rest,
          euler([-bow * 0.59, sign * pull * 0.15, 0]),
        );
      }
      const local = (point: V) =>
        rotateVector(scale(sub(point, origin), 1 / size), euler([0, -yaw, 0]));
      const legWeight = ease(t, 0.28, 0.33) * (1 - ease(t, 0.78, 0.83));
      let liftRoot = 0;
      for (const { outward, thigh, knee, ankle, target, chain } of sides) {
        if (!legWeight) {
          if (t <= 0.28 && pose !== idle) {
            // Slerping a bent leg to standing straightens the knee on an arc.
            // Lift only the penetration of the lower ankle, never both feet
            // down to ground: a runner can arrive mid-flight.
            const offset = add(
              sub(thigh.at, hips.at),
              rotateVector(
                add(chain.upper, rotateVector(chain.lower, rotations[knee.index] ?? rest)),
                rotations[thigh.index] ?? rest,
              ),
            );
            const height =
              hips.at[1] +
              (pose.translations[hips.index]?.[1] ?? 0) +
              rotateVector(offset, rotations[hips.index] ?? rest)[1];
            liftRoot = Math.max(liftRoot, ankle.at[1] - height);
          }
          continue;
        }
        const a = outward ? 0.49 : 0.308,
          b = outward ? 0.774 : 0.614;
        const lift = ease(t, a, b);
        const foot = add(start, rotateVector(ankle.at, euler([0, yaw, 0])));
        const path = mix(foot, target, lift);
        const clear = (seat.floor - outside[1] + 0.14) * Math.sin(Math.PI * lift);
        const aim = local(add(path, [0, clear, 0]));
        const links = solveLinks(chain, sub(aim, thigh.at), [0, 0, 1]);
        const weight = legWeight;
        rotations[thigh.index] = slerp(pose.rotations[thigh.index] ?? rest, links.rotation, weight);
        rotations[knee.index] = slerp(pose.rotations[knee.index] ?? rest, links.hinge, weight);
        rotations[ankle.index] = slerp(
          pose.rotations[ankle.index] ?? rest,
          inverse(multiply(links.rotation, links.hinge)),
          weight,
        );
      }
      // Reach out to the real rotating leaf on opening; on closing use the
      // inner pull, not the exterior handle. The opposite hand finds the rim
      // first. Bend the spine before solving the wrist, so it stays in reach.
      const close = ease(t, 0.62, 0.775) * (1 - ease(t, 0.89, 0.985));
      const weight = Math.max(pull, close);
      if (weight) {
        const q = rotations[spine.index] ?? rest;
        const torso = multiply(q, rotations[chest.index] ?? rest);
        const socket = add(
          add(spine.at, rotateVector(sub(chest.at, spine.at), q)),
          rotateVector(sub(shoulder.at, chest.at), torso),
        );
        const grip = close ? ([doorX - sign * 0.155, latch[1], z + 0.21] as V) : handle;
        const at = add(pivot, rotateVector(sub(grip, pivot), euler([0, radians * door, 0])));
        const aim = rotateVector(sub(local(at), socket), inverse(torso));
        const links = solveLinks(reach, aim, [sign * 0.52, -1, -0.65]);
        rotations[shoulder.index] = slerp(
          pose.rotations[shoulder.index] ?? rest,
          links.rotation,
          weight,
        );
        rotations[elbow.index] = slerp(pose.rotations[elbow.index] ?? rest, links.hinge, weight);
        rotations[hand.index] = slerp(pose.rotations[hand.index] ?? rest, rest, weight);
      }
      return {
        origin: liftRoot > 0 ? add(origin, [0, liftRoot, 0]) : origin,
        yaw,
        size,
        door,
        pose: { rotations, translations: pose.translations, face: pose.face },
      };
    },
  };
}
