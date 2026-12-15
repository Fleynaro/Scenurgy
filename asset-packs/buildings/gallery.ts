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
