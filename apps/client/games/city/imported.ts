import {
  captureSoles,
  pulseAt,
  stageEmitter,
  stagePalm,
  retargetImported,
  sampleImported,
  type ImportedMotion,
} from "@scenurgy/animations-clips";
import { slerp } from "@scenurgy/animations-pack/kinematics";
import {
  applyPose,
  composePoses,
  type LocalPose,
  type MotionFrame,
  type MotionQuat,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import type { ToolPhase } from "./pulse";
import type { Performer } from "../performer";
import { easeUnit, jumpTiming, type JumpCue } from "./locomotion";
import { footSpeed, type WalkInput } from "./walk";

export type CitySkinPose = Pick<MotionFrame, "rotations" | "translations" | "face">;
export interface CityMotionFrame {
  readonly id: string;
  readonly family: "idle" | "walk" | "transition" | "run" | "turn" | "jump";
  readonly pose: CitySkinPose;
}
const poseIdentity: MotionQuat = [0, 0, 0, 1];
const origin: MotionVec = [0, 0, 0];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function blendCity(a: CitySkinPose, b: CitySkinPose, w: number): CitySkinPose {
  if (w <= 0) return a;
  if (w >= 1) return b;
  return {
    rotations: a.rotations.map((q, i) => slerp(q, b.rotations[i] ?? poseIdentity, w)),
    translations: a.translations.map(([x, y, z], i) => {
      const p = b.translations[i] ?? origin;
      return [mix(x, p[0], w), mix(y, p[1], w), mix(z, p[2], w)];
    }),
    face: {},
  };
}

interface GroundInput {
  readonly phase: number;
  readonly speed: number;
  readonly time: number;
  readonly air?: { readonly vy?: number; readonly clearance?: number };
  readonly jump?: JumpCue;
  readonly turn?: { readonly left: boolean; readonly at: number };
}
const strideMix = (speed: number) => easeUnit((speed - 1.8) / 2.6);
const range = (value: number) => Math.max(0, Math.min(1, value));

/** See the requested turn before the collision solver rate-limits yaw, but
 * do not play a pivot in response to a blocked input or just eye motion. */
export function importedTurn(input: WalkInput, priorYaw: number, travelled: number) {
  if (travelled <= 0.0001 || !Math.hypot(input.right, input.forward)) return undefined;
  const command = input.yaw + Math.atan2(input.right, input.forward) - priorYaw;
  const difference = Math.atan2(Math.sin(command), Math.cos(command));
  return Math.abs(difference) > 0.6 ? { left: difference > 0, at: 0 } : undefined;
}

/**
 * Use the current player skin and inherit the actual collision controller's
 * distance, sensed support and input transitions. Absolute X/Z and heading
 * stay outside the palette. Every clip is a preview-free composition.
 */
export async function prepareCityMotion(actor: Performer, signal: AbortSignal) {
  signal.throwIfAborted();
  const ground = captureSoles(actor.rig, [actor.mesh]);
  const [
    idle,
    walk,
    run,
    left,
    right,
    push,
    air,
    land,
    leap,
    equip,
    hold,
    flash,
    lower,
    runLeft,
    runRight,
  ] = await Promise.all(
    [
      "relaxed-idle",
      "walk",
      "run",
      "walk-left",
      "walk-right",
      "jump-start",
      "jump-air",
      "jump-land",
      "running-leap",
      "stage-prop-enter",
      "relaxed-stage-prop",
      "stage-prop-pulse",
      "stage-prop-exit",
      "run-left",
      "run-right",
    ].map((id) => retargetImported(actor.rig, id, { facing: "controller", ground })),
  );
  if (
    !idle ||
    !walk ||
    !run ||
    !left ||
    !right ||
    !push ||
    !air ||
    !land ||
    !leap ||
    !equip ||
    !hold ||
    !flash ||
    !lower ||
    !runLeft ||
    !runRight
  )
    throw new RangeError("Incomplete City imported clip palette");
  signal.throwIfAborted();

  const one = (clip: ImportedMotion, time: number, wrap = false): CitySkinPose => ({
    ...sampleImported(actor.rig, clip, time, wrap),
    face: {},
  });
  const measured = (clip: ImportedMotion) => {
    const [x, , z] = clip.trajectory(clip.clip.duration);
    return Math.max(0.5, Math.hypot(x, z));
  };
  const walkPeriod = measured(walk),
    runPeriod = measured(run);
  const mask = new Set<number>();
  const hand = actor.rig.joints.findIndex(({ id }) => id === stagePalm);
  const emitter = stageEmitter(actor.rig);
  for (const [i, joint] of actor.rig.joints.entries())
    if (joint.id === "chest" || mask.has(joint.parent)) mask.add(i);
  const chain: number[] = [];
  for (let j = hand; j >= 0; j = actor.rig.joints[j]?.parent ?? -1) chain.unshift(j);
  return {
    arcade(base: CitySkinPose, phase: ToolPhase, time: number) {
      if (phase === "away") return { pose: base, visible: false, glow: 0 };
      const ready = one(hold, time, true);
      let action = ready,
        glow = 0,
        w = 1;
      if (phase === "raise") {
        action = one(equip, range(time / 0.32) * equip.clip.duration);
        w = easeUnit(time / 0.13);
      } else if (phase === "lower") {
        action = one(lower, range(time / 0.24) * lower.clip.duration);
        w = 1 - easeUnit((time - 0.12) / 0.12);
      } else if (phase === "pulse") {
        const u = range(time / 0.49);
        action = one(flash, u * flash.clip.duration);
        glow = pulseAt(flash.descriptor.id, u);
      } else if (phase === "charge") {
        const u = range(time / 0.84);
        action =
          u < 0.5
            ? one(lower, u * 2 * lower.clip.duration)
            : one(equip, (u - 0.5) * 2 * equip.clip.duration);
        glow = 0.26 * Math.sin(Math.PI * u) ** 2;
      }
      return {
        visible: true,
        glow,
        pose: {
          ...base,
          rotations: base.rotations.map((q, i) =>
            mask.has(i) ? slerp(q, action.rotations[i] ?? q, w) : q,
          ),
        },
      };
    },
    tip(pose: CitySkinPose): MotionVec | undefined {
      if (!emitter) return undefined;
      let world: LocalPose = { position: origin, rotation: poseIdentity };
      for (const j of chain) {
        const joint = actor.rig.joints[j];
        if (!joint) return undefined;
        const b = actor.rig.joints[joint.parent]?.at ?? origin,
          p = pose.translations[j] ?? origin;
        world = composePoses(world, {
          position: [
            joint.at[0] - b[0] + p[0],
            joint.at[1] - b[1] + p[1],
            joint.at[2] - b[2] + p[2],
          ],
          rotation: pose.rotations[j] ?? poseIdentity,
        });
      }
      return applyPose(emitter, world);
    },
    stride(speed: number) {
      return mix(walkPeriod, runPeriod, strideMix(speed));
    },
    sample(input: GroundInput): CityMotionFrame {
      const { phase, speed, time, air: elevated, jump, turn } = input;
      const movement = easeUnit(Math.abs(speed) / 0.38),
        fast = strideMix(speed);
      const grounded = () => {
        if (movement <= 0) return one(idle, time, true);
        const cycle =
          fast >= 1
            ? one(run, phase * run.clip.duration, true)
            : fast <= 0
              ? one(walk, phase * walk.clip.duration, true)
              : blendCity(
                  one(walk, phase * walk.clip.duration, true),
                  one(run, phase * run.clip.duration, true),
                  fast,
                );
        return movement >= 1 ? cycle : blendCity(one(idle, time, true), cycle, movement);
      };
      if (elevated?.vy !== undefined) {
        // The clip is only the body shape in flight. Arc height, collision
        // with car roofs and the first ground contact still come from stepWalk.
        const u = range((8 - elevated.vy) / 16);
        const moving = (jump?.forward ?? speed / footSpeed.run) > 0.5;
        const source = moving ? leap : air;
        const phase = moving ? 0.245 + u * 0.31 : u * 0.72;
        const shape = one(source, phase * source.clip.duration);
        return {
          id: source.descriptor.id,
          family: "jump",
          pose: { ...shape, translations: shape.translations.map(() => origin) },
        };
      }
      if (jump?.stage === "prepare") {
        const u = range(jump.time / jumpTiming.prepare),
          moving = jump.forward > 0.5;
        const source = moving ? leap : push;
        const t = moving ? 0.185 + 0.046 * u : 0.05 + u * 0.8;
        return {
          id: source.descriptor.id,
          family: "jump",
          pose: blendCity(grounded(), one(source, t * source.clip.duration), easeUnit(u * 3)),
        };
      }
      if (jump?.stage === "recover") {
        const clock = jumpTiming.absorb + jumpTiming.recover;
        const u = range(jump.time / clock),
          moving = jump.forward > 0.5;
        const source = moving ? leap : land;
        const t = moving ? 0.58 + 0.24 * u : u;
        return {
          id: source.descriptor.id,
          family: "jump",
          pose: blendCity(
            one(source, t * source.clip.duration),
            grounded(),
            easeUnit((u - 0.26) / 0.74),
          ),
        };
      }
      if (turn && speed > 0.15) {
        const runningTurn = fast > 0.58;
        const source = runningTurn ? (turn.left ? runLeft : runRight) : turn.left ? left : right;
        const t = range(turn.at / 0.56),
          wt = easeUnit(Math.min(t * 5, (1 - t) * 3.4));
        return {
          id: source.descriptor.id,
          family: "turn",
          pose: blendCity(
            grounded(),
            one(source, (runningTurn ? 0.16 + t * 0.65 : 0.3 + t * 0.45) * source.clip.duration),
            wt,
          ),
        };
      }
      if (movement < 0.01) return { id: idle.descriptor.id, family: "idle", pose: grounded() };
      if (fast < 0.01) return { id: walk.descriptor.id, family: "walk", pose: grounded() };
      if (fast > 0.99) return { id: run.descriptor.id, family: "run", pose: grounded() };
      return { id: "walk-run-blend", family: "transition", pose: grounded() };
    },
  };
}
export type CityImportedMotion = Awaited<ReturnType<typeof prepareCityMotion>>;
