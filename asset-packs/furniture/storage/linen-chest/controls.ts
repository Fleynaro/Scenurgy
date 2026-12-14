import { studio, dial, count, turning, hardware } from "../../catalog/dials";

/** Angle stop designed into the physical rear hinge. */
export const lidLimit = 105;

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.26, 0.6, 0.58]),
  ...hardware,
  ...turning,
  opening: dial("Lid angle (degrees)", 34, 0, lidLimit, 1),
  bands: count("Metal straps", 3, 0, 6),
  foot: dial("Foot height / height", 0.16, 0.08, 0.26),
  planks: count("Front planks", 4, 2, 8),
  stock: dial("Panel thickness (m)", 0.034, 0.018, 0.044, 0.002),
  grip: dial("Pull length / depth", 0.31, 0.18, 0.56),
};
