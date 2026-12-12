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

/** One editor entry for all civil airframes. Only the gallery owns the selection
 * state and camera. All mesh creation goes through the production link. */
const aircraft: GalleryBuilder = {
  id: "civil-aircraft",
  name: "Civil aircraft",
  description:
    "Shape an airframe, fit lifting surfaces and propulsion, then arrange cabins or cargo.",
  category: "Vehicles",
  tags: [
    "Aircraft",
    "Airplane",
    "Airliner",
    "Glider",
    "Helicopter",
    "Drone",
    "eVTOL",
    "Airship",
    "Procedural",
  ],
  featured: true,
  fields: [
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
  ],
  presets,
  // Row-major thumbnails of the real near-level builds. Keep the atlas in
  // showroom order. Its URL is resolved by Vite for both worker entry points.
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 6,
    aspect: 300 / 180,
  },
  /** @param values - Editor controls, including seed and selected detail.
   * @returns Validated material batches with exact picking ranges and part counts. */
  async build(values) {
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
        "/aircraft/preview",
        "Invalid seed or geometry detail",
      );
    const p = parameters(source);
    const [{ aircraftManifest, linkAircraft }, { palette }] = await Promise.all([
      import("./index"),
      import("./materials"),
    ]);
    return buildGalleryProvider(
      aircraftManifest,
      linkAircraft,
      { ...p, design },
      level,
      seed,
      palette(p),
      { min: [-600, -300, -600], max: [600, 400, 600] },
      "assembly",
    );
  },
};
export default [aircraft] satisfies readonly GalleryBuilder[];
