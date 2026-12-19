/** Independently editable inputs for the reference-fitted Draa assembly. */
export interface Controls {
  /** Overall nominal height in metres; the rig scales with the armour. */
  readonly height: number;
  /** Vertical scale of the fin above its helmet join, with 1 preserving the original profile. */
  readonly crest: number;
  /** Packed sRGB8 colour of the hard shell. */
  readonly armorColor: number;
  /** Packed sRGB8 colour of the unit stencils. */
  readonly unitColor: number;
  /** Local field abrasion in [0, 1]; 0 removes the weathered surface marks. */
  readonly wear: number;
  /** Unsigned 16-bit seed for deterministic paint detail, not for geometry. */
  readonly seed: number;
  /** Distance-dependent surface reduction, separate from texture and renderer quality. */
  readonly lod: "near" | "mid" | "far";
}

/** Nominal source silhouette, 41st unit colour and readable field weathering. */
export const standard = Object.freeze({
  height: 1.82,
  crest: 1,
  armorColor: 0xe7e7e4,
  unitColor: 0x536d59,
  wear: 0.82,
  seed: 41,
  lod: "near",
} satisfies Controls);
