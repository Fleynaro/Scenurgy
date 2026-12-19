import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { nimbusDesign } from "./identity";

const structure="Airframe", flight="Flight deck", pods="Exhausts", wings="Hub and vanes", coatings="Livery";
/** Controls and their gallery admission domains share a single source. All
 * dimensional sliders except length refer to the nominal 7.9 metre drawing.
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
  length:range(structure,"Flight length",7.9,7.3,8.6,.01,"m"),
  park:range(structure,"Fold, lower gear and settle",0,0,100),
  stance:range(structure,"Parked bearing height",1.51,1.48,1.72,.01,"m"),
  foot:range(structure,"Landing shoe length",.32,.26,.36,.01,"m"),
  beam:range(structure,"Hub separation",4.12,4,4.6,.01,"m"),
  nose:range(structure,"Tip width",.24,.15,.4,.01,"m"),
  spine:range(structure,"Dorsal vane extension",100,82,108),
  crest:toggle(structure,"Wing-root roundels"),
  stripes:range(structure,"Leading stripe width",100,42,116),
  span:range(wings,"Radiator height",100,89,108),
  chord:range(wings,"Radiator chord",100,87,104),
  cant:range(wings,"Tip cant",6,3,8,1,"°"),
  spokes:range(wings,"Bearing spokes",6,5,9,1,""),
  bands:range(wings,"Panel divisions",4,2,7,1,""),
  tips:toggle(wings,"Tip markings"),
  detailedCockpit:toggle(flight,"Detailed cockpit",false),
  canopy:range(flight,"Raise canopy",0,0,80,1,"°"),
  rise:range(flight,"Bubble rise",.66,.59,.73,.01,"m"),
  frame:range(flight,"Frame thickness",100,76,128),
  opacity:range(flight,"Glass opacity",42,12,78),
  slide:range(flight,"Seat adjustment",0,-55,55,1,"mm"),
  grips:range(flight,"Grip spacing",450,390,490,1,"mm"),
  ribs:range(flight,"Seat ribs",7,4,11,1,""),
  instruments:range(flight,"Panel lighting",76,0,100),
  displays:toggle(flight,"Auxiliary displays"),
  bore:range(pods,"Outlet radius",.42,.36,.44,.01,"m"),
  ribsAft:range(pods,"Outlet ribs",24,12,30,1,""),
  power:range(pods,"Power",72,0,100),
  enamel:colour("Plating",0xe3dfd1),
  band:colour("Band and hubs",0x95464c),
  panel:colour("Radiator insets",0x49494a),
  marker:colour("Warning triangles",0xe0a947),
  cushion:colour("Seat upholstery",0x624636),
  glass:colour("Canopy",0x322d3a),
  light:colour("Exhaust light",0x86cdff),
  wear:range(coatings,"Weathering",56,0,100),
  polish:range(coatings,"Polish",42,0,100),
  detailSeed:range(coatings,"Service marks",304,0,65535,1,""),
};
export type NimbusControls = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["value"];
};
export type NimbusParameters = NimbusControls & { readonly design: typeof nimbusDesign };
const entries = Object.entries(controls);
export const nimbusDefaults = Object.fromEntries(entries.map(([k, v]) => [k, v.value])) as NimbusControls;
export const nimbusFields: readonly GalleryField[] = entries.map(([key, { value, ...field }]) => {
  void value;
  return { key, ...field };
});
/** @param source - Sparse artwork controls. @returns A complete admitted edition with no invented fields.
 * Checked gallery domains also reject fractional counts and packed RGB floats. */
export function decodeNimbusParameters(source: unknown): NimbusParameters {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    (Object.getPrototypeOf(source) !== null &&
      Object.getPrototypeOf(source) !== Object.prototype) ||
    ("design" in source && source.design !== nimbusDesign)
  )
    throw new ContractFault("InvalidRequirement", "/nimbus", "Invalid Nimbus edition");
  const { design, ...raw } = source as Record<string, unknown>;
  void design;
  const admitted = checkedGalleryValues(
    { fields: nimbusFields },
    { ...nimbusDefaults, ...raw },
  ) as NimbusControls;
  return { ...admitted, design: nimbusDesign };
}
