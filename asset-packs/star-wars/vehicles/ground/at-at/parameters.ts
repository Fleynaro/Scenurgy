import { color, controls, type Numeric, type Range } from "../../../shared/deck-vehicle/controls";

const body = "Proportions",
  finish = "Coatings",
  movement = "Walk cycle";
/** Geometry scales act in the neutral joint frame. They never depend on
 * a skin's current pose. Distances here are metres, periods are seconds. */
const ranges = {
  height: [10, 32, 0.1, 22.5, "Height (m)", body],
  width: [0.83, 1.22, 0.01, 1, "Width ×", body],
  length: [0.86, 1.18, 0.01, 1, "Length ×", body],
  legs: [0.9, 1.14, 0.01, 1, "Leg proportion ×", body],
  inspection: [0, 2, 1, 0, "Section · 0 closed / 1 cockpit / 2 both", "Interior"],
  benches: [2, 6, 1, 5, "Seat pairs per deck", "Interior"],
  seed: [0, 65535, 1, 791, "Panel seed", finish],
  enamel: color("Outer plates", 0xbfc0be),
  trim: color("Secondary plates", 0x949691),
  steel: color("Linkages", 0x6f7577),
  recess: color("Seals", 0x3a3c3e),
  lens: color("Vision slit", 0xdf211a),
  glow: [0, 4, 0.05, 1.2, "Slit emission", finish],
  contrast: [0, 1, 0.01, 0.42, "Panel variation", finish],
  wear: [0, 1, 0.01, 0.51, "Chipped edges", finish],
  runs: [0, 1, 0.01, 0.57, "Rain streaks", finish],
  dust: [0, 1, 0.01, 0.4, "Foot abrasion", finish],
  gloss: [0, 1, 0.01, 0.31, "Lacquer", finish],
  period: [2.8, 9, 0.1, 5.2, "Cycle duration (s)", movement],
  stride: [0.08, 0.39, 0.01, 0.26, "Stride / stature", movement],
  lift: [0.012, 0.065, 0.001, 0.036, "Lift / stature", movement],
} as const satisfies Record<string, Range>;
export type Controls = Numeric<typeof ranges>;
export const { fields, decode, defaults } = controls(ranges);
