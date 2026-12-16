import type {
  GalleryBuilder,
  GalleryGeometryQuality,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";
import { fields, type LightsaberRecipe } from "./parameters";
import { lightsaberPresets } from "./presets";
export { lightsaberDefaults, type LightsaberRecipe } from "./parameters";
export { lightsaberPresets } from "./presets";

/** @param values - Arbitrary Gallery values, validated at the build boundary.
 * @param tier - Procedural surface detail. @param quality - Geometry budget.
 * @returns Geometry, construction metadata and a lightweight Gallery projection. */
export async function buildLightsaber(
  values: Partial<LightsaberRecipe> = {},
  tier: GalleryTextureQuality = "standard",
  quality: GalleryGeometryQuality = "standard",
) {
  return (await import("./assembly")).buildLightsaber(values, tier, quality);
}
export const lightsaberGallery: GalleryBuilder = {
  id: "lightsabers",
  name: "Lightsabers",
  category: "Props",
  description:
    "One modular hilt designer: sculpt the crown, grip, controls and end cap; split a double hilt at its ornamental joint or light either end.",
  tags: [
    "lightsaber",
    "lightsabers",
    "световой меч",
    "Darth Maul",
    "Luke Skywalker",
    "Obi-Wan Kenobi",
    "Yoda",
    "Anakin Skywalker",
    "Mace Windu",
    "Vader",
    "Qui-Gon",
    "Sidious",
    "Adi Gallia",
    "Ki-Adi-Mundi",
  ],
  fields,
  presets: lightsaberPresets,
  geometryQuality: true,
  build: async (values) => (await buildLightsaber(values)).model,
  buildGeometry: async (values, { geometryQuality }) =>
    (await buildLightsaber(values, "standard", geometryQuality)).model,
  buildInspection: async (values, tier, context) =>
    (await buildLightsaber(values, tier, context?.geometryQuality)).model,
};
