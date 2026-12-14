import { studio, dial, count, tint, turning, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.13, 1.57, 0.52]),
  ...hardware,
  ...turning,
  glass: tint("Silvered mirror", 0xb9d3dc),
  mirrorWidth: dial("Mirror / width", 0.66, 0.43, 0.86),
  lift: dial("Desktop / height", 0.49, 0.39, 0.57),
  drawers: count("Drawers", 3, 1, 6),
  open: dial("Centre drawer travel", 0.18, 0, 0.7),
  frame: dial("Mirror frame / width", 0.038, 0.02, 0.055, 0.001),
  ledge: dial("Mirror ledge / depth", 0.3, 0.12, 0.44),
};
