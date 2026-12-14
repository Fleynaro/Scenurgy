import { studio, dial, count, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.94, 0.96, 0.57]),
  ...hardware,
  bays: count("Cupboard leaves", 4, 2, 6),
  drawers: count("Top drawers", 3, 1, 5),
  angle: dial("First door angle (degrees)", 0, 0, 102, 1),
  travel: dial("Left drawer travel", 0.22, 0, 0.68),
  top: dial("Drawer bank / height", 0.21, 0.14, 0.32),
  plinth: dial("Plinth height / height", 0.14, 0.08, 0.2),
  stock: dial("Stile stock (m)", 0.029, 0.02, 0.041, 0.001),
};
