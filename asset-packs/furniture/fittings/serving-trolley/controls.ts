import { studio, dial, count, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.79, 0.84, 0.46]),
  ...hardware,
  tiers: count("Trays", 2, 2, 4),
  wheel: dial("Caster radius (m)", 0.049, 0.03, 0.067, 0.001),
  tube: dial("Upright radius (m)", 0.016, 0.01, 0.024, 0.001),
  rail: dial("Guard height / height", 0.062, 0.035, 0.09, 0.001),
  grip: dial("Handle extension / width", 0.16, 0.07, 0.28),
  plank: dial("Tray thickness / height", 0.032, 0.02, 0.056, 0.002),
};
