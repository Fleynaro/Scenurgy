import { color, controls, type Numeric, type Range } from "../../../shared/deck-vehicle/controls";

const body = "Dimensions",
  gait = "Locomotion",
  finish = "Weathering";
/** [min, max, step, default, label, section]. Height includes all four
 * dampers, not just the sphere. Width and depth change the bind pose of
 * every part coherently; the solver subsequently remeasures both links. */
const ranges = {
  height: [4.8, 10, 0.01, 7.32, "Standing height (m)", body],
  width: [0.9, 1.13, 0.01, 1, "Track width ×", body],
  length: [0.9, 1.13, 0.01, 1, "Fore-aft spacing ×", body],
  seed: [0, 65535, 1, 227, "Finish seed", finish],
  enamel: color("Orb shell", 0x777a83),
  steel: color("Leg shafts", 0x878b8d),
  hinge: color("Hinge alloy", 0x514e4c),
  recess: color("Flexible seals", 0x302e2d),
  band: color("Painted collars", 0x87453b),
  lens: color("Indicator", 0xef4525),
  glow: [0, 3, 0.05, 1.4, "Indicator glow", finish],
  contrast: [0, 1, 0.01, 0.49, "Plate variation", finish],
  gloss: [0, 1, 0.01, 0.44, "Finish coat", finish],
  wear: [0, 1, 0.01, 0.53, "Chipped enamel", finish],
  dust: [0, 1, 0.01, 0.55, "Sole dust", finish],
  rain: [0, 1, 0.01, 0.58, "Vertical staining", finish],
  period: [2.4, 7, 0.05, 4.1, "Cycle length (s)", gait],
  stride: [0.1, 0.34, 0.01, 0.27, "Belt travel / height", gait],
  lift: [0.02, 0.081, 0.001, 0.059, "Pad clearance / height", gait],
  swing: [0.16, 0.25, 0.01, 0.22, "Swing fraction", gait],
  sway: [0, 0.021, 0.001, 0.013, "Weight shift / height", gait],
  bob: [0, 0.012, 0.001, 0.006, "Heave / height", gait],
} as const satisfies Record<string, Range>;
export type Controls = Numeric<typeof ranges>;
export const { fields, decode, defaults } = controls(ranges);
