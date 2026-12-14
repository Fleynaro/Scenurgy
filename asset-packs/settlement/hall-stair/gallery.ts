import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { assemblyField, galleryAnchor, prismModel } from "../geometry/gallery-prisms";

/** Viewer examples for this fixed construction edition. Physical dimensions belong to its profile. */
export const gallery: GalleryBuilder = {
  id: "hall-stair",
  name: "Straight hall stair",
  category: "Architecture",
  description:
    "Sixteen measured rises climb to a level landing. Each tread has a separate visible nosing.",
  tags: ["fixed edition", "collision", "timber"],
  fields: [assemblyField("timber", "Treads and landing")],
  presets: [
    {
      name: "Complete flight",
      description: "View the fixed stair from its first stone riser to the upper landing.",
      values: { view: "assembly" },
    },
    {
      name: "Tread sequence",
      description: "Isolate the timber going and landing at their actual elevations.",
      values: { view: "timber" },
    },
    {
      name: "Collision boundary",
      description: "Inspect the welded contact geometry from the same build.",
      values: { view: "contact" },
    },
  ],
  async build(values) {
    const { buildHallStair } = await import("./builder");
    return prismModel(buildHallStair(galleryAnchor), values.view);
  },
};
