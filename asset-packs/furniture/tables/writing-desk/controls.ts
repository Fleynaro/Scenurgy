import { studio, dial, count, textile, turning, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.43, 0.76, 0.69]),
  ...turning,
  ...textile,
  ...hardware,
  bank: dial("Drawer width / width", 0.3, 0.21, 0.4),
  sideBank: dial("Bank side: left 0, right 1", 1, 0, 1, 1),
  drawers: count("Drawers", 3, 2, 6),
  open: dial("Top drawer travel", 0.18, 0, 0.74),
  pad: dial("Blotter width / writing area", 0.8, 0.42, 0.93),
  modesty: dial("Back panel / height", 0.42, 0.15, 0.7),
};
