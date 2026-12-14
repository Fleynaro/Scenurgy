import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { chairDimensions } from "./parameters";
import { joineryFields } from "../../gallery/fields";
import { joineryFinishes } from "../../gallery/finishes";
/** Viewer-only examples and controls for the pack-owned Joinery chair builder. */
export default {
  id: "joinery-chair",
  featured: true,
  name: "Joinery chair",
  description: "Build a joined timber chair and inspect its seat, back, rails and feet.",
  category: "Furniture",
  tags: ["Timber", "Joinery"],
  fields: joineryFields(chairDimensions, [
    { value: "ladder", label: "Ladder back" },
    { value: "upholstered", label: "Upholstered" },
  ]),
  presets: [
    {
      name: "Dining chair",
      description: "A slender oak frame with an open ladder back.",
      values: {
        style: "ladder",
        wood: "oak",
        lod: "near",
        seed: 1729,
        width: 0.51,
        depth: 0.49,
        seatHeight: 0.46,
        backHeight: 0.43,
        legWidth: 0.045,
        lean: 0.117,
      },
    },
    {
      name: "Reading chair",
      description: "A broad walnut frame with an upholstered seat and a taller, reclining back.",
      values: {
        style: "upholstered",
        wood: "walnut",
        lod: "near",
        seed: 493,
        width: 0.65,
        depth: 0.57,
        seatHeight: 0.43,
        backHeight: 0.55,
        legWidth: 0.06,
        lean: 0.17,
      },
    },
  ],
  async build(values) {
    const { interiorManifest, linkInteriorChair } = await import("../../joinery");
    const { lod, seed, ...dimensions } = values;
    return buildGalleryProvider(
      interiorManifest,
      linkInteriorChair,
      dimensions,
      lod === "near" ? 0 : 1,
      Number(seed),
      joineryFinishes,
    );
  },
} satisfies GalleryBuilder;
