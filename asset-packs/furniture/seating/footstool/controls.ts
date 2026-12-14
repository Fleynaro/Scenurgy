import { studio, dial, count, textile, turning } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.59, 0.38, 0.45]),
  ...turning,
  ...textile,
  feet: dial("Foot height / height", 0.35, 0.16, 0.48),
  loft: dial("Upholstery roll-off", 0.47, 0.11, 0.68),
  columns: count("Button columns", 4, 0, 8),
  rows: count("Button rows", 3, 1, 6),
  trimDepth: dial("Welt fraction", 0.06, 0.03, 0.13),
};
