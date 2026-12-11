import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { defaults, liveries, ranges, venatorDesign } from "./parameters";

/** Text IDs persist with exported settings. Their order is the provider's LOD order. */
const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
];

const standard = { ...defaults, seed: 1729, lod: "near" } as const;

/** Inspection controls and complete gallery examples of the worker's procedural Venator. */
export default {
  id: "venator",
  name: "Venator-class Star Destroyer",
  description:
    "Inspect the Republic carrier’s twin bridges, recessed flight deck and main engines.",
  category: "Vehicles",
  tags: ["Star Wars", "Republic", "Spacecraft", "Capital ship", "Procedural"],
  featured: true,
  fields: [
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
      help: "Height of the paired towers above the command deck.",
    },
    {
      key: "bayOpening",
      kind: "range",
      label: "Hangar opening",
      group: "Hull",
      unit: "%",
      ...ranges.bayOpening,
      help: "Slide apart the dorsal doors to reveal the flight deck.",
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
    { key: "insignia", kind: "toggle", label: "Republic insignia", group: "Exterior" },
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
  ],
  presets: [
    {
      name: "Republic fleet",
      description: "A 1,137 m carrier in Republic markings with its dorsal hangar secured.",
      values: standard,
    },
    {
      name: "Scarlet hull",
      description: "Clean plating and a scarlet flight deck, with the Republic roundels removed.",
      values: { ...standard, livery: "scarlet", insignia: false, panelDensity: 12, seed: 911 },
    },
    {
      name: "Open hangar",
      description: "A cobalt carrier with its flight deck exposed between fully retracted doors.",
      values: { ...standard, livery: "cobalt", bayOpening: 100, seed: 2603 },
    },
  ],
  /** @param values - Validated controls. @returns The production provider's selected LOD in local metres. */
  async build(values) {
    const [{ starWarsManifest, linkVenator }, { finishes }] = await Promise.all([
      import("../index"),
      import("./materials"),
    ]);
    const { seed, lod, ...params } = values;
    const extent = Number(params.length);
    return buildGalleryProvider(
      starWarsManifest,
      linkVenator,
      { ...params, design: venatorDesign },
      levels.findIndex((level) => level.value === lod),
      Number(seed),
      finishes(Number(params.engineGlow), Number(params.panelDensity)),
      { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    );
  },
} satisfies GalleryBuilder;
