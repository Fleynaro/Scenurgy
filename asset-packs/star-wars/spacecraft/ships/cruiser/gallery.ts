import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { arclightDesign } from "./identity";
import { defaults, liveries, ranges } from "./parameters";

/** The preview selector follows the provider's level order. Settings files retain the text IDs. */
const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
];

/** Editable examples of the same original cruiser family installed in the worker registry. */
export default {
  id: "arclight-cruiser",
  name: "Arclight cruiser",
  description: "Open the flight bay of a fleet cruiser, reshape its hull and choose its livery.",
  category: "Vehicles",
  tags: ["Star Wars", "Spacecraft", "Capital ship", "Procedural"],
  featured: true,
  fields: [
    {
      key: "length",
      kind: "range",
      label: "Hull length",
      unit: "m",
      group: "Hull",
      ...ranges.length,
    },
    {
      key: "beam",
      kind: "range",
      label: "Beam",
      help: "Width relative to the standard hull at this length.",
      group: "Hull",
      unit: "%",
      ...ranges.beam,
    },
    {
      key: "bridgeHeight",
      kind: "range",
      label: "Bridge height",
      help: "Height relative to the standard bridge at this length.",
      group: "Hull",
      unit: "%",
      ...ranges.bridgeHeight,
    },
    {
      key: "bayOpening",
      kind: "range",
      label: "Flight bay opening",
      help: "Set to zero to close the bay doors.",
      group: "Hull",
      unit: "%",
      ...ranges.bayOpening,
    },
    { key: "engineCount", kind: "range", label: "Engines", group: "Hull", ...ranges.engineCount },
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
    {
      key: "panelDensity",
      kind: "range",
      label: "Panel density",
      unit: "%",
      group: "Exterior",
      ...ranges.panelDensity,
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
      name: "Fleet standard",
      description: "A kilometre-long crimson hull with five engines and its flight bay open.",
      values: { ...defaults, seed: 1729, lod: "near" },
    },
    {
      name: "Deep survey",
      description: "A narrow cobalt hull with three engines, a raised bridge and closed bay doors.",
      values: {
        length: 740,
        beam: 85,
        bridgeHeight: 115,
        bayOpening: 0,
        engineCount: 3,
        livery: "cobalt",
        panelDensity: 45,
        runningLights: true,
        seed: 911,
        lod: "mid",
      },
    },
    {
      name: "Docked refit",
      description:
        "An ochre, broad-beamed cruiser with seven engines and its bay doors fully open.",
      values: {
        length: 1320,
        beam: 118,
        bridgeHeight: 90,
        bayOpening: 100,
        engineCount: 7,
        livery: "ochre",
        panelDensity: 90,
        runningLights: false,
        seed: 2603,
        lod: "far",
      },
    },
  ],
  /** @param values - Complete checked controls. @returns Owned display buffers from the selected production LOD. */
  async build(values) {
    const [{ starWarsManifest, linkArclight }, { finishes }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
    ]);
    const { seed, lod, ...params } = values;
    const extent = Number(params.length);
    return buildGalleryProvider(
      starWarsManifest,
      linkArclight,
      { ...params, design: arclightDesign },
      levels.findIndex((level) => level.value === lod),
      Number(seed),
      finishes,
      { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    );
  },
} satisfies GalleryBuilder;
