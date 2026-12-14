/** Builder-selected cut stock, independent of the original surface finish. */
export type FractureCoreKind =
  | "metal"
  | "wood"
  | "masonry"
  | "glass"
  | "polymer"
  | "machinery"
  | "bundles"
  | "honeycomb";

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
  /** Optional independent fixture occurrence in an anchored display. The
   * occurrence is a search boundary, NOT a weld or an assertion of support.
   * Actual contact with the displayed horizontal substrate is required. */
  readonly fixture?: string;
  /** Joined bounding skin of a dense core. Do not mark applied trim, glazing, or independently mounted rooms. */
  readonly solid?: boolean;
  /** Capped solid upright with its foot embedded inside another solid. Only
   * in composite sections: resolve an ambiguous end via that same member's
   * two actual side walls. Not a way to back an open or unpaired sheet. */
  readonly lateralStock?: true;
  /** A fixed foundation/root may support attached stock but cannot be cut.
   * It is valid only for a root in an anchored model. */
  readonly fixed?: true;
  /** Shallow visual recess, never a passage. The provider must reserve real
   * backing thickness greater than this bound; do not use on glazing. */
  readonly recessDepth?: number;
  /** Appearance of exposed stock, not the underlying material identifier. */
  readonly coreKind?: FractureCoreKind;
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
  /** Anchored stock stays fixed in Gallery; detached parts still move.
   * Omission retains the existing freely moving model behavior. */
  readonly body?: "anchored";
  readonly components: readonly FractureComponent[];
  /** Independent anchored finishes may use bounded local edit windows over
   * a larger read-only display. Independent local fixtures may be included.
   * Not valid for cross-window structural graphs, supports,
   * mounts, solid cores or moving models. No reduction in visible detail. */
  readonly surfaceWindows?: true;
  /** Opt-in layered stock inferred between actual opposing local skins.
   * Bearings use the standard Gallery Y-up frame. Cavities are exclusion
   * boxes in model coordinates, never surrogate occupied volumes. */
  readonly section?: {
    /** Physical pitch of a repeat in the exposed material chart. */
    readonly pitch: number;
    /** Independent overlapping masses can share a shell. Resolve an apparent
     * internal gap only with a complete, live pair from one owner. */
    readonly composite?: true;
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
