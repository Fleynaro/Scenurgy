import { color, controls, type Numeric, type Range } from "../../../shared/deck-vehicle/controls";

const surface = "Surface",
  enamel = "Campaign bands";
/** Sliders never select a preset by number. The original kinematics define
 * the limb proportions, so resizing the model always scales the feet too. */
const ranges = {
  scale: [0.32, 2, 0.01, 1, "Uniform dimensions ×", "Dimensions"],
  seed: [0, 65535, 1, 371, "Paint seed", surface],
  armor: color("Porcelain armour", 0xc6c4b8),
  stripe: color("Campaign bands", 0x943a31),
  frame: color("Mechanical frame", 0x6c7071),
  joint: color("Bellows and pads", 0x383c40),
  glass: color("Cabin glazing", 0x364e5c),
  marker: color("Inspection lights", 0xffac57),
  bandWidth: [0, 1, 0.01, 0.66, "Band width", enamel],
  offset: [-0.45, 0.45, 0.01, 0, "Band offset", enamel],
  repeat: [1, 4, 1, 1, "Band count", enamel],
  accent: [0, 1, 0.01, 0.65, "Leg shields", enamel],
  jointWear: [0, 1, 0.01, 0.58, "Edge wear", surface],
  dust: [0, 1, 0.01, 0.43, "Road dust", surface],
  contrast: [0, 1, 0.01, 0.44, "Panel contrast", surface],
  rain: [0, 1, 0.01, 0.52, "Runoff", surface],
  gloss: [0, 1, 0.01, 0.35, "Clear coat", surface],
  pitch: [0.55, 1.6, 0.01, 1, "Panel spacing ×", surface],
  glow: [0, 3, 0.05, 1.05, "Marker emission", surface],
} as const satisfies Record<string, Range>;
export type Controls = Numeric<typeof ranges>;
export const { defaults, decode, fields } = controls(ranges);
