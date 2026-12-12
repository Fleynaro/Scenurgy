import { defaults, type Human } from "../human/parameters";

/** Canonical inactive values keep dormant dyes, cut and ease from affecting
 * fitted geometry. Use this projection only after validating the full input;
 * malformed old settings must not turn into valid ones by being hidden. */
export const neutralWardrobe = {
  top: "none",
  bottom: "none",
  shoes: "none",
  gloves: "none",
  neckwear: "none",
  headwear: "none",
  fit: defaults.fit,
  topColor: defaults.topColor,
  shirtColor: defaults.shirtColor,
  tieColor: defaults.tieColor,
  gloveColor: defaults.gloveColor,
  bottomColor: defaults.bottomColor,
  shoeColor: defaults.shoeColor,
  trimColor: defaults.trimColor,
  brimWidth: defaults.brimWidth,
  headwearColor: defaults.headwearColor,
  bandColor: defaults.bandColor,
} as const satisfies Partial<Human>;

/** In composition mode only. Do not delete these keys from saved presets. */
export const equipmentOmitFields = Object.keys(neutralWardrobe);

/** Two independent, editable initial selections; never part of body geometry. */
export const equipmentDefaults = ["characters/base-top", "characters/base-bottom"] as const;
