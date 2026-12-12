import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { defaults, laatDesign, liveries, ranges } from "./parameters";

const standard = { ...defaults, seed: 1729, lod: "near" } as const;

/** A gallery selection runs the same LAAT/i operation and metre-space LOD as an installed worker. */
export default {
  id: "laat-gunship",
  name: "Republic Gunship LAAT/i",
  description:
    "Inspect the tandem cockpits, sloping wings and open troop bay of a Republic gunship.",
  category: "Vehicles",
  tags: ["Star Wars", "Republic", "Gunship", "Troop transport", "Procedural"],
  featured: true,
  fields: [
    {
      key: "length",
      kind: "range",
      label: "Hull length",
      group: "Airframe",
      unit: "m",
      ...ranges.length,
    },
    {
      key: "wingspan",
      kind: "range",
      label: "Wingspan",
      group: "Airframe",
      unit: "%",
      ...ranges.wingspan,
      help: "Wingtip span relative to the standard airframe at this length.",
    },
    {
      key: "doorOpening",
      kind: "range",
      label: "Troop bay opening",
      group: "Airframe",
      unit: "%",
      ...ranges.doorOpening,
    },
    { key: "sidePods", kind: "toggle", label: "Side pods", group: "Airframe" },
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
      key: "weathering",
      kind: "range",
      label: "Weathering",
      group: "Exterior",
      unit: "%",
      ...ranges.weathering,
    },
    { key: "runningLights", kind: "toggle", label: "Running lights", group: "Exterior" },
    {
      key: "seed",
      kind: "range",
      label: "Variation seed",
      group: "Exterior",
      min: 1,
      max: 99999,
      step: 1,
    },
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    {
      name: "Republic transport",
      description:
        "Crimson markings, paired side pods and a fully open troop bay on the 17.69 m transport.",
      values: standard,
    },
    {
      name: "Cobalt patrol",
      description: "A freshly painted cobalt gunship with both troop bay doors closed.",
      values: { ...standard, livery: "cobalt", doorOpening: 0, weathering: 18, seed: 911 },
    },
    {
      name: "Field medevac",
      description:
        "A shorter, weathered ochre transport with its side pods removed and doors partly open.",
      values: {
        ...standard,
        length: 16.8,
        wingspan: 94,
        doorOpening: 65,
        sidePods: false,
        livery: "ochre",
        weathering: 82,
        runningLights: false,
        seed: 2603,
      },
    },
  ],
  /** @param values - Checked controls, including the editor's seed and LOD. @returns Owned display buffers. */
  async build(values) {
    const [{ starWarsManifest, linkLaat }, { finishes }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
    ]);
    const { seed, lod, ...params } = values;
    return buildGalleryProvider(
      starWarsManifest,
      linkLaat,
      { ...params, design: laatDesign },
      levels.findIndex((level) => level.value === lod),
      Number(seed),
      finishes(Number(params.weathering)),
    );
  },
} satisfies GalleryBuilder;
