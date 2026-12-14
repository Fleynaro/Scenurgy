import { studio, dial, tint, turning, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.68, 1.75, 0.52]),
  ...hardware,
  ...turning,
  glass: tint("Silvered glass", 0xbad3d8),
  widthFrame: dial("Frame stock / width", 0.056, 0.03, 0.11, 0.002),
  bottom: dial("Mirror clearance / height", 0.16, 0.1, 0.28),
  shaft: dial("Pivot elevation / height", 0.62, 0.4, 0.79),
  finial: dial("Finial height / height", 0.062, 0, 0.11, 0.002),
  bar: dial("Stretcher / height", 0.09, 0.06, 0.14),
};
