import { studio, dial, count, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.12, 1.02, 0.52]),
  ...hardware,
  rows: count("Drawer tiers", 4, 2, 7),
  split: count("Small top drawers", 2, 1, 4),
  columns: count("Lower columns", 1, 1, 2),
  open: dial("Upper-left drawer travel", 0.23, 0, 0.7),
  bar: dial("Pull span / width", 0.21, 0, 0.48),
  plinth: dial("Base / height", 0.1, 0.06, 0.19),
  stock: dial("Board thickness (m)", 0.028, 0.018, 0.046, 0.002),
};
