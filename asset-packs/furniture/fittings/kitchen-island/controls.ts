import { studio, dial, count, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.88, 0.95, 0.96]),
  ...hardware,
  extension: dial("Breakfast overhang / depth", 0.22, 0.08, 0.35),
  rack: dial("Open rack / width", 0.23, 0.16, 0.38),
  tiers: count("Open side shelves", 2, 1, 4),
  doors: count("Cupboard leaves", 2, 1, 4),
  drawers: count("Side drawers", 3, 2, 5),
  left: dial("First drawer travel", 0.18, 0, 0.7),
  opening: dial("First door angle (degrees)", 0, 0, 94, 1),
  thickness: dial("Worktop depth / height", 0.065, 0.035, 0.11, 0.005),
};
