import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { carrierFields, levels } from "../../shared/carrier-gallery";
import { defaults, liveries, ranges, venatorDesign } from "./parameters";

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
  fields: carrierFields(ranges, liveries, {
    bridge: "Height of the paired towers above the command deck.",
    hangar: "Slide apart the dorsal doors to reveal the flight deck.",
    insignia: "Republic insignia",
  }),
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
      import("../../../index"),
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
