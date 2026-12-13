/** One builder-owned response per stable semantic owner. No copied geometry
 * or changes to signed World recipes are needed for this transient preview. */
export interface FractureComponent {
  /** Exact indexed surface owner or ungrouped batch. */
  readonly part: string;
  /** Resistance [0,1]. Even tough surfaces can break. */
  readonly toughness: number;
  /** Interior depth in model units. */
  readonly thickness: number;
  /** Variation of the torn outline [0,1]. */
  readonly roughness: number;
  /** A small component may detach completely. */
  readonly breakaway?: boolean;
  /** Fall away after all listed supporting parts are lost. */
  readonly supports?: readonly string[];
  /** Exposed inner stock, sRGB in [0,1]. Never encode lighting. */
  readonly coreColor?: readonly [number, number, number];
}

/** Capability present only on requested builds. */
export interface FractureRecipe {
  /** Model reference length in local units. */
  readonly scale: number;
  readonly components: readonly FractureComponent[];
}
