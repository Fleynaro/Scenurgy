import { vehicleCard } from "../fabrication/card";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { fields, parameters, reject } from "./parameters";
import { presets } from "./presets";
const levels = ["near", "mid", "far"];
/** The gallery supplies detail and seed as job context. It cannot author
 * a transform, mesh or manifest through this channel. */
const train: GalleryBuilder = vehicleCard({
  id: "modular-train",
  name: "Modular train",
  category: "Vehicles",
  description:
    "Build single rail vehicles or a mixed consist with independently detailed cars on straight or curved track.",
  tags: [
    "Train",
    "Railway",
    "Tram",
    "Metro",
    "Maglev",
    "Steam",
    "Passenger",
    "Freight",
    "Locomotive",
    "Monorail",
  ],
  heavy: true,
  featured: true,
  fields: [
    ...fields,
    {
      key: "seed",
      kind: "range",
      label: "Weathering seed",
      min: 1,
      max: 99999,
      step: 1,
      group: "Representation",
    },
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      options: levels.map((value) => ({
        value,
        label: { near: "Near", mid: "Medium", far: "Far" }[value] ?? value,
      })),
      group: "Representation",
    },
    {
      key: "near",
      kind: "range",
      label: "Cars at selected detail",
      min: 1,
      max: 64,
      step: 1,
      group: "Representation",
      help: "Keep the leading N cars at the selected level, then reduce detail every N cars. Individual pins take priority.",
      visibleWhen: [{ lod: ["near", "mid"] }],
    },
  ],
  presets,
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 6,
    aspect: 300 / 180,
  },
  /** @param context - Active curve budget. @param values - Inspector assignment. @returns Worker-owned draw buffers. */
  async buildGeometry(values, context) {
    const { seed, lod, near, ...settings } = values;
    if (
      typeof seed !== "number" ||
      !Number.isInteger(seed) ||
      seed < 1 ||
      seed > 99999 ||
      typeof lod !== "string" ||
      typeof near !== "number"
    )
      reject("preview");
    const { buildTrain } = await import("./showroom");
    return buildTrain(
      parameters(settings),
      levels.indexOf(lod),
      seed,
      near,
      context.geometryQuality,
    );
  },
});
export default [train] satisfies readonly GalleryBuilder[];
