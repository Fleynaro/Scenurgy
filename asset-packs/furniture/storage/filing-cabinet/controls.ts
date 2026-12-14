import { studio, dial, count, hardware } from "../../catalog/dials";

/** Match the retained drawer's physical travel cap. */
export const travelLimit = 0.72;

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.49, 1.32, 0.63]),
  ...hardware,
  rows: count("File drawers", 4, 2, 6),
  travel: dial("Selected drawer travel", 0.17, 0, travelLimit),
  target: dial("Drawer from top (fraction)", 0, 0, 1),
  holder: dial("Label frame / width", 0.33, 0.16, 0.55),
  pullWidth: dial("Handle / width", 0.32, 0.16, 0.58),
  base: dial("Plinth / height", 0.06, 0.04, 0.13),
  stock: dial("Case gauge (m)", 0.019, 0.012, 0.028, 0.001),
};
