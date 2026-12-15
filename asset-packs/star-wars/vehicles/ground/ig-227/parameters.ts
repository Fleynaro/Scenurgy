import {
  color,
  common,
  controls,
  type Numeric,
  type Range,
  type Stock,
} from "../../../shared/deck-vehicle/controls";
import { identity } from "../../../shared/deck-vehicle/identity";
import type { Skin } from "../../../shared/deck-vehicle/skin";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";

/** The reference views give relative, not surveyed, dimensions. One radius
 * fixes the deck datum, both steering chains and the camera scale. */
export const radius = 3.4;
const wheel = "Open rings",
  frame = "Carriers",
  shell = "Centre pod",
  paint = "Coatings";
const ranges = {
  scale: common.scale,
  lod: common.lod,
  track: [5.5, 6.6, 0.01, 5.94, "Wheel spacing (m)", wheel],
  depth: [0.44, 0.57, 0.01, 0.51, "Rim depth (m)", wheel],
  band: [0.19, 0.29, 0.01, 0.24, "Running band width (m)", wheel],
  sectors: [12, 20, 2, 16, "Rim shoes per side", wheel],
  ribs: [7, 12, 1, 10, "Ridges per shoe", wheel],
  window: [0.23, 0.58, 0.01, 0.44, "Open web fraction", wheel],
  arc: [0.15, 0.42, 0.01, 0.29, "Bow rise (m)", frame],
  knuckle: [0.28, 0.38, 0.01, 0.35, "Side bearing radius (m)", frame],
  steer: [4, 12, 0.5, 10, "Steering limit (°)", frame],
  rollTime: [0.6, 3.6, 0.1, 1.8, "Revolution (s)", frame],
  breadth: [0.86, 1.12, 0.01, 1, "Shell width ×", shell],
  length: [0.88, 1.18, 0.01, 1, "Shell length ×", shell],
  dome: [0.8, 1.22, 0.01, 1, "Cowl rise ×", shell],
  vents: [10, 24, 1, 17, "Vertical louvres", shell],
  eye: [0.09, 0.17, 0.01, 0.12, "Eye radius (m)", shell],
  shoulders: [0, 1, 1, 1, "Dorsal relief", shell],
  seed: [0, 65535, 1, 227, "Finish seed", paint],
  shellTint: color("Shell alloy", 0xbeb39c),
  strutTint: color("Burnished metal", 0x8a837a),
  trimTint: color("Bow enamel", 0xb68a61),
  treadTint: color("Running band", 0x9a6556),
  jointTint: color("Dark recesses", 0x473f3d),
  lightTint: color("Optic", 0xff581a),
  gloss: common.gloss,
  wear: common.wear,
  variation: common.variation,
  glow: common.glow,
} as const satisfies Record<string, Range>;
export type Ig227Controls = Numeric<typeof ranges>;
export const { fields, defaults, decode } = controls(ranges);
export type Rig = Skin<Ig227Controls & Stock & { readonly geometry: GalleryGeometryQuality }>;
/** Build-time owner types shared by the inspection and semantic output.
 * A plate, for example, belongs to a shoe and moves with it, not the arch. */
export const vocabulary = identity("ig227", {
  arm: "Cranked suspension arm",
  brace: "Link brace",
  swivel: "Steering joint",
  bogie: "Ring carrier",
  bow: "Suspended spring bow",
  damper: "Spring stack",
  bearing: "Side bearing",
  guard: "Split guide shoe",
  ring: "Annular wheel",
  sector: "Rim segment",
  tread: "Running surface",
  inset: "Recessed plate",
  head: "Sensor housing",
  brow: "Crest panel",
  mask: "Cheek plate",
  pod: "Dorsal relief",
  stud: "Raised boss",
  hoop: "Lifting eye",
  chin: "Lower fairing",
  vent: "Air intake",
  tip: "Lower vane",
});
export const ig227Symbols = vocabulary.symbols;
