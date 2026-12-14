import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { defaults, deathStarDesign, ranges } from "./parameters";

const standard = { ...defaults, seed: 1729, lod: "near" } as const;

/** Each example is an editable assignment for the same worker operation. */
export default {
  id: "death-star",
  name: "Death Star",
  description:
    "An Imperial battle station with a recessed equatorial trench, illuminated armour panels and a movable dish.",
  category: "Structures",
  tags: ["Star Wars", "Empire", "Space station", "Death Star II", "Procedural"],
  featured: true,
  fields: [
    {
      key: "diameter",
      kind: "range",
      label: "Station diameter",
      group: "Station",
      unit: "m",
      ...ranges.diameter,
    },
    {
      key: "incompleteness",
      kind: "range",
      label: "Incompleteness",
      group: "Station",
      unit: "%",
      ...ranges.incompleteness,
      help: "Expose more decks and unfinished trusses on the same flank. 0 gives a complete sphere. 100 gives the deepest cut.",
    },
    {
      key: "dishHeight",
      kind: "range",
      label: "Dish height",
      group: "Station",
      unit: "%",
      ...ranges.dishHeight,
      help: "Lift the dish from its seat. Full travel is 8% of the station diameter.",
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
      name: "Death Star",
      description: "Complete armour, lit windows and a recessed dish.",
      values: standard,
    },
    {
      name: "Death Star II",
      description:
        "Unfinished sectors reveal stacked decks and construction trusses above and below the equator.",
      values: { ...standard, incompleteness: 88 },
    },
    {
      name: "Raised dish",
      description: "The dish stands clear of its seat on a ribbed, illuminated carriage.",
      values: { ...standard, dishHeight: 85 },
    },
  ],
  /** @param values - Checked controls. @returns The selected production station mesh in metres. */
  async build(values) {
    const [{ starWarsManifest, linkDeathStar }, { finishes }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
    ]);
    const { seed, lod, ...params } = values;
    const size = Number(params.diameter);
    return buildGalleryProvider(
      starWarsManifest,
      linkDeathStar,
      { ...params, design: deathStarDesign },
      levels.findIndex((level) => level.value === lod),
      Number(seed),
      finishes,
      { min: [-size, -size, -size], max: [size, size, size] },
    );
  },
} satisfies GalleryBuilder;
