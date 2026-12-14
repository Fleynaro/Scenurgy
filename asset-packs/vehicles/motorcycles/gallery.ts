import { vehicleCard } from "../fabrication/card";
import type {
  AssetConstruction,
  GalleryBuildContext,
  GalleryBuilder,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { ContractFault } from "@scenurgy/contracts";
import { design, fields, parameters } from "./parameters";
import { presets } from "./presets";
const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
] as const;
/** One data-only editor. No meshes or anatomy shortcuts on the UI thread. */
const motorcycle: GalleryBuilder = vehicleCard({
  id: "motorcycle",
  name: "Modular motorcycle",
  category: "Vehicles",
  featured: true,
  description:
    "Shape the chassis, build a power unit and dress the bike from bare wire rims to a full touring outfit.",
  tags: [
    "Motorbike",
    "Motorcycle",
    "Sport",
    "Cruiser",
    "Enduro",
    "Scooter",
    "Sidecar",
    "Electric",
    "Procedural",
  ],
  fields: [
    ...fields,
    {
      key: "seed",
      label: "Registration seed",
      kind: "range",
      min: 1,
      max: 99999,
      step: 1,
      group: "Representation",
    },
    {
      key: "lod",
      label: "Geometry detail",
      kind: "select",
      options: levels,
      group: "Representation",
    },
  ],
  presets,
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 6,
    aspect: 300 / 180,
  },
  buildGeometry: preview,
});
export default [motorcycle] satisfies readonly GalleryBuilder[];

/** @param values - Complete Gallery settings. @param context - Optional sample budget.
 * @returns A checked provider model; display settings do not enter durable geometry. */
async function preview(values: GalleryValues, context: GalleryBuildContext) {
  const { seed, lod, ...raw } = values;
  const level = levels.findIndex((o) => o.value === lod);
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 1 || seed > 99999 || level < 0)
    throw new ContractFault("InvalidRequirement", "/motorcycles/preview", "Invalid detail or seed");
  const p = parameters(raw);
  const [{ motorcyclesManifest, linkMotorcycle }, { palette }, { motorcycleFittings }] =
    await Promise.all([import("./index"), import("./materials"), import("./showroom")]);
  const finishes = palette(p);
  let construction: AssetConstruction | undefined;
  const model = await buildGalleryProvider(
    motorcyclesManifest,
    linkMotorcycle,
    { ...p, design },
    level,
    seed,
    finishes,
    { min: [-8, 0, -8], max: [8, 8, 8] },
    "assembly",
    (installed) => {
      construction = installed;
    },
    context.geometryQuality,
  );
  if (!construction) throw Error("Missing motorcycle stock");
  return motorcycleFittings(model, p, construction);
}
