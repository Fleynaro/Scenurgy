import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { triDesign } from "./identity";

const structure = "Droid core",
  pods = "Drive cluster",
  wings = "Crescent wings",
  coatings = "Livery";
/** Controls and their gallery admission domains share a single source. All
 * dimensional sliders except length refer to the nominal 5.4 metre drawing.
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
  length: range(structure, "Overall length", 5.4, 3.7, 8.2, 0.01, "m"),
  globe: range(structure, "Brain capsule radius", 100, 90, 108),
  hub: range(structure, "Hub diameter", 100, 72, 112),
  eyes: range(structure, "Optical lens size", 100, 77, 119),
  eyeLight: range(structure, "Optical power", 74, 0, 100),
  braces: range(structure, "Gyro frame thickness", 100, 72, 135),
  radial: range(wings, "Arch rise", 100, 91, 112),
  reach: range(wings, "Forward sweep", 100, 85, 112),
  width: range(wings, "Shell breadth", 100, 78, 123),
  opening: range(wings, "Crown gap", 9, 7, 14, 1, "°"),
  combs: range(wings, "Bridge ribs", 9, 5, 12, 1, ""),
  brow: toggle(wings, "Crest fairings"),
  lancets: toggle(wings, "Outboard pulse trim"),
  band: range(wings, "Accent band width", 100, 62, 122),
  teeth: range(wings, "Chevron count", 4, 0, 7, 1, ""),
  roundels: toggle(wings, "Hexagonal roundels"),
  pitch: range(pods, "Engine spacing", 100, 90, 116),
  bore: range(pods, "Housing diameter", 100, 86, 114),
  scallop: range(pods, "Cowl rake", 100, 0, 131),
  fans: range(pods, "Turbine vanes", 16, 8, 22, 1, ""),
  throat: range(pods, "Drive aperture", 100, 68, 125),
  driveLight: range(pods, "Engine power", 85, 0, 100),
  fins: toggle(pods, "Tail fins"),
  enamel: colour("Crescent paint", 0x56587f),
  fascia: colour("Aft inlay", 0x8a8684),
  rim: colour("Border metal", 0xb0aaa1),
  joint: colour("Recesses", 0x292734),
  pale: colour("Markings", 0xe7e6da),
  trim: colour("Core steel", 0x726d71),
  eyeColor: colour("Eyes", 0xff222b),
  glowColor: colour("Drive light", 0xff7615),
  wear: range(coatings, "Panel weathering", 48, 0, 100),
  polish: range(coatings, "Lacquer polish", 52, 0, 100),
  detailSeed: range(coatings, "Repair pattern", 731, 0, 65535, 1, ""),
};
export type TriControls = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["value"];
};
export type TriParameters = TriControls & { readonly design: typeof triDesign };
const entries = Object.entries(controls);
export const triDefaults = Object.fromEntries(entries.map(([k, v]) => [k, v.value])) as TriControls;
export const triFields: readonly GalleryField[] = entries.map(([key, { value, ...field }]) => {
  void value;
  return { key, ...field };
});
/** @param source - Sparse artwork controls. @returns A complete admitted edition with no invented fields.
 * Checked gallery domains also reject fractional counts and packed RGB floats. */
export function decodeTriParameters(source: unknown): TriParameters {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    (Object.getPrototypeOf(source) !== null &&
      Object.getPrototypeOf(source) !== Object.prototype) ||
    ("design" in source && source.design !== triDesign)
  )
    throw new ContractFault("InvalidRequirement", "/tri", "Invalid Droid Tri-Fighter edition");
  const { design, ...raw } = source as Record<string, unknown>;
  void design;
  const admitted = checkedGalleryValues(
    { fields: triFields },
    { ...triDefaults, ...raw },
  ) as TriControls;
  return { ...admitted, design: triDesign };
}
