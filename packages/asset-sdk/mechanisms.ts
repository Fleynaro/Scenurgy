import type { LocalPose } from "./construction";
import { applyPose, rotateVector } from "./pose";

/** Renderer-independent, JSON-safe mechanism descriptions. Built geometry and
 * the initial fraction are immutable; a host owns one live state per instance. */
export type MechanismVector = readonly [number, number, number];

export interface MechanismAddress {
  readonly id: string;
  /** Occurrence path inside this asset: identical child builders may be
   * mounted twice and expose the same local ID at different paths. */
  readonly path?: readonly string[];
}

interface OutputPart {
  /** Exact semantic owner in the built model, not a renderer mesh/batch ID. */
  readonly part: string;
  /** Optional actuator interval in normalized control travel. Before this
   * interval the output is at zero; after it the output is at full pose. */
  readonly phase?: readonly [start: number, end: number];
}

/** Coordinates are in the model's frame, in metres. Operations run in array
 * order from the closed (fraction 0) pose. Each part has one control owner. */
export type MechanismOutput = OutputPart &
  (
    | { readonly kind: "translate"; readonly delta: MechanismVector }
    | {
        readonly kind: "hinge";
        readonly pivot: MechanismVector;
        readonly axis: MechanismVector;
        readonly radians: number;
      }
    | {
        readonly kind: "axialScale";
        readonly anchor: MechanismVector;
        readonly axis: MechanismVector;
        /** Positive scales at fractions 0 and 1 respectively. */
        readonly initialScale: number;
        readonly finalScale: number;
      }
  );

/** A stable destination within a control's normalized travel. Labels are presentation only. */
export interface MechanismStop {
  readonly id: string;
  readonly label: string;
  readonly value: number;
}

export interface MechanismControl extends MechanismAddress {
  readonly label: string;
  readonly initial: number;
  /** Full-range travel time in fixed ticks. Partial moves scale by distance. */
  readonly durationTicks: number;
  readonly outputs: readonly MechanismOutput[];
  /** Optional presentation labels for the normalized endpoints (never authority). */
  readonly endpointLabels?: readonly [zero: string, one: string];
  /** In Models a short cosmetic stroke returns to its rest pose automatically.
   * This is a player affordance, not a new World command or a physics event. */
  readonly pulse?: true;
  /** Omit for continuous targets. A stop command may still hold between destinations. */
  readonly stops?: readonly MechanismStop[];
}

export interface MechanismManifest {
  readonly schemaVersion: 1;
  readonly controls: readonly MechanismControl[];
}

/** Placement already used to build or instance the child's actual geometry.
 * The composer supplies exact emitted owner names instead of assuming one
 * delimiter, and a stable path instead of using an array/draw index. */
export interface MechanismMount {
  readonly pose: LocalPose;
  readonly path: readonly string[];
  readonly part: (localOwner: string) => string;
}

/** Move one reusable mechanism from its child frame into its parent frame.
 * Positions (pivots and scale anchors) include translation; axes and slide
 * vectors don't. Preserve order so a compound transform is conjugate to
 * the same child transform, even when that child is mounted off axis. */
export function mountMechanismControl(
  control: MechanismControl,
  mount: MechanismMount,
): MechanismControl {
  const vector = (v: MechanismVector) => rotateVector(v, mount.pose.rotation);
  const point = (v: MechanismVector) => applyPose(v, mount.pose);
  return {
    ...control,
    path: [...mount.path, ...(control.path ?? [])],
    outputs: control.outputs.map((output) => {
      const part = mount.part(output.part);
      switch (output.kind) {
        case "translate":
          return { ...output, part, delta: vector(output.delta) };
        case "hinge":
          return { ...output, part, axis: vector(output.axis), pivot: point(output.pivot) };
        case "axialScale":
          return { ...output, part, axis: vector(output.axis), anchor: point(output.anchor) };
      }
    }),
  };
}

export const MECHANISM_TICKS_PER_SECOND = 60;

export interface MechanismSegment {
  readonly tick: number;
  readonly from: number;
  readonly target: number;
}

/** Convert travel length to integer ticks without rounding a real move away.
 * The caller supplies validated fractions and a valid full-range duration. */
export function mechanismTravelTicks(from: number, target: number, durationTicks: number): number {
  return Math.ceil(Math.abs(target - from) * durationTicks);
}

/** Sample accepted state on the fixed clock. Never extrapolate beyond either endpoint. */
export function sampleMechanismSegment(
  { tick: start, from, target }: MechanismSegment,
  durationTicks: number,
  tick: number,
): {
  readonly current: number;
  readonly target: number;
  readonly moving: boolean;
} {
  const duration = mechanismTravelTicks(from, target, durationTicks);
  const elapsed = Math.max(0, tick - start);
  if (elapsed >= duration) return { current: target, target, moving: false };
  return {
    current: from + ((target - from) * elapsed) / duration,
    target,
    moving: true,
  };
}

const maxControls = 4096;
const maxOutputs = 32768;
export const MAX_MECHANISM_STOPS = 64;
export const MAX_MECHANISM_DURATION_TICKS = MECHANISM_TICKS_PER_SECOND * 60 * 60;
const localId = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function vector(value: unknown): value is MechanismVector {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    [0, 1, 2].every((i) => typeof value[i] === "number" && Math.abs(value[i]) <= 1e12)
  );
}

function axis(value: unknown): boolean {
  return vector(value) && Math.hypot(...value) > 1e-10;
}

function id(value: unknown): value is string {
  return typeof value === "string" && localId.test(value);
}

