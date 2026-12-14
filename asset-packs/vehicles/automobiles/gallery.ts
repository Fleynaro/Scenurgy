import { vehicleCard } from "../fabrication/card";
import type { GalleryBuilder, GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { fields } from "./parameters";
import { cabinDetailFields, defaultCabinDetail } from "./cabin-interior";
import { serviceDefaults, serviceFields } from "./service-settings";
import { presets } from "./presets";

/** Ordered exactly as the three provider representations. */
const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
] as const;

const oldFields = [
  ...fields,
  {
    key: "seed",
    kind: "range",
    label: "Registration seed",
    min: 1,
    max: 99999,
    step: 1,
    group: "Representation",
  },
  {
    key: "lod",
    kind: "select",
    label: "Geometry detail",
    options: levels,
    group: "Representation",
  },
] as const satisfies readonly GalleryField[];

/** One editor entry for all body styles. Only the gallery owns the selection
 * state and camera. All mesh creation goes through the production link. */
const automobile: GalleryBuilder = vehicleCard({
  id: "modern-car",
  previousKeys: ["automobiles/modern-car"],
  name: "Modern car",
  description:
    "Shape a city hatch, sports sedan, off-roader or track car. Tune the body, lights, wheels, cabin and paint independently.",
  category: "Vehicles",
  tags: ["Automobiles", "Car", "Sedan", "Coupe", "SUV", "Pickup", "Supercar", "Van", "Procedural"],
  featured: true,
  fields: [...oldFields, ...serviceFields, ...cabinDetailFields],
  previousSettings: [
    {
      fields: oldFields,
      additions: { ...serviceDefaults, ...defaultCabinDetail },
      alsoDestructible: true,
    },
  ],
  presets: presets.map((preset) => ({
    ...preset,
    values: { ...serviceDefaults, ...defaultCabinDetail, ...preset.values },
  })),
  // Row-major thumbnails of the real near-level builds. Keep the atlas in
  // showroom order. Its URL is resolved by Vite for both worker entry points.
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 4,
    aspect: 272 / 164,
  },
  /** @param context - Active curve budget. @param values - Editor controls, including seed and selected detail.
   * @returns Validated material batches with exact picking ranges and part counts. */
  async buildGeometry(values, context) {
    const { seed, lod, ...source } = values;
    const level = levels.findIndex(({ value }) => lod === value);
    if (
      typeof seed !== "number" ||
      !Number.isInteger(seed) ||
      seed < 1 ||
      seed > 99999 ||
      level < 0
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/automobiles/preview",
        "Invalid seed or geometry detail",
      );
    const { buildAutomobilePreview } = await import("./preview");
    return buildAutomobilePreview(source, level, seed, context.geometryQuality);
  },
});
export default [automobile] satisfies readonly GalleryBuilder[];
