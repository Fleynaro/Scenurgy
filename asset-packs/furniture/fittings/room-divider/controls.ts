import { studio, dial, count, textile, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([2.03, 1.78, 0.06]),
  ...hardware,
  ...textile,
  panels: count("Leaves", 4, 2, 7),
  angle: dial("Leaf yaw (degrees)", 26, 3, 58, 1),
  rail: dial("Frame width / leaf", 0.072, 0.04, 0.14, 0.002),
  bars: count("Cross pieces", 3, 0, 6),
  bottom: dial("Bottom clearance / height", 0.06, 0.02, 0.18),
  infill: dial("Cloth thickness / depth", 0.29, 0.15, 0.68),
};
