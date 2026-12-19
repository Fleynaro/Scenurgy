import stadium from "./stadium/gallery";
import circus from "./circus/gallery";
import refinery from "./refinery/gallery";
import thermal from "./thermal/gallery";
import industrial from "./industrial/gallery";
import commercial from "./commercial/gallery";
import apartments from "./apartments/gallery";
import {
  stagedGallery,
  withGalleryFracture,
  type GalleryBuilder,
  type GalleryGeometryQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import houses from "./houses/gallery";

// The library discovers one entry per pack. Each family owns its preset images and editor.
const cards = [
  ...houses,
  ...apartments,
  ...commercial,
  ...industrial,
  ...refinery,
  ...thermal,
  ...circus,
  ...stadium,
] satisfies readonly GalleryBuilder[];

// Bind the tier *before* entering withGalleryFracture. These private
// surveys have a destructible path that needs the same intact stock as
// the dry build; projecting onto a rebuilt Standard model would misaddress
// every surface following an extrusion. No quality state on the card itself.
const inspect = cards.map((card) => {
  /** @param quality - Worker request, not a design parameter.
   * @returns The same validated toggle and per-family single survey. */
  const at = (quality: GalleryGeometryQuality) =>
    withGalleryFracture(
      { ...card, build: (values) => card.build(values, false, quality) },
      { buildEnabled: (values) => card.build(values, true, quality) },
    );
  const base = at("standard");
  return {
    ...base,
    buildGeometry(values: GalleryValues, { geometryQuality }) {
      return (geometryQuality === "standard" ? base : at(geometryQuality)).build(values);
    },
  } satisfies GalleryBuilder;
});
export default stagedGallery(inspect, { profile: "landscape" });

/** @param values - Complete admitted exterior, seed and distance tier.
 * @returns Same measured house for a dense street, using procedural
 * material courses. No editable gallery recipe, level or texture override. */
export async function streetHouse(values: GalleryValues) {
  return (await import("./houses/preview")).preview(values, false, "standard", true);
}

/** Native occupied projections are lazy like the corresponding inspection
 * cards. Only the selected builder pays for a full access survey in a worker. */
export const residentInteriors = {
  houses: async (pins: unknown, seed: number, tier: number) =>
    (await import("./houses/preview")).walkable(pins, seed, tier),
  apartments: async (pins: unknown, seed: number, tier: number) =>
    (await import("./apartments/preview")).walkable(pins, seed, tier),
  commercial: async (pins: unknown, seed: number, tier: number) =>
    (await import("./commercial/preview")).walkable(pins, seed, tier),
  industrial: async (pins: unknown, seed: number, tier: number) =>
    (await import("./industrial/preview")).walkable(pins, seed, tier),
};
