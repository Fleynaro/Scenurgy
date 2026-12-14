import type { DurableId, SurfaceCell, Vec3 } from "@scenurgy/contracts";

/** Continuous camera actions shared by physical keys and the on-screen movement pad. */
export type FlightAction =
  | "forward"
  | "back"
  | "left"
  | "right"
  | "up"
  | "down"
  | "boost"
  | "precision";

/** An installed renderer may support directional demand in addition to camera motion.
 * The control changes presentation residency only. It never grants traversal or World writes. */
export interface FlightExpansion {
  /** @returns Optional checked explanation for a refused extension. */ reason?():
    | string
    | undefined;
  /** @returns Whether the current view is bounded, preparing, ready or held at a failed frontier. */
  status(): "off" | "loading" | "streaming" | "blocked";
  /** Start (or resume) directional demand, or stop it and recover the entry camera. */
  toggle(): void;
}

/** Control of a single free camera. Replaced and released sessions cannot affect later entries. */
export interface FlightSession {
  /** Absent when the active projection has no materializer for its surroundings. */
  readonly expansion?: FlightExpansion;
  /** @returns Current eye in scene/frame metres, including after movement on the latest paint. */
  position(): Vec3;
  /** @param action - Movement or speed modifier. @param down - Pressed or released on the movement pad. */
  hold(action: FlightAction, down: boolean): void;
  /** Return to the position and viewing direction recorded on entry. */
  reset(): void;
  /** Dismiss the current selection and its highlight. */
  clearSelection(): void;
  /** Release flight inputs and restore the originally active viewport camera and its controls. */
  exit(): void;
}

/** Read-only inspection capability published by a live renderer once its scene is ready. */
export interface FlightView<T> {
  /** True while a flight session owns this viewport. */
  readonly active: boolean;
  /** @param onPick - Receives a resolved surface value or null on a miss or selection release.
   * @returns A flight session borrowing the current scene and starting at its active camera. */
  enter(onPick: (value: T | null) => void): FlightSession;
  /** Retire the current selection when a renderer replaces displayed bindings. */
  clearSelection(): void;
  /** Release this capability and any active camera/input/selection resources. */
  dispose(): void;
}

/** Read-only description of a displayed surface. The point and any displayed placement use
 * metres in the same render frame as the camera. Fields come from that projection's bindings. */
export interface PlayerInspection {
  readonly title: string;
  readonly fields: readonly { readonly label: string; readonly value: string }[];
  readonly point: Vec3;
}

/** Optional presentation bookmark for an observer. This is never a native pose grant. */
export interface GroundViewpoint {
  /** Digest of the recovered mechanical/visual witness. */ readonly witness: string;
  /** Right-handed local metric frame. */ readonly frame: DurableId;
  /** Logical eye, or accepted upright capsule centre for grounded observers. */ readonly centre: Vec3;
  /** Optional signed display focus. A camera may strafe without changing its gaze, so
   * orientation alone cannot recover the same resident window on a cold load. */
  readonly focus?: SurfaceCell;
  /** Heading around +Y and elevation above horizontal, in radians. */ readonly yaw: number;
  readonly pitch: number;
}

/** Versioned bounded local simulation cursor. It accompanies (but cannot edit) the journal prefix. */
export interface SimulationBookmark {
  readonly schemaVersion: 1;
  readonly witness: string;
  readonly revision: number;
  readonly tick: number;
}
