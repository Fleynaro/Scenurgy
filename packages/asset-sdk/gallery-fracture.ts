/** One builder-owned response per stable semantic owner. No copied geometry
 * or changes to signed World recipes are needed for this transient preview. */
export interface FractureComponent {
  /** Exact indexed surface owner or ungrouped batch. */
  readonly part: string;
  /** Structural skin opts into geometric separation. One or more root parts
   * supply principal-body witnesses. Unclassified, unsupported pieces in
   * that assembly can follow real seams, but cannot bridge carriers. Explicit
   * trim is a leaf: it cannot even hold a separate unclassified part. */
  readonly structure?: "root" | "carrier" | "trim";
  /** Joined bounding skin of a dense core. Do not mark applied trim, glazing, or independently mounted rooms. */
  readonly solid?: boolean;
  /** Resistance [0,1]. Even tough surfaces can break. */
  readonly toughness: number;
  /** Direct-contact compliance [0,1]. Omit or use zero for rigid stock. */
  readonly dent?: number;
  /** Interior depth in model units. */
  readonly thickness: number;
  /** Variation of the torn outline [0,1]. */
  readonly roughness: number;
  /** A small component may detach completely. */
  readonly breakaway?: boolean;
  /** Fall away after all listed supporting parts are lost. Supplying a
   * non-empty list takes precedence over inferred passenger contact. */
  readonly supports?: readonly string[];
  /** A rigid fitting with a modeled joint follows its last surviving
   * support contact, even if other surfaces of that support still exist. */
  readonly contactMount?: true;
  /** Exposed inner stock, sRGB in [0,1]. Never encode lighting. */
  readonly coreColor?: readonly [number, number, number];
}

/** Capability present only on requested builds. */
export interface FractureRecipe {
  /** Model reference length in local units. */
  readonly scale: number;
  readonly components: readonly FractureComponent[];
  /** Opt-in layered stock inferred between actual opposing local skins.
   * Bearings use the standard Gallery Y-up frame. Cavities are exclusion
   * boxes in model coordinates, never surrogate occupied volumes. */
  readonly section?: {
    /** Physical pitch of a repeat in the exposed material chart. */
    readonly pitch: number;
    /** Preserve intended empty spaces (e.g. independently mounted modules). */
    readonly clearances?: readonly {
      readonly min: readonly [number, number, number];
      readonly max: readonly [number, number, number];
    }[];
  };
}

/** @param scale - Gallery fracture reference length in local coordinates.
 * @param areaScale - Relative contact area in [0.25,4], not a length multiplier.
 * @returns Nominal contact radius shared by the foreground cue and the mesh
 * editor. Changing intensity never changes this footprint. */
export function galleryContactRadius(scale: number, areaScale = 1): number {
  if (!Number.isFinite(scale) || scale <= 0 || !(areaScale >= 0.25 && areaScale <= 4))
    throw new RangeError("Invalid Gallery contact scale or area");
  return 0.065 * scale * Math.sqrt(areaScale);
}
