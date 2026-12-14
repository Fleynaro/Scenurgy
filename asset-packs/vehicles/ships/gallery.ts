import { vehicleCard } from "../fabrication/card";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { ContractFault } from "@scenurgy/contracts";
import { design, fields, parameters } from "./parameters";
import { presets } from "./presets";

/** Ordered exactly as the three provider representations. */
const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
] as const;

/** One editor entry for all vessel configurations. Only the gallery owns the selection
 * state and camera. All mesh creation goes through the production link. */
const ships: GalleryBuilder = vehicleCard({
  id: "procedural-ships",
  name: "Ships and boats",
  description:
    "Loft hulls from a launch to an ocean carrier. Mix deckhouses, working loads and wind rigs.",
  category: "Vehicles",
  tags: ["Ship", "Boat", "Yacht", "Sail", "Ferry", "Carrier", "Steamer", "Coastal", "Procedural"],
  featured: true,
  fields: [
    ...fields,
    {
      key: "seed",
      kind: "range",
      label: "Cargo variation seed",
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
  ],
  presets,
  // One packed image keeps opening the selector independent of 48 mesh jobs.
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 6,
    aspect: 320 / 180,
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
        "/ships/preview",
        "Invalid seed or geometry detail",
      );
    const p = parameters(source);
    const [{ shipsManifest, linkShip }, { palette }, { shipFittings }] = await Promise.all([
      import("./index"),
      import("./materials"),
      import("./showroom"),
    ]);
    const finishes = palette(p);
    const model = await buildGalleryProvider(
      shipsManifest,
      linkShip,
      { ...p, design },
      level,
      seed,
      finishes,
      { min: [-600, -300, -600], max: [600, 400, 600] },
      "assembly",
      undefined,
      context.geometryQuality,
    );
    return shipFittings(model, p, level, finishes);
  },
});
export default [ships] satisfies readonly GalleryBuilder[];
