import { studio, dial, count, turning, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.49, 0.62, 0.43]),
  ...hardware,
  ...turning,
  open: dial("Drawer travel", 0.27, 0, 0.74),
  lift: dial("Shelf / height", 0.21, 0.11, 0.38),
  face: dial("Drawer depth / height", 0.27, 0.18, 0.36),
  rim: dial("Backstop / height", 0.045, 0, 0.13, 0.005),
  grip: dial("Pull span / width", 0, 0, 0.4),
  shelfCount: count("Open shelves", 1, 1, 2),
};
