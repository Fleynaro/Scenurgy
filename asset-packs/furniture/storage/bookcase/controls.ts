import { studio, dial, count, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.16, 2.04, 0.33]),
  ...hardware,
  rows: count("Open shelves", 5, 1, 8),
  bays: count("Vertical bays", 2, 1, 4),
  doors: count("Lower cupboard doors", 2, 0, 4),
  bank: dial("Cupboard height / height", 0.25, 0.14, 0.4),
  opening: dial("First door angle (degrees)", 0, 0, 97, 1),
  thickness: dial("Board stock (m)", 0.026, 0.016, 0.044, 0.002),
  crown: dial("Cornice drop / height", 0.041, 0.01, 0.08, 0.001),
};
