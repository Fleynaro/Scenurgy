import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { yWingDesign } from "./identity";

const structure = "Airframe",
  pods = "Nacelles",
  cabin = "Pilot station",
  coatings = "Materials";
/** Controls and their gallery admission domains share a single source. All
 * dimensional sliders except length refer to the nominal 16 metre drawing.
 * @param group - Inspector rollup. @param label - Visible name. @param value - Stock value.
 * @param min - First tick. @param max - Last tick. @param step - Tick size. @param unit - Readout. */
function range(
  group: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 1,
  unit = "%",
) {
  return { kind: "range" as const, group, label, value, min, max, step, unit };
}
/** @param group - Inspector rollup. @param label - Feature. @param value - Installed by default. */
const toggle = (group: string, label: string, value = true) => ({
  kind: "toggle" as const,
  group,
  label,
  value,
});
/** @param label - Paint region. @param value - Packed sRGB8 triplet. */
const colour = (label: string, value: number) => ({
  ...range(coatings, label, value, 0, 0xffffff, 1, ""),
  display: "color" as const,
});
const controls = {
  length: range(structure, "Overall drawing scale", 16, 13, 19, 0.01, "m"),
  noseWidth: range(structure, "Command pod beam", 3.68, 3.18, 4.1, 0.01, "m"),
  brow: range(structure, "Forward taper", 64, 55, 75),
  stripe: range(structure, "Shoulder stripe width", 95, 0, 115),
  markings: toggle(structure, "Squadron paint"),
  noseTips: toggle(structure, "Twin nose details"),
  crossWidth: range(structure, "Midship beam", 1.93, 1.74, 2.21, 0.01, "m"),
  conduitCount: range(structure, "Side service lines", 5, 2, 7, 1, ""),
  hatches: range(structure, "Access hatches", 5, 2, 8, 1, ""),
  retainer: toggle(structure, "Split astromech collar"),
  gear: toggle(structure, "Landing gear", false),
  stance: range(structure, "Deck height", 1.56, 1.32, 1.95, 0.01, "m"),
  span: range(pods, "Nacelle centre spacing", 7.06, 6.18, 8.62, 0.01, "m"),
  radius: range(pods, "Sleeve radius", 0.84, 0.72, 0.97, 0.01, "m"),
  capLength: range(pods, "Nose cap depth", 0.94, 0.64, 1.25, 0.01, "m"),
  ribCount: range(pods, "Collar flutes", 17, 6, 24, 1, ""),
  rails: range(pods, "Longitudinal rails", 4, 3, 5, 1, ""),
  railRoll: range(pods, "Rail clocking", 45, 0, 90, 1, "°"),
  ringSize: range(pods, "Aft ring diameter", 83, 69, 98),
  vanes: toggle(pods, "Curved aft vanes"),
  power: range(pods, "Drive emission", 67, 0, 100),
  interior: toggle(cabin, "Pilot furniture"),
  detailedCockpit: toggle(cabin, "Detailed cockpit", false),
  canopy: range(cabin, "Canopy opening", 0, 0, 80, 0.5, "°"),
  fragments: toggle(cabin, "Dorsal fittings"),
  opacity: range(cabin, "Pane opacity", 41, 6, 91),
  frame: range(cabin, "Frame width", 100, 80, 125),
  slide: range(cabin, "Seat travel", 0, -0.12, 0.19, 0.01, "m"),
  panelLights: range(cabin, "Panel emission", 68, 0, 100),
  switches: range(cabin, "Indicators per side", 6, 3, 9, 1, ""),
  enamel: colour("Pod enamel", 0xe9e6da),
  squadron: colour("Markings", 0xf1be29),
  shellColor: colour("Tubing and outer panels", 0x97968e),
  capColor: colour("Forward collar", 0x6c8091),
  frameColor: colour("Canopy alloy", 0x727e89),
  glassColor: colour("Glazing", 0x172338),
  cushion: colour("Upholstery", 0x403837),
  glowColor: colour("Drive apertures", 0xff7959),
  wear: range(coatings, "Weathering", 67, 0, 100),
  polish: range(coatings, "Polish", 34, 0, 100),
};
export type YWingControls = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["value"];
};
export type YWingParameters = YWingControls & { readonly design: typeof yWingDesign };
const entries = Object.entries(controls);
export const yWingDefaults = Object.fromEntries(
  entries.map(([k, v]) => [k, v.value]),
) as YWingControls;
export const yWingFields: readonly GalleryField[] = entries.map(([key, { value, ...field }]) => {
  void value;
  return { key, ...field };
});
/** @param source - Sparse airframe controls, excluding the separately mounted
 * astromech. @returns A complete admitted edition with no inferred resident.
 * Checked gallery domains also reject fractional counts and packed RGB floats. */
export function decodeYWingParameters(source: unknown): YWingParameters {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    ("design" in source && source.design !== yWingDesign)
  )
    throw new ContractFault("InvalidRequirement", "/yWing", "Invalid BTL-A4 edition");
  const { design, ...raw } = source as Record<string, unknown>;
  void design;
  const admitted = checkedGalleryValues(
    { fields: yWingFields },
    { ...yWingDefaults, ...raw },
  ) as YWingControls;
  return { ...admitted, design: yWingDesign };
}
