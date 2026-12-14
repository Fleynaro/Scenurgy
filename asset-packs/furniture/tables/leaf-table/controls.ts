import { studio, dial, count, turning, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.6, 0.77, 0.92]),
  ...turning,
  ...hardware,
  extension: dial("Extra length / width", 0.29, 0, 0.65),
  leaves: count("Inserted leaves", 2, 1, 4),
  slab: dial("Slab depth / height", 0.058, 0.04, 0.1, 0.002),
  overhang: dial("End setback / width", 0.11, 0.06, 0.2),
  rail: dial("Apron depth / height", 0.14, 0.08, 0.24),
  lip: dial("Lower edge moulding / slab", 0.26, 0, 0.45),
};
