import { studio, dial, count, turning, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.21, 0.85, 0.36]),
  ...turning,
  ...hardware,
  drawers: count("Front drawers", 2, 1, 5),
  open: dial("First drawer travel", 0.16, 0, 0.72),
  lip: dial("Back lip / height", 0.07, 0, 0.16),
  lift: dial("Lower tier / height", 0.24, 0.13, 0.42),
  drawerHeight: dial("Drawer bank / height", 0.19, 0.12, 0.29),
  handle: dial("Handle length / front", 0.26, 0, 0.51),
};
