import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { delta7Design } from "./identity";

const structure = "Airframe",
  pods = "Nacelles",
  cabin = "Pilot station",
  coatings = "Materials";
/** Controls and their gallery admission domains share a single source. All
 * dimensional sliders except length refer to the nominal 8 metre drawing.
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
  length: range(structure, "Drawing length", 8, 7, 10, 0.01, "m"),
  span: range(structure, "Tip-to-tip span", 4.96, 4.74, 5.96, 0.01, "m"),
  tip: range(structure, "Nose flat", 0.119, 0.07, 0.25, 0.001, "m"),
  chord: range(structure, "Trailing corner cut", 0.33, 0.2, 0.52, 0.01, "m"),
  edge: range(structure, "Leading bevel", 0.086, 0.045, 0.093, 0.001, "m"),
  stripe: range(structure, "Wing flash width", 77, 30, 100),
  markings: toggle(structure, "Wing inlays"),
  inverse: toggle(structure, "Reverse wing and central pigments", false),
  seams: range(structure, "Spanwise seams", 6, 2, 10, 1, ""),
  spine: range(structure, "Raised spine width", 0.24, 0.15, 0.35, 0.01, "m"),
  fin: range(structure, "Dorsal fin height", 1.06, 0.88, 1.39, 0.01, "m"),
  central: toggle(structure, "Move socket to central spine", false),
  socketZ: range(structure, "Socket position along length", -1.07, -1.15, -1, 0.01, "m"),
  retainer: toggle(structure, "Split retention fairing"),
  gear: toggle(structure, "Landing gear", false),
  stance: range(structure, "Deck height", 1.1, 0.99, 1.41, 0.01, "m"),
  shoe: range(structure, "Skid depth", 0.56, 0.4, 0.73, 0.01, "m"),
  spacing: range(pods, "Engine spacing", 1.53, 1.35, 1.7, 0.01, "m"),
  radius: range(pods, "Engine radius", 0.334, 0.273, 0.38, 0.001, "m"),
  ribCount: range(pods, "Sleeve bands", 6, 2, 9, 1, ""),
  vanes: range(pods, "Annulus flutes", 16, 7, 26, 1, ""),
  grilles: range(pods, "Cooling slots per side", 9, 4, 15, 1, ""),
  power: range(pods, "Drive emission", 46, 0, 100),
  detailedCockpit: toggle(cabin, "Detailed cockpit", false),
  interior: toggle(cabin, "Pilot furniture"),
  canopy: range(cabin, "Canopy opening", 0, 0, 100, 0.5, "°"),
  rise: range(cabin, "Canopy crown", 0.58, 0.51, 0.67, 0.01, "m"),
  opacity: range(cabin, "Pane opacity", 57, 6, 91),
  frame: range(cabin, "Frame width", 100, 80, 125),
  slide: range(cabin, "Seat travel", 0, -0.09, 0.1, 0.01, "m"),
  panelLights: range(cabin, "Panel emission", 68, 0, 100),
  switches: range(cabin, "Indicators per side", 6, 3, 9, 1, ""),
  enamel: colour("Hull paint", 0xe9e6da),
  squadron: colour("Markings", 0x9b2638),
  shellColor: colour("Lower hull", 0x7f7d80),
  capColor: colour("Edge trim", 0xd9a955),
  frameColor: colour("Canopy alloy", 0x727e89),
  glassColor: colour("Glazing", 0x172338),
  cushion: colour("Upholstery", 0x403837),
  glowColor: colour("Drive apertures", 0x77c6fc),
  wear: range(coatings, "Weathering", 51, 0, 100),
  polish: range(coatings, "Polish", 34, 0, 100),
};
export type Delta7Controls = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["value"];
};
export type Delta7Parameters = Delta7Controls & { readonly design: typeof delta7Design };
const entries = Object.entries(controls);
export const delta7Defaults = Object.fromEntries(
  entries.map(([k, v]) => [k, v.value]),
) as Delta7Controls;
export const delta7Fields: readonly GalleryField[] = entries.map(([key, { value, ...field }]) => {
  void value;
  return { key, ...field };
});
/** @param source - Sparse airframe controls, excluding the separately mounted
 * astromech. @returns A complete admitted edition with no inferred resident.
 * Checked gallery domains also reject fractional counts and packed RGB floats. */
export function decodeDelta7Parameters(source: unknown): Delta7Parameters {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    ("design" in source && source.design !== delta7Design)
  )
    throw new ContractFault("InvalidRequirement", "/delta7", "Invalid Aethersprite edition");
  const { design, ...raw } = source as Record<string, unknown>;
  void design;
  const admitted = checkedGalleryValues(
    { fields: delta7Fields },
    { ...delta7Defaults, ...raw },
  ) as Delta7Controls;
  return { ...admitted, design: delta7Design };
}
