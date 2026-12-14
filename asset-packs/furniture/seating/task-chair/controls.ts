import { studio, dial, count, textile, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.64, 1.16, 0.65]),
  ...hardware,
  ...textile,
  spokes: count("Caster spokes", 5, 4, 7),
  radius: dial("Base radius / width", 0.49, 0.37, 0.62),
  lift: dial("Seat centre / height", 0.42, 0.34, 0.49),
  wheel: dial("Caster radius (m)", 0.034, 0.022, 0.046, 0.002),
  arms: dial("Arm rise / height", 0.17, 0, 0.26),
  lumbar: dial("Lumbar projection / depth", 0.08, 0.03, 0.13),
  head: dial("Head pad width / width", 0.52, 0, 0.8),
};
