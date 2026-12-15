import type {
  GalleryBuilder,
  GalleryGeometryQuality,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { common, color, controls } from "../../../shared/deck-vehicle/controls";

/** Numeric controls describe independent dimensions, station relief and paint.
 * The saddle is always vacant. No preset selects a hidden geometry branch. */
const domain = controls({
  scale: [0.74, 1.4, 0.01, 1, "Overall scale ×", "Proportions"],
  breadth: [0.92, 1.12, 0.01, 1, "Beam ×", "Proportions"],
  spine: [0.92, 1.12, 0.01, 1, "Spine length ×", "Proportions"],
  height: [0.93, 1.1, 0.01, 1, "Profile height ×", "Proportions"],
  lift: [0.13, 0.65, 0.005, 0.285, "Parked clearance (m)", "Hover"],
  travel: [0.1, 0.64, 0.01, 0.3, "Inspection rise (m)", "Hover"],
  steerLimit: [3, 16, 1, 10, "Handlebar yaw per side (°)", "Controls"],
  ribs: [3, 9, 1, 6, "Bands per grip", "Controls"],
  shellTint: color("Plate enamel", 0xc7c4b8),
  stripeTint: color("Contrasting flash", 0x873437),
  cheekTint: color("Outer cowl", 0xb7b3ac),
  seatTint: color("Upholstery", 0x413832),
  trimTint: color("Recess alloy", 0x473f3c),
  jointTint: color("Rubber and cable", 0x222122),
  strutTint: color("Brushed metal", 0x777578),
  lightTint: color("Tail indicator", 0xfc582c),
  wear: common.wear,
  gloss: common.gloss,
  variation: common.variation,
  glow: common.glow,
  seed: [0, 65535, 1, 483, "Patina seed", "Coatings"],
  lod: common.lod,
});
export type BarcRecipe = typeof domain.defaults;
export const barcDefaults = domain.defaults;
export { barcSymbols } from "./identity";

/** BARC art provider. The survey and construction methods are lazy; merely
 * searching the gallery fetches neither vertices nor a source-file loader. */
export class BarcSpeederBuilder {
  /** @param patch - Independent fields; unknown keys or invalid increments reject.
   * @param texture - Surface tier. @param quality - Local hardware relief budget.
   * @returns A new riderless deck asset with motion and attachment metadata. */
  async build(
    patch: Partial<BarcRecipe> = {},
    texture: GalleryTextureQuality = "standard",
    quality: GalleryGeometryQuality = "standard",
  ) {
    return this.place("barc", [0, 0, 0], 0, patch, texture, quality);
  }
  /** @param id - Occurrence-local root. @param at - Support plane (metres).
   * @param yaw - Rotation around +Y in radians. @param patch - Recipe overrides.
   * @param texture - Procedural coating budget. @param quality - Geometry budget.
   * @returns The same artwork, transformed exactly once into its destination frame. */
  async place(
    id: string,
    at: Vec3,
    yaw = 0,
    patch: Partial<BarcRecipe> = {},
    texture: GalleryTextureQuality = "standard",
    quality: GalleryGeometryQuality = "standard",
  ) {
    const recipe = domain.decode(patch);
    const { assemble } = await import("./assembly");
    return assemble(id, at, yaw, recipe, texture, quality);
  }
}
const provider = new BarcSpeederBuilder();
export const buildBarcSpeeder = provider.build.bind(provider);
export const placeBarcSpeeder = provider.place.bind(provider);

/** @param name - Editable example label. @param description - Preview note.
 * @param patch - Deviations from the measured bike. @returns Complete controls. */
function preset(name: string, description: string, patch: Partial<BarcRecipe> = {}) {
  return { name, description, values: { ...domain.decode(patch) } };
}
export const barcGallery: GalleryBuilder = {
  id: "barc-speeder",
  name: "BARC Speeder",
  category: "Vehicles",
  description:
    "Republic single-seat repulsorbike of the Clone Wars. A broad intake, burgundy dorsal stripe and outboard pods distinguish its long body. Inspect the unoccupied saddle, working bars and foot supports.",
  tags: ["BARC", "speeder bike", "Clone Wars", "Republic", "спидер", "спидербайк"],
  fields: domain.fields,
  geometryQuality: true,
  presets: [
    preset("Republic · ivory", "Warm ivory shell with a deep red stripe and recessed intake."),
    preset("Courier · glacier", "Compact cobalt cowl, pale trim and a cold indicator.", {
      spine: 0.94,
      breadth: 0.95,
      height: 0.98,
      lift: 0.2,
      shellTint: 0x647a91,
      cheekTint: 0x435269,
      stripeTint: 0xd7d2bb,
      lightTint: 0x68d4ff,
      seatTint: 0x302c2b,
      wear: 0.15,
      gloss: 0.72,
      seed: 207,
    }),
    preset("Frontier · ochre", "Longer station, sand-worn paint and a brown saddle.", {
      spine: 1.09,
      breadth: 1.08,
      shellTint: 0xc8af8a,
      cheekTint: 0x84705f,
      stripeTint: 0x964925,
      ribs: 9,
      wear: 0.9,
      variation: 0.85,
      seatTint: 0x64412b,
      lift: 0.39,
      seed: 631,
    }),
    preset("Evening · slate", "Broad, low graphite body with vermilion accents.", {
      height: 0.94,
      lift: 0.15,
      travel: 0.47,
      breadth: 1.11,
      steerLimit: 15,
      shellTint: 0x494849,
      stripeTint: 0xbf4841,
      cheekTint: 0x393839,
      lightTint: 0xff762d,
      glow: 1.4,
      gloss: 0.8,
      wear: 0.25,
      seed: 350,
    }),
  ],
  build: (values) => buildBarcSpeeder(values as Partial<BarcRecipe>),
  buildGeometry: (values, ctx) =>
    buildBarcSpeeder(values as Partial<BarcRecipe>, "standard", ctx.geometryQuality),
  buildInspection: (values, tier, ctx) =>
    buildBarcSpeeder(values as Partial<BarcRecipe>, tier, ctx?.geometryQuality),
};
