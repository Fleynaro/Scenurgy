import { studio, dial, count, hardware } from "../../catalog/dials";

export const stops = { min: 5, max: 52 } as const;

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.32, 1, 0.85]),
  ...hardware,
  tilt: dial("Board inclination (degrees)", 26, stops.min, stops.max, 1),
  spread: dial("Foot span / depth", 0.86, 0.62, 1.15),
  setback: dial("End inset / width", 0.13, 0.07, 0.24),
  sill: dial("Paper stop / height", 0.047, 0.025, 0.075, 0.001),
  thickness: dial("Board stock / height", 0.036, 0.024, 0.058, 0.002),
  guides: count("Edge guide pins", 4, 0, 9),
};
