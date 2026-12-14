/** Vocabulary of the additional body parts. Digits and the parent limb
 * surfaces reuse the human definitions, including their cloth boundaries. */
export const speciesBodyTypes = [
  "Tail",
  "CaudalFin",
  "FinLobe",
  "DorsalFin",
  "FinRay",
  "Claw",
  "FurTuft",
  "Scute",
] as const;

/** Local vocabulary for the pack manifest. Every paired member gets its
 * own hit range, even if both members share one material batch. */
export const crownTypes = [
  "sweptHorn",
  "hornSheath",
  "crownSpike",
  "cranialCrest",
  "crestRay",
  "scalpTendril",
  "antenna",
  "sensoryBulb",
  "tusk",
  "barbel",
] as const;

/** Cosmetic dyes and keratin remain distinct from the underlying tissue.
 * Natural patterns are pigmented skin. A polished horn and fur can share
 * the keratin substance without sharing appearance or a draw. */
export const speciesStock: Readonly<Record<string, string>> = {
  horn: "keratin",
  marking: "tissue",
  secondary: "tissue",
  fur: "keratin",
};
