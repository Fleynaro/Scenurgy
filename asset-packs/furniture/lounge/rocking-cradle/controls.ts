import { studio, dial, count, textile, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([0.66, 0.78, 1.1]),
  ...textile,
  ...hardware,
  spread: dial("Basket flare / width", 0.09, 0.02, 0.16),
  rise: dial("Runner curve / depth", 0.09, 0.04, 0.17),
  deck: dial("Basket base / height", 0.42, 0.35, 0.52),
  bars: count("Side slats", 9, 5, 16),
  gauge: dial("Runner radius / width", 0.044, 0.03, 0.06, 0.002),
  pad: dial("Mattress depth / height", 0.095, 0.05, 0.14, 0.005),
  band: dial("End band / height", 0.055, 0.02, 0.09, 0.005),
};
