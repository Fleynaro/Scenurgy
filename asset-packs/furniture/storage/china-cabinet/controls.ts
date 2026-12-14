import { studio, dial, count, tint, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.18, 2.07, 0.56]),
  ...hardware,
  glass: tint("Glazing", 0xb7dcdd),
  base: dial("Buffet / height", 0.41, 0.31, 0.52),
  shelves: count("Glass shelves", 3, 1, 6),
  doors: count("Vitrine doors", 2, 1, 4),
  angle: dial("Vitrine opening (degrees)", 24, 0, 98, 1),
  bars: count("Transoms per door", 2, 0, 4),
  setback: dial("Upper case / depth", 0.69, 0.51, 0.91),
  stock: dial("Frame width (m)", 0.031, 0.021, 0.043, 0.001),
};
