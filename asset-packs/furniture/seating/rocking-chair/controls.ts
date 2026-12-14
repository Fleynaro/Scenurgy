import { studio, dial, count, turning } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.61, 1.08, 1.04]),
  ...turning,
  rise: dial("Runner lift / length", 0.09, 0.04, 0.16),
  slats: count("Seat planks", 8, 4, 13),
  spindles: count("Back spindles", 7, 3, 12),
  lean: dial("Back sweep / rise", 0.23, 0.05, 0.39),
  arm: dial("Arm height / height", 0.62, 0.55, 0.72),
  spread: dial("Runner spacing / width", 0.84, 0.68, 0.9),
};
