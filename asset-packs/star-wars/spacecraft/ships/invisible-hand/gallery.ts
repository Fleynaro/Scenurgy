import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { carrierFields, levels } from "../../shared/carrier-gallery";
import { defaults, liveries, providenceDesign, ranges } from "./parameters";

const standard = { ...defaults, seed: 1729, lod: "near" } as const;

/** The flagship and two editable Providence-class configurations use the same production operation. */
export default {
  id: "invisible-hand",
  name: "Invisible Hand",
  description:
    "A Providence-class Separatist flagship with a rounded prow, tall command spire and open lateral hangars.",
  category: "Vehicles",
  tags: ["Star Wars", "Separatist", "Providence", "Spacecraft", "Capital ship", "Procedural"],
  featured: true,
  fields: carrierFields(ranges, liveries, {
    bridge: "Height of the aft command spire above the hull.",
    hangar: "Retract the lateral hangar doors to expose the flight bay.",
    insignia: "Separatist insignia",
  }),
  presets: [
    {
      name: "Invisible Hand",
      description:
        "A 1,088 m flagship with a blue hull ribbon, teardrop prow markings and open hangars.",
      values: standard,
    },
    {
      name: "Blockade stripes",
      description: "Blue and yellow flank stripes with the hangar doors half retracted.",
      values: { ...standard, livery: "blockade", bayOpening: 50, seed: 911 },
    },
    {
      name: "Graphite patrol",
      description: "Dark lacquer, shuttered hangars and dim drives with the navigation lights off.",
      values: {
        ...standard,
        livery: "graphite",
        bayOpening: 0,
        engineGlow: 18,
        runningLights: false,
        insignia: false,
        panelDensity: 40,
        seed: 2603,
      },
    },
  ],
  /** @param values - Validated editor controls. @returns The chosen LOD in the production provider's metre frame. */
  async build(values) {
    const [{ starWarsManifest, linkProvidence }, { finishes }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
    ]);
    const { seed, lod, ...params } = values;
    const extent = Number(params.length);
    return buildGalleryProvider(
      starWarsManifest,
      linkProvidence,
      { ...params, design: providenceDesign },
      levels.findIndex((level) => level.value === lod),
      Number(seed),
      finishes(Number(params.engineGlow), Number(params.panelDensity)),
      { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    );
  },
} satisfies GalleryBuilder;
