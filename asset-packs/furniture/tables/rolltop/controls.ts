import { studio, dial, count, turning, hardware } from "../../catalog/dials";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
export const controls = {
  ...studio([1.26, 1.3, 0.76]),
  ...turning,
  ...hardware,
  deck: dial("Desk plane / height", 0.58, 0.49, 0.67),
  radius: dial("Tambour radius / available span", 0.66, 0.28, 0.9),
  closure: dial("Visible shutter length", 0.69, 0.18, 1),
  bars: count("Tambour strips", 18, 10, 28),
  cells: count("Correspondence bays", 6, 3, 10),
  pullout: dial("Writing shelf projection / depth", 0.19, 0, 0.45),
};
