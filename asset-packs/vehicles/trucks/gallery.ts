import { vehicleCard } from "../fabrication/card";
import type { AssetConstruction, GalleryBuilder } from "@scenurgy/asset-sdk";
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

/** One editor entry for all body styles. Only the gallery owns the selection
 * state and camera. All mesh creation goes through the production link. */
const truck: GalleryBuilder = vehicleCard({
  id: "modular-truck",
  name: "Modular truck",
  description:
    "Fit a cab and running gear, swap freight bodies, then articulate up to two trailers.",
  category: "Vehicles",
  tags: ["Truck", "Lorry", "Freight", "Tanker", "Dump", "Trailer", "Van", "Procedural"],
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
        "/trucks/preview",
        "Invalid seed or geometry detail",
      );
    const p = parameters(source);
    const [{ trucksManifest, linkTruck }, { palette }, { truckFittings }] = await Promise.all([
      import("./index"),
      import("./materials"),
      import("./showroom"),
    ]);
    const finishes = palette(p);
    let assembly: AssetConstruction | undefined;
    const model = await buildGalleryProvider(
      trucksManifest,
      linkTruck,
      { ...p, design },
      level,
      seed,
      finishes,
      { min: [-160, 0, -160], max: [160, 80, 160] },
      "assembly",
      (construction) => {
        assembly = construction;
      },
      context.geometryQuality,
    );
    const equipped = truckFittings(model, p);
    if (!assembly || level === 2 || p.trailerCount) return equipped;
    const { truckDrive } = await import("./drive");
    return truckDrive(equipped, p, assembly);
  },
});
export default [truck] satisfies readonly GalleryBuilder[];
