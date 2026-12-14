import {
  isMechanismAddress,
  isMechanismFraction,
  isMechanismTarget,
  type MechanismStop,
  mechanismAddressKey,
  sampleMechanismSegment,
  type MechanismSegment,
  validateMechanismManifest,
  type MechanismAddress,
  type MechanismManifest,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import { compileMechanismParts, type MechanismPose } from "./pose";

export { MECHANISM_TICKS_PER_SECOND } from "@scenurgy/asset-sdk/mechanisms";
export { mechanismOutputFraction } from "./pose";
export type { MechanismLinear, MechanismPose, MechanismRotation } from "./pose";
export {
  compileDirectMechanismRig,
  createRigidPoseHierarchy,
  cyclicMechanismFraction,
} from "./direct";
export type { MechanismParentLink } from "./direct";

export interface MechanismReading {
  readonly current: number;
  readonly target: number;
  readonly moving: boolean;
}

export interface MechanismSnapshot {
  readonly schemaVersion: 1;
  readonly tick: number;
  readonly changes: readonly (MechanismAddress & MechanismSegment)[];
}

export interface MechanismState {
  setTarget(address: MechanismAddress, target: number, tick: number): void;
  stop(address: MechanismAddress, tick: number): void;
  read(address: MechanismAddress, tick: number): MechanismReading;
  poses(tick: number): readonly MechanismPose[];
  snapshot(): MechanismSnapshot;
}

interface ControlState {
  readonly address: MechanismAddress;
  readonly durationTicks: number;
  readonly initial: number;
  readonly stops?: readonly MechanismStop[];
  readonly parts: readonly ((fraction: number) => MechanismPose)[];
  travel?: MechanismSegment;
}

function validTick(tick: unknown): tick is number {
  return typeof tick === "number" && Number.isSafeInteger(tick) && tick >= 0;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function progress(control: ControlState, tick: number): MechanismReading {
  const travel = control.travel;
  if (!travel) return { current: control.initial, target: control.initial, moving: false };
  return sampleMechanismSegment(travel, control.durationTicks, tick);
}

/** Preview/portable reducer; create per object instance and execute authoritative
 * commands at monotone fixed ticks. Sampling is independent of writes and the
 * browser frame rate. Adopt in World through its existing action/event authority. */
export function createMechanismState(
  manifest: MechanismManifest,
  snapshot?: unknown,
): MechanismState {
  validateMechanismManifest(manifest);
  const controls = new Map<string, ControlState>();
  for (const control of manifest.controls) {
    const byPart = new Map<string, MechanismOutput[]>();
    for (const output of control.outputs) {
      const chain = byPart.get(output.part);
      if (chain) chain.push(output);
      else byPart.set(output.part, [output]);
    }
    controls.set(mechanismAddressKey(control), {
      address: {
        id: control.id,
        ...(control.path?.length ? { path: [...control.path] } : {}),
      },
      initial: control.initial,
      ...(control.stops ? { stops: control.stops.map((stop) => ({ ...stop })) } : {}),
      durationTicks: control.durationTicks,
      parts: compileMechanismParts(byPart, control.initial),
    });
  }
  return timeline(controls, snapshot);
}

/** An already validated overlay may reuse the exact normalized control
 * clock without installing mechanical outputs or claiming World authority. */
export function createTimedGalleryControlState(
  control: MechanismAddress & Pick<ControlState, "initial" | "durationTicks" | "stops">,
  snapshot?: unknown,
): MechanismState {
  const { id, path, durationTicks, initial, stops } = control;
  const state = {
    address: { id, ...(path && { path: [...path] }) },
    durationTicks,
    initial,
    ...(stops && { stops: stops.map((stop) => ({ ...stop })) }),
    parts: [],
  };
  return timeline(new Map([[mechanismAddressKey(control), state]]), snapshot);
}

function timeline(controls: Map<string, ControlState>, snapshot: unknown): MechanismState {
  function find(address: MechanismAddress): ControlState {
    const key = mechanismAddressKey(address);
    const control = controls.get(key);
    if (!control) throw new Error(`Unknown mechanism address ${key}`);
    return control;
  }

  let commandTick = 0;
  if (snapshot !== undefined) {
    if (
      !record(snapshot) ||
      snapshot.schemaVersion !== 1 ||
      !validTick(snapshot.tick) ||
      !Array.isArray(snapshot.changes) ||
      snapshot.changes.length > controls.size
    ) {
      throw new Error("Invalid mechanism snapshot");
    }
    commandTick = snapshot.tick;
    for (const change of snapshot.changes as readonly unknown[]) {
      if (
        !record(change) ||
        !isMechanismAddress(change) ||
        !validTick(change.tick) ||
        change.tick > commandTick ||
        !isMechanismFraction(change.from) ||
        !isMechanismFraction(change.target)
      ) {
        throw new Error("Invalid mechanism snapshot change");
      }
      const control = find(change);
      if (control.travel) throw new Error("Duplicate mechanism snapshot change");
      // A zero-length segment comes from Stop and may be between destinations.
      if (change.from !== change.target && !isMechanismTarget(control, change.target)) {
        throw new Error("Invalid mechanism snapshot target");
      }
      control.travel = {
        from: change.from,
        target: change.target,
        tick: change.tick,
      };
    }
  }

  function checkTick(tick: number): void {
    if (!validTick(tick) || tick < commandTick) throw new Error("Invalid or stale mechanism tick");
  }

  let sampleTick = -1;
  let sampled: readonly MechanismPose[] = [];
  function update(control: ControlState, from: number, target: number, tick: number): void {
    control.travel = { from, target, tick };
    commandTick = tick;
    sampleTick = -1;
  }

  return {
    setTarget(address, target, tick) {
      checkTick(tick);
      const control = find(address);
      if (!isMechanismTarget(control, target)) throw new Error("Invalid mechanism target");
      const live = progress(control, tick);
      if (target !== live.target) update(control, live.current, target, tick);
      else commandTick = tick; // An accepted idempotent command still fences stale writes.
    },
    stop(address, tick) {
      checkTick(tick);
      const control = find(address);
      const live = progress(control, tick);
      if (live.moving) update(control, live.current, live.current, tick);
      else commandTick = tick;
    },
    read(address, tick) {
      checkTick(tick);
      return progress(find(address), tick);
    },
    poses(tick) {
      checkTick(tick);
      if (tick !== sampleTick) {
        const poses: MechanismPose[] = [];
        for (const control of controls.values()) {
          const fraction = progress(control, tick).current;
          for (const sample of control.parts) poses.push(sample(fraction));
        }
        sampled = Object.freeze(poses);
        sampleTick = tick;
      }
      return sampled;
    },
    snapshot() {
      const changes: (MechanismAddress & MechanismSegment)[] = [];
      for (const control of controls.values()) {
        if (control.travel)
          changes.push({
            ...control.address,
            ...control.travel,
            ...(control.address.path ? { path: [...control.address.path] } : {}),
          });
      }
      return { schemaVersion: 1, tick: commandTick, changes };
    },
  };
}
