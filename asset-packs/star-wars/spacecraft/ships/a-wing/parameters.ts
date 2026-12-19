import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { arrowDesign } from "./identity";

const structure = "Airframe",
  flight = "Flight deck",
  pods = "Exhausts",
  wings = "Stabilizers",
  coatings = "Livery";
/** Controls and their gallery admission domains share a single source. All
 * dimensional sliders except length refer to the nominal 6.9 metre drawing.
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
  length: range(structure, "Length", 6.9, 6.55, 7.6, 0.01, "m"),
  park: range(structure, "Landing gear and ground contact", 0, 0, 100),
  stance: range(structure, "Parked centre height", 1.48, 1.36, 1.62, 0.01, "m"),
  foot: range(structure, "Landing pad length", 0.34, 0.27, 0.39, 0.01, "m"),
  beam: range(structure, "Across shoulders", 3.91, 3.82, 4.25, 0.01, "m"),
  nose: range(structure, "Nose width", 1.38, 1.18, 1.6, 0.01, "m"),
  notch: range(structure, "Nose notch depth", 0.53, 0.22, 0.87, 0.01, "m"),
  gap: range(structure, "Notch opening", 0.068, 0.04, 0.135, 0.001, "m"),
  stripes: range(structure, "Spine width at cockpit", 1.32, 1.16, 1.48, 0.01, "m"),
  bays: range(structure, "Outer plating divisions", 7, 4, 10, 1, ""),
  span: range(wings, "Upper fin height", 100, 82, 112),
  skirt: range(wings, "Lower fin depth", 100, 78, 109),
  cant: range(wings, "Fin cant", 5, 0, 9, 1, "°"),
  sweep: range(wings, "Leading edge rake", 100, 65, 124),
  tips: toggle(wings, "Squadron stripes", false),
  canopy: range(flight, "Raise canopy", 0, 0, 86, 1, "°"),
  rise: range(flight, "Bubble rise", 0.56, 0.53, 0.66, 0.01, "m"),
  frame: range(flight, "Frame thickness", 100, 76, 128),
  opacity: range(flight, "Glass opacity", 52, 12, 78),
  slide: range(flight, "Seat adjustment", 0, -42, 42, 1, "mm"),
  grips: range(flight, "Grip spacing", 448, 390, 490, 1, "mm"),
  ribs: range(flight, "Seat ribs", 7, 4, 11, 1, ""),
  instruments: range(flight, "Panel lighting", 76, 0, 100),
  displays: toggle(flight, "Auxiliary displays"),
  detailedCockpit: toggle(flight, "Detailed pilot cockpit", false),
  bore: range(pods, "Pod radius", 0.429, 0.37, 0.445, 0.001, "m"),
  spacing: range(pods, "Exhaust spacing", 2.39, 2.31, 2.54, 0.01, "m"),
  bands: range(pods, "Jacket divisions", 5, 3, 8, 1, ""),
  ribsAft: range(pods, "Outlet teeth", 24, 12, 32, 1, ""),
  power: range(pods, "Power", 72, 0, 100),
  enamel: colour("Hull", 0xece6de),
  band: colour("Spine and pods", 0x812832),
  panel: colour("Service panels", 0x525056),
  marker: colour("Identification marks", 0xe3a23f),
  cushion: colour("Seat upholstery", 0x61392b),
  glass: colour("Canopy", 0x191d28),
  light: colour("Exhaust light", 0xffc439),
  wear: range(coatings, "Weathering", 41, 0, 100),
  polish: range(coatings, "Polish", 46, 0, 100),
  detailSeed: range(coatings, "Service marks", 1824, 0, 65535, 1, ""),
};
export type ArrowControls = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["value"];
};
export type ArrowParameters = ArrowControls & { readonly design: typeof arrowDesign };
const entries = Object.entries(controls);
export const arrowDefaults = Object.fromEntries(
  entries.map(([k, v]) => [k, v.value]),
) as ArrowControls;
export const arrowFields: readonly GalleryField[] = entries.map(([key, { value, ...field }]) => {
  void value;
  return { key, ...field };
});
/** @param source - Sparse artwork controls. @returns A complete admitted edition with no invented fields.
 * Checked gallery domains also reject fractional counts and packed RGB floats. */
export function decodeArrowParameters(source: unknown): ArrowParameters {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    (Object.getPrototypeOf(source) !== null &&
      Object.getPrototypeOf(source) !== Object.prototype) ||
    ("design" in source && source.design !== arrowDesign)
  )
    throw new ContractFault("InvalidRequirement", "/arrow", "Invalid Arrow edition");
  const { design, ...raw } = source as Record<string, unknown>;
  void design;
  const admitted = checkedGalleryValues(
    { fields: arrowFields },
    { ...arrowDefaults, ...raw },
  ) as ArrowControls;
  return { ...admitted, design: arrowDesign };
}
