import type { GalleryField } from "@scenurgy/asset-sdk";
import type { CarrierRanges } from "./carrier-parameters";

/** Text IDs persist with exported settings. Their order is the provider's LOD order. */
export const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
];

/** @param ranges - The physical bounds enforced by the selected class.
 * @param liveries - Paint IDs admitted by that class's parameter codec.
 * @param text - Labels for the class-specific structures operated by these controls.
 * @returns Gallery controls shared by carriers with retracting hangars and a fixed drive bank.
 */
export function carrierFields(
  ranges: CarrierRanges,
  liveries: readonly string[],
  text: { readonly bridge: string; readonly hangar: string; readonly insignia: string },
): GalleryField[] {
  return [
    {
      key: "length",
      kind: "range",
      label: "Hull length",
      group: "Hull",
      unit: "m",
      ...ranges.length,
    },
    {
      key: "beam",
      kind: "range",
      label: "Beam",
      group: "Hull",
      unit: "%",
      ...ranges.beam,
      help: "Width relative to the reference hull at this length.",
    },
    {
      key: "bridgeHeight",
      kind: "range",
      label: "Bridge height",
      group: "Hull",
      unit: "%",
      ...ranges.bridgeHeight,
      help: text.bridge,
    },
    {
      key: "bayOpening",
      kind: "range",
      label: "Hangar opening",
      group: "Hull",
      unit: "%",
      ...ranges.bayOpening,
      help: text.hangar,
    },
    {
      key: "livery",
      kind: "select",
      label: "Livery",
      group: "Exterior",
      options: liveries.map((value) => ({
        value,
        label: value.charAt(0).toUpperCase() + value.slice(1),
      })),
    },
    { key: "insignia", kind: "toggle", label: text.insignia, group: "Exterior" },
    {
      key: "panelDensity",
      kind: "range",
      label: "Panel density",
      group: "Exterior",
      unit: "%",
      ...ranges.panelDensity,
    },
    {
      key: "engineGlow",
      kind: "range",
      label: "Engine glow",
      group: "Exterior",
      unit: "%",
      ...ranges.engineGlow,
    },
    { key: "runningLights", kind: "toggle", label: "Running lights", group: "Exterior" },
    {
      key: "seed",
      kind: "range",
      label: "Variation seed",
      min: 1,
      max: 99999,
      step: 1,
      group: "Exterior",
    },
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      options: levels,
      group: "Representation",
    },
  ];
}
