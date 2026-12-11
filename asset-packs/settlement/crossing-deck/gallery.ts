import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { assemblyField, galleryAnchor, prismModel } from "../geometry/gallery-prisms";

/** Viewer examples for this fixed construction edition. Physical dimensions belong to its profile. */
export const gallery: GalleryBuilder = {
  id: "crossing-deck",
  name: "Straight crossing deck",
  category: "Infrastructure",
  description: "A 28 m timber crossing with open ends, stone abutments, stringers and rails.",
  tags: ["fixed edition", "collision", "stone"],
  fields: [assemblyField("stone", "Masonry bearings and piers")],
  presets: [
    {
      name: "Complete crossing",
      description: "See the load-bearing assembly and both open road joints.",
      values: { view: "assembly" },
    },
    {
      name: "Masonry supports",
      description: "Inspect the stone bearings and rail-end piers in isolation.",
      values: { view: "stone" },
    },
    {
      name: "Collision boundary",
      description: "Inspect the welded contact geometry from the same build.",
      values: { view: "contact" },
    },
  ],
  async build(values) {
    const { buildCrossingDeck } = await import("./builder");
    return prismModel(buildCrossingDeck(galleryAnchor), values.view);
  },
};
