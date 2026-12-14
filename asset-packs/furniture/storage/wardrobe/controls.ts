import { studio, dial, count, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.48, 2.17, 0.64]),
  ...hardware,
  leaves: count("Door leaves", 2, 1, 4),
  opening: dial("Left leaf angle (degrees)", 31, 0, 110, 1),
  hat: dial("Hat shelf / height", 0.79, 0.68, 0.9),
  rails: count("Door cross-rails", 1, 0, 4),
  foot: dial("Plinth / height", 0.065, 0.04, 0.115, 0.005),
  cornice: dial("Cornice depth / height", 0.046, 0.02, 0.085, 0.001),
  thickness: dial("Stock thickness (m)", 0.034, 0.022, 0.05, 0.002),
};
