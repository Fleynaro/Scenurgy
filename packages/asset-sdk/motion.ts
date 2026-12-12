import type { AssetRig } from "./rig";

/** Right-handed metres, Y up and +Z forward. Angles in radians. */
export type MotionVec = readonly [number, number, number];
/** Normalized XYZW, local bind delta for joints or absolute for props. */
export type MotionQuat = readonly [number, number, number, number];
/** Pair times are normalized to one pass through a track. */
export type MotionValue =
  | number
  | "auto"
  | { range: readonly [number, number] }
  | {
      keys: readonly (readonly [number, number])[];
      ease?: "linear" | "smooth" | "hold" | "smoother" | "flow";
    };
export type MotionPath = readonly [MotionValue, MotionValue, MotionValue];
/** Local position relative to a sampled frame, scaled by stature if requested. */
export interface MotionTarget {
  space: "world" | "actor" | "joint" | "prop";
  id?: string;
  at: MotionPath;
  relative?: boolean;
}
export type MotionSide = "left" | "right";
/** All durations in seconds. Sync offsets can reference markers or track ends.
 * The repeat count divides the window. Fades describe its outer envelope. */
export interface MotionWindow {
  id: string;
  start?: number;
  duration?: number;
  sync?: string;
  repeat?: number;
  hold?: boolean;
  fadeIn?: number;
  fadeOut?: number;
  weight?: MotionValue;
  priority?: number;
  hard?: boolean;
  mask?: readonly string[];
}
export type MotionTrack = MotionWindow &
  (
    | {
        kind: "style";
        energy?: MotionValue;
        fatigue?: MotionValue;
        confidence?: MotionValue;
        tension?: MotionValue;
        asymmetry?: MotionValue;
        expressiveness?: MotionValue;
        variation?: MotionValue;
      }
    | { kind: "pose"; rotations: Readonly<Record<string, MotionPath>>; additive?: boolean }
    | { kind: "root"; move: MotionPath; turn?: MotionPath; relative?: boolean }
    | {
        kind: "gait";
        speed?: MotionValue;
        cadence?: MotionValue;
        width?: MotionValue;
        lift?: MotionValue;
        stance?: MotionValue;
        heading?: MotionValue;
        swing?: MotionValue;
        limp?: MotionValue;
        load?: MotionValue;
        slope?: number;
        stepHeight?: number;
        stepDepth?: number;
      }
    | {
        kind: "reach";
        joint: string;
        target: MotionTarget;
        pole?: MotionVec;
        turn?: MotionPath;
        contact?: boolean;
      }
    | { kind: "gaze"; target: MotionTarget; head?: MotionValue }
    | {
        kind: "grip";
        side: MotionSide;
        curl: MotionValue;
        spread?: MotionValue;
        fingers?: Partial<Record<"Thumb" | "Index" | "Middle" | "Ring" | "Little", MotionValue>>;
      }
    | { kind: "face"; channels: Readonly<Record<string, MotionValue>> }
    | {
        kind: "speech";
        cues: readonly {
          time: number;
          viseme: "AA" | "EE" | "OH" | "OO" | "MBP" | "FV" | "TH" | "L" | "S" | "rest";
          strength?: number;
        }[];
        gesture?: MotionValue;
        side?: MotionSide;
      }
    | {
        kind: "cycle" | "impulse";
        joint: string;
        amplitude: MotionPath;
        frequency?: MotionValue;
        phase?: number;
        damping?: number;
      }
    | { kind: "breath"; rate?: MotionValue; depth?: MotionValue; blink?: MotionValue }
  );
/** Boxes/spheres/cylinders describe preview proxies and interaction frames. */
export interface MotionProp {
  id: string;
  /** Clamp the frame to its first/last key outside this local window. */
  start?: number;
  duration?: number;
  shape: "box" | "sphere" | "cylinder" | "cup" | "ring" | "actor";
  /** One level of independent partner motion, sampled on the parent clock. */
  actor?: MotionRequest;
  size: MotionVec;
  color: string;
  target: MotionTarget;
  turn?: MotionPath;
  /** Local point in rigid metres placed at target. The returned transform,
   * child anchors and live observations always refer to the original centre. */
  pivot?: MotionVec;
  solid?: boolean;
  /** Stretch a non-solid cylinder from target to this second anchor.
   * Only the visual spans the interval. The reference stays at target. */
  end?: MotionTarget;
  /** Non-solid stage effects only. Unit coverage and linear colour gain
   * share the transform clock, including clamps before/after its window. */
  opacity?: MotionValue;
  emission?: MotionValue;
}
/** A complete, seekable score. Roles map canonical joint names to a particular
 * skeleton. Props describe input trajectories or visual attachments only. */
export interface MotionRequest {
  version: 1;
  duration: number;
  seed: number;
  tracks: readonly MotionTrack[];
  props?: readonly MotionProp[];
  events?: readonly { id: string; time: number }[];
  roles?: Readonly<Record<string, string>>;
}
export interface MotionPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  request: MotionRequest;
  expected: readonly string[];
}
export interface MotionDiagnostic {
  code: string;
  message: string;
  track?: string;
  error?: number;
}
/** Dense, palette-ordered local deltas and solved world centres for inspection.
 * Event IDs are past markers at this cursor, never commands to replay. */
export interface MotionFrame {
  time: number;
  rotations: readonly MotionQuat[];
  translations: readonly MotionVec[];
  positions: readonly MotionVec[];
  face: Readonly<Record<string, number>>;
  props: readonly {
    id: string;
    at: MotionVec;
    rotation: MotionQuat;
    end?: MotionVec;
    opacity?: number;
    emission?: number;
    /** A partner owns a separate namespace of local attachments. */
    actorPose?: Pick<MotionFrame, "rotations" | "translations" | "face" | "props" | "positions">;
  }[];
  targets: readonly { id: string; joint: string; at: MotionVec; contact: boolean; error: number }[];
  support: readonly MotionVec[];
  center: MotionVec;
  diagnostics: readonly MotionDiagnostic[];
  events: readonly string[];
}
/** A timestamped external anchor measurement. Capture these inputs with a
 * replay, including any assembly or part movement since planning. */
export interface MotionObservation {
  readonly id: string;
  readonly at: MotionVec;
  readonly turn: MotionVec;
}
export interface MotionProgram {
  /** Opt out of display-rate reduction for constraints hidden inside subprograms. */
  requiresExactSampling?: boolean;
  /** Absolute scheduling metadata for editors, independent of the display FPS. */
  intervals?: readonly { track: MotionTrack; start: number; duration: number }[];
  /** Local XYZ radian bounds and approximate link capsule radii in metres. */
  joints?: readonly { joint: number; min: MotionVec; max: MotionVec; radius: number }[];
  /** Absolute seconds. No accumulator, history, event dispatch or World effects. */
  sample(time: number, lod?: 0 | 1 | 2, observations?: readonly MotionObservation[]): MotionFrame;
}
/** Installed code and data travel separately. The host pins id and version
 * when retaining a request. A decoder must reject unsupported input. */
export interface MotionProvider {
  /** Optional rig compatibility for editors. */
  supportsRig?(rig: AssetRig): boolean;
  id: string;
  name: string;
  version: string;
  presets: readonly MotionPreset[];
  decode(input: unknown): MotionRequest;
  compile(rig: AssetRig, request: MotionRequest): MotionProgram;
}