/** External address values are validated separately from their availability in a model. */
export function isMechanismAddress(value: unknown): value is MechanismAddress {
  return (
    record(value) &&
    id(value.id) &&
    (value.path === undefined ||
      (Array.isArray(value.path) && value.path.length <= 32 && Array.from(value.path).every(id)))
  );
}

export function isMechanismFraction(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= 1;
}

/** Admit a command destination for an already validated control. This is
 * deliberately exact: clients choose declared values rather than resampling
 * them from labels, rounded percentages or displayed geometry. */
export function isMechanismTarget(
  control: Pick<MechanismControl, "stops">,
  candidate: unknown,
): candidate is number {
  return (
    isMechanismFraction(candidate) &&
    (control.stops === undefined || control.stops.some(({ value }) => value === candidate))
  );
}

function label(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 256;
}

function validStops(stops: unknown, initial: unknown): boolean {
  if (!Array.isArray(stops) || stops.length < 1 || stops.length > MAX_MECHANISM_STOPS) return false;
  let previous = -1;
  let canReset = false;
  const ids = new Set<string>();
  for (const stop of stops as readonly unknown[]) {
    if (
      !record(stop) ||
      !id(stop.id) ||
      !label(stop.label) ||
      !isMechanismFraction(stop.value) ||
      stop.value <= previous ||
      ids.has(stop.id)
    )
      return false;
    previous = stop.value;
    canReset ||= stop.value === initial;
    ids.add(stop.id);
  }
  // An authored starting pose must also be a legal reset destination.
  return canReset;
}

/** A tuple encoding avoids collisions even if a provider uses delimiters in IDs. */
export function mechanismAddressKey(address: MechanismAddress): string {
  return JSON.stringify([...(address.path ?? []), address.id]);
}

function scale(value: unknown): boolean {
  return typeof value === "number" && value >= 1e-6 && value <= 1e6;
}

function validOutput(output: Record<string, unknown>): boolean {
  const phase = output.phase;
  if (
    phase !== undefined &&
    (!Array.isArray(phase) ||
      phase.length !== 2 ||
      !isMechanismFraction(phase[0]) ||
      !isMechanismFraction(phase[1]) ||
      phase[0] >= phase[1])
  )
    return false;
  switch (output.kind) {
    case "translate":
      return vector(output.delta);
    case "hinge":
      return (
        vector(output.pivot) &&
        axis(output.axis) &&
        typeof output.radians === "number" &&
        Math.abs(output.radians) <= 1024 * Math.PI
      );
    case "axialScale":
      return (
        vector(output.anchor) &&
        axis(output.axis) &&
        scale(output.initialScale) &&
        scale(output.finalScale)
      );
    default:
      return false;
  }
}

/** Validate provider metadata at the worker/projector boundary. When owners
 * are supplied every output must actually name geometry in this projection. */
export function validateMechanismManifest(
  candidate: unknown,
  owners?: ReadonlySet<string>,
): asserts candidate is MechanismManifest {
  if (
    !record(candidate) ||
    candidate.schemaVersion !== 1 ||
    !Array.isArray(candidate.controls) ||
    candidate.controls.length > maxControls
  ) {
    throw new Error("Invalid mechanism manifest");
  }
  const addresses = new Set<string>();
  const partOwners = new Map<string, string>();
  let outputsSeen = 0;
  for (const control of candidate.controls as readonly unknown[]) {
    if (
      !record(control) ||
      !isMechanismAddress(control) ||
      !label(control.label) ||
      (control.endpointLabels !== undefined &&
        (!Array.isArray(control.endpointLabels) ||
          control.endpointLabels.length !== 2 ||
          control.stops !== undefined ||
          !label(control.endpointLabels[0]) ||
          !label(control.endpointLabels[1]))) ||
      (control.pulse !== undefined &&
        (control.pulse !== true || control.initial !== 0 || control.stops !== undefined)) ||
      (control.stops !== undefined && !validStops(control.stops, control.initial)) ||
      !isMechanismFraction(control.initial) ||
      typeof control.durationTicks !== "number" ||
      !Number.isInteger(control.durationTicks) ||
      control.durationTicks < 1 ||
      control.durationTicks > MAX_MECHANISM_DURATION_TICKS ||
      !Array.isArray(control.outputs) ||
      control.outputs.length === 0
    ) {
      throw new Error("Invalid mechanism control");
    }
    const address = mechanismAddressKey(control);
    if (addresses.has(address)) throw new Error(`Duplicate mechanism address ${address}`);
    addresses.add(address);
    outputsSeen += control.outputs.length;
    if (outputsSeen > maxOutputs) throw new Error("Mechanism output budget exceeded");
    const chains = new Map<string, number>();
    for (const output of control.outputs as readonly unknown[]) {
      if (
        !record(output) ||
        typeof output.part !== "string" ||
        !output.part.trim() ||
        output.part.length > 512 ||
        !validOutput(output)
      ) {
        throw new Error(`Invalid mechanism output for ${address}`);
      }
      if (owners && !owners.has(output.part))
        throw new Error(`Missing mechanism part ${output.part}`);
      const previous = partOwners.get(output.part);
      if (previous !== undefined && previous !== address) {
        throw new Error(`Multiple mechanism controls own ${output.part}`);
      }
      partOwners.set(output.part, address);
      const count = (chains.get(output.part) ?? 0) + 1;
      if (count > 8) throw new Error(`Too many mechanism outputs for ${output.part}`);
      chains.set(output.part, count);
    }
  }
}

export { compileRigidStroke, type RigidStroke } from "./rigid-stroke";
