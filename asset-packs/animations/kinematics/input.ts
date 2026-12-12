import type {
  MotionDiagnostic,
  MotionProp,
  MotionTarget,
  MotionTrack,
  MotionVec,
  MotionWindow,
} from "@scenurgy/asset-sdk";

/** Resolved local xyz in metres or fractions of stature when relative. */
export type Target = Omit<MotionTarget, "at"> & { at: MotionVec };

/** Resolved appearance proxy. Euler XYZ radians are applied in the target frame. */
export type Prop = Omit<MotionProp, "target" | "turn" | "opacity" | "emission" | "end"> & {
  end?: Target;
  opacity?: number;
  emission?: number;
  target: Target;
  turn?: MotionVec;
};

/** Each gait value has already been sampled from its authored curve. */
export type GaitControls = Partial<
  Record<Exclude<keyof Extract<MotionTrack, { kind: "gait" }>, keyof MotionWindow | "kind">, number>
>;

/** A time-independent reference point on the integrated route. */
export interface Waypoint {
  /** Metres in the unrotated actor frame, including mean terrain elevation. */
  position: MotionVec;
  /** Yaw in radians from +Z towards +X. */
  heading: number;
  /** Grade dy per metre of travel, used to align the supporting sole. */
  slope: number;
  /** Stance width between ankle centres in metres. */
  width: number;
}

/** Integrated distance and deterministic stride phase at the requested time. */
export interface Gait {
  /** Evaluated style and timing parameters. */
  controls: Required<GaitControls>;
  /** Step count, with left midstance at even integers, right at odd integers. */
  phase: number;
  /** Current actor frame without lateral sway or bob. */
  root: Waypoint;
  /** @param step - Midstance step number. @returns Plant, clamped to path extents. */
  anchor(step: number): Waypoint;
}

/** Weights include fades. Numerical rotations below are XYZ radians. */
export type Control = Pick<MotionWindow, "id" | "priority" | "hard" | "mask"> & {
  weight?: number;
} & (
    | { kind: "root"; move: MotionVec; turn?: MotionVec; relative?: boolean }
    | { kind: "pose"; rotations: Readonly<Record<string, MotionVec>>; additive?: boolean }
    | { kind: "gait"; gait: Gait }
    | { kind: "gaze"; target: Target; head?: number }
    | {
        kind: "reach";
        joint: string;
        target: Target;
        /** Preferred bend direction in actor axes. */
        pole?: MotionVec;
        /** Absolute effector orientation in target axes. */
        turn?: MotionVec;
        contact?: boolean;
      }
  );

/** One seekable sample. All timing, seed draws and waveform shaping are upstream. */
export interface SolverInput {
  /** Absolute program time in seconds. */
  time: number;
  /** Active, fully resolved motion requests, in declaration order. */
  tracks: readonly Control[];
  /** Props at this time. Hierarchical references may appear in any order. */
  props?: readonly Prop[];
  /** Already composed scalar morph weights. Gaze adds ocular residuals. */
  face?: Readonly<Record<string, number>>;
  /** Read-only diagnostics accumulated during sampling. */
  diagnostics?: readonly MotionDiagnostic[];
  /** Marker identifiers to copy into the frame, never emitted as side effects. */
  events?: readonly string[];
}
