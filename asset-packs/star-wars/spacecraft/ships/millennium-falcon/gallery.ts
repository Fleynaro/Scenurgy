import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { defaults, dishes, falconDesign, liveries, ranges } from "./parameters";

const standard = { ...defaults, seed: 1729, lod: "near" } as const;

/** @param value - Serialized choice. @returns Its display label alongside the original recipe ID. */
const option = (value: string) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
});

/** One worker operation builds all editable YT-1300 exteriors. The gallery never allocates a World subject. */
export default {
  id: "millennium-falcon",
  name: "Millennium Falcon",
  description:
    "A YT-1300 light freighter with a split bow, offset cockpit and a curved blue drive band.",
  category: "Vehicles",
  tags: ["Star Wars", "YT-1300", "Freighter", "Spacecraft", "Procedural"],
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
      help: "Width relative to the standard hull at this length.",
    },
    {
      key: "dish",
      kind: "select",
      label: "Sensor dish",
      group: "Hull",
      options: dishes.map(option),
    },
    {
      key: "dishAngle",
      kind: "range",
      label: "Dish angle",
      group: "Hull",
      unit: "°",
      ...ranges.dishAngle,
    },
    {
      key: "livery",
      kind: "select",
      label: "Livery",
      group: "Exterior",
      options: liveries.map(option),
    },
    {
      key: "panelDensity",
      kind: "range",
      label: "Panel density",
      group: "Exterior",
      unit: "%",
      ...ranges.panelDensity,
    },
    {
      key: "weathering",
      kind: "range",
      label: "Weathering",
      group: "Exterior",
      unit: "%",
      ...ranges.weathering,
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
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    {
      name: "Millennium Falcon",
      description: "Worn ivory plates, muted red and ochre markings and a round sensor dish.",
      values: standard,
    },
    {
      name: "Blue refit",
      description: "Fresh blue markings and a rectangular dish tilted to 35°.",
      values: {
        ...standard,
        seed: 911,
        livery: "blue",
        dish: "rectangular",
        dishAngle: 35,
        weathering: 15,
      },
    },
    {
      name: "Silent runner",
      description: "Graphite markings, a 5° dish tilt and a dim drive with the running lights off.",
      values: {
        ...standard,
        seed: 2603,
        livery: "graphite",
        dishAngle: 5,
        runningLights: false,
        engineGlow: 12,
        panelDensity: 55,
        weathering: 60,
      },
    },
  ],
  /** @param values - Complete checked controls. @returns The chosen provider LOD and its inspection swatches. */
  async build(values) {
    const [{ starWarsManifest, linkFalcon }, { finishes }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
    ]);
    const { seed, lod, ...params } = values;
    const extent = Number(params.length);
    return buildGalleryProvider(
      starWarsManifest,
      linkFalcon,
      { ...params, design: falconDesign },
      levels.findIndex((level) => level.value === lod),
      Number(seed),
      finishes(Number(params.engineGlow), Number(params.weathering)),
      { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    );
  },
} satisfies GalleryBuilder;
