import type { DurableId, Vec2 } from "@scenurgy/contracts";

/** Immutable horizontal support whose full XZ footprint is known in one authorized frame. */
export interface FloorEvidence {
  /** Frame shared with the placement and its enclosing room. */
  readonly frame: DurableId;
  /** Floor top in metres along positive Y. */
  readonly height: number;
  /** Inclusive lower XZ corner in metres. */
  readonly min: Vec2;
  /** Inclusive upper XZ corner in metres. */
  readonly max: Vec2;
}
