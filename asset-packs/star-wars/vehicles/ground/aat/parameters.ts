import {
  common,
  controls,
  color,
  type Numeric,
  type Range,
  type Stock,
} from "../../../shared/deck-vehicle/controls";

/** Metres in the survey frame; controls are absolute unless they carry the
 * multiplier sign. The shared pad controls are not exposed: this hull has
 * no retracting supports. The static recipe always uses the bind-pose mount. */
const coating = "Coatings",
  cabin = "Cabin",
  hatch = "Access",
  size = "Size";
const ranges = {
  scale: common.scale,
  lod: common.lod,
  width: [0.87, 1.18, 0.01, 1, "Breadth ×", size],
  height: [0.92, 1.16, 0.01, 1, "Height ×", size],
  length: [0.9, 1.14, 0.01, 1, "Length ×", size],
  seed: [0, 65535, 1, 1103, "Weathering seed", coating],
  shellTint: color("Main enamel", 0xd9b681),
  trimTint: color("Secondary enamel", 0x97603c),
  jointTint: color("Graphite trim", 0x373537),
  strutTint: color("Interior alloy", 0x788784),
  lightTint: color("Panel lamps", 0x6be4db),
  gloss: common.gloss,
  wear: common.wear,
  variation: common.variation,
  glow: common.glow,
  dirt: [0, 1, 0.01, 0.46, "Streaks", coating],
  pitch: [1.8, 4.6, 0.1, 3.2, "Panel repeat (m)", coating],
  lidAngle: [93, 117, 1, 107, "Open limit (°)", hatch],
  seconds: [0.35, 2.5, 0.05, 1.05, "Travel (s)", hatch],
  seatWidth: [0.36, 0.53, 0.01, 0.45, "Pilot seat width (m)", cabin],
  armrests: [0, 1, 1, 1, "Armrests", cabin],
  ribs: [3, 9, 1, 6, "Wall frames", cabin],
  lamps: [2, 9, 1, 6, "Indicator columns", cabin],
  section: [0, 1, 1, 0, "Cutaway (+X)", cabin],
} as const satisfies Record<string, Range>;
export type AatControls = Numeric<typeof ranges>;
export type Recipe = AatControls & Stock;
export const { fields, defaults, decode } = controls(ranges);
