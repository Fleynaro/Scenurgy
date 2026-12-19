import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { arc170Design } from "./identity";

const structure = "Airframe",
  pods = "Nacelles",
  cabin = "Tandem stations",
  wings = "Airfoils",
  coatings = "Materials";
/** Controls and their gallery admission domains share a single source. All
 * dimensional sliders except length refer to the nominal 14.5 metre drawing.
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
  length: range(structure, "Drawing length", 14.5, 12, 17, 0.01, "m"),
  beam: range(structure, "Central half-beam", 1.34, 1.21, 1.42, 0.01, "m"),
  beak: range(structure, "Nose drop", 1.03, 0.65, 1.37, 0.01, "m"),
  stripe: range(structure, "Livery stripe height", 100, 36, 124),
  markings: toggle(structure, "Painted bands"),
  hatches: range(structure, "Side hatches", 6, 3, 9, 1, ""),
  retainer: toggle(structure, "Split neck collar"),
  gear: toggle(structure, "Landing gear", false),
  stance: range(structure, "Minimum deck height", 2.08, 1.94, 2.81, 0.01, "m"),
  span: range(wings, "Main span", 22.6, 20, 25, 0.01, "m"),
  sweep: range(wings, "Aft tip offset", 0.45, -0.4, 1.2, 0.01, "m"),
  tip: range(wings, "Painted tip extent", 30, 16, 44),
  foilAngle: range(wings, "Radiator opening per face", 23, 0, 38, 0.5, "°"),
  foilLength: range(wings, "Radiator reach", 67, 56, 79),
  cutout: range(wings, "Truss aperture length", 32, 21, 38),
  roundels: toggle(wings, "Radiator insignia"),
  vanes: range(wings, "Louvre count", 9, 4, 14, 1, ""),
  spar: range(wings, "Outboard spindle length", 6, 4.8, 6.65, 0.01, "m"),
  spread: range(pods, "Intake centre spacing", 5.6, 5.44, 6.45, 0.01, "m"),
  radius: range(pods, "Intake radius", 1.18, 1.03, 1.26, 0.01, "m"),
  inletBar: range(pods, "Intake bar inclination", 63, 0, 90, 0.5, "°"),
  ribCount: range(pods, "Intake flutes", 24, 12, 32, 1, ""),
  conduits: range(pods, "Visible service lines", 8, 4, 10, 1, ""),
  power: range(pods, "Drive emission", 62, 0, 100),
  interior: toggle(cabin, "Crew furniture"),
  detailedCockpit: toggle(cabin, "Detailed pilot instruments", false),
  canopy: range(cabin, "Pilot hood opening", 0, 0, 104, 0.5, "°"),
  aftCanopy: range(cabin, "Navigator hood opening", 0, 0, 104, 0.5, "°"),
  slide: range(cabin, "Pilot seat travel", 0, -0.08, 0.15, 0.01, "m"),
  aftSlide: range(cabin, "Navigator seat travel", 0, -0.08, 0.12, 0.01, "m"),
  dome: range(cabin, "Greenhouse rise", 100, 95, 115),
  opacity: range(cabin, "Canopy opacity", 55, 10, 90),
  frame: range(cabin, "Frame gauge", 100, 75, 122),
  panelLights: range(cabin, "Panel emission", 56, 0, 100),
  switches: range(cabin, "Console indicators per side", 6, 3, 9, 1, ""),
  enamel: colour("Fuselage paint", 0xded9ca),
  squadron: colour("Flight colour", 0x923239),
  shellColor: colour("Metal panel", 0x97968e),
  capColor: colour("Roundel centre", 0xe7c57a),
  frameColor: colour("Hood struts", 0xb6afa2),
  glassColor: colour("Glazing", 0x402619),
  cushion: colour("Upholstery", 0x4b342a),
  glowColor: colour("Drive aperture", 0xff356b),
  wear: range(coatings, "Weathering", 65, 0, 100),
  polish: range(coatings, "Clearcoat polish", 36, 0, 100),
};
export type Arc170Controls = {
  readonly [K in Exclude<keyof typeof controls, "detailedCockpit">]: (typeof controls)[K]["value"];
} & { readonly detailedCockpit?: boolean };
export type Arc170Parameters = Arc170Controls & { readonly design: typeof arc170Design };
const entries = Object.entries(controls);
export const arc170Defaults = Object.fromEntries(
  entries.map(([k, v]) => [k, v.value]),
) as Arc170Controls;
export const arc170Fields: readonly GalleryField[] = entries.map(([key, { value, ...field }]) => {
  void value;
  return { key, ...field };
});
/** @param source - Sparse airframe controls, excluding the separately mounted
 * astromech. @returns A complete admitted edition with no inferred resident.
 * Checked gallery domains also reject fractional counts and packed RGB floats. */
export function decodeArc170Parameters(source: unknown): Arc170Parameters {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    ("design" in source && source.design !== arc170Design)
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/arc170",
      "Invalid Aggressive ReConnaissance edition",
    );
  const { design, ...raw } = source as Record<string, unknown>;
  void design;
  const admitted = checkedGalleryValues(
    { fields: arc170Fields },
    { ...arc170Defaults, ...raw },
  ) as Arc170Controls;
  // Omit an inactive new key from canonical worker recipes: the shipped edition replays byte-for-byte.
  const { detailedCockpit, ...legacy } = admitted;
  return { ...legacy, ...(detailedCockpit ? { detailedCockpit: true } : {}), design: arc170Design };
}
