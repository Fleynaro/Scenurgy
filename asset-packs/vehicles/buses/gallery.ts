import { roadWheelsets } from "../fabrication/road-wheelsets";
import { layout } from "./layout";
import { vehicleCard } from "../fabrication/card";
import type { AssetConstruction, GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import { ContractFault } from "@scenurgy/contracts";
import { design, fields, parameters } from "./parameters";
import { presets } from "./presets";
import { boardingMechanisms } from "./sides/door-mechanisms";

/** Ordered exactly as the three provider representations. */
const levels = [
  { value: "near", label: "Near" },
  { value: "mid", label: "Medium" },
  { value: "far", label: "Far" },
] as const;

/** One editor entry for all body styles. Only the gallery owns the selection
 * state and camera. All mesh creation goes through the production link. */
const bus: GalleryBuilder = vehicleCard({
  id: "passenger-bus",
  name: "Passenger bus",
  description:
    "Shape the body, place entrances and furnish up to two decks across three articulated sections.",
  category: "Vehicles",
  tags: [
    "Bus",
    "Coach",
    "Minibus",
    "School",
    "Shuttle",
    "Trolleybus",
    "Articulated",
    "Double decker",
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
        "/buses/preview",
        "Invalid seed or geometry detail",
      );
    const p = parameters(source);
    const [{ busesManifest, linkBus }, { palette }] = await Promise.all([
      import("./index"),
      import("./materials"),
    ]);
    const motion = galleryArticulation(boardingMechanisms(p));
    let assembly: AssetConstruction | undefined;
    const model = await buildGalleryProvider(
      busesManifest,
      linkBus,
      { ...p, design },
      level,
      seed,
      palette(p),
      { min: [-160, 0, -160], max: [160, 80, 160] },
      "assembly",
      (construction) => {
        assembly = construction;
        motion.capture(construction);
      },
      context.geometryQuality,
    );
    const units = layout(p);
    const equipped = roadWheelsets(
      motion.publish(model),
      units.map((unit) => ({
        ...unit,
        axles: unit.axles.map((z, i) => ({ beam: "frame.axle" + String(i), z, lift: 0 })),
      })),
      p.scale,
    );
    const [lead, second] = units;
    if (!assembly || level === 2 || !p.driverCab || !lead || second) return equipped;
    const { busDrive } = await import("./drive");
    return busDrive(equipped, p, lead, assembly);
  },
});
export default [bus] satisfies readonly GalleryBuilder[];
