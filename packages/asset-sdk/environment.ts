import type { QualifiedSymbol } from "@scenurgy/contracts";

/**
 * Trusted, non-spatial presentation service. Unlike a physical Provider, this
 * samples read-only conditions without creating a body, occupying World space
 * or asserting that an in-game observer sees a particular light source.
 */
export interface EnvironmentProvider<Parameters, Frame> {
  /** Public capability identity independent of installation order. */
  readonly id: QualifiedSymbol;
  /** Interpretation of settings and samples, not a physical asset recipe. */
  readonly version: number;
  /**
   * @param parameters - Sparse presentation choices, validated by this pack.
   * @returns An immutable, reusable field. Reject before allocating renderer resources.
   */
  prepare(parameters: Partial<Parameters>): EnvironmentField<Parameters, Frame>;
}

/** Pinned projection. Renderers may seek freely without replaying domain events. */
export interface EnvironmentField<Parameters, Frame> {
  /** Fully resolved values, including pack defaults. */
  readonly parameters: Readonly<Parameters>;
  /**
   * @param seconds - Finite nonnegative elapsed presentation seconds.
   * @returns One deterministic observation, with no implicit wall clock or World access.
   */
  sample(seconds: number): Frame;
}
