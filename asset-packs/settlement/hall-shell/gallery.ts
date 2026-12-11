import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { assemblyField, galleryAnchor, prismModel } from "../geometry/gallery-prisms";

/** Viewer examples for this fixed construction edition. Physical dimensions belong to its profile. */
export const gallery: GalleryBuilder = {
  id: "hall-shell",
  name: "Two-storey hall",
  category: "Architecture",
  description: "A two-storey shell with an upper-floor opening sized for a separate stair flight.",
  tags: ["fixed edition", "collision", "timber"],
  fields: [assemblyField("timber", "Timber structure")],
  presets: [
    {
      name: "Complete hall",
      description: "Both storeys, roof and masonry in their installed positions.",
      values: { view: "assembly" },
    },
    {
      name: "Timber study",
      description: "Display the timber members around the floor opening and exterior walls.",
      values: { view: "timber" },
    },
    {
      name: "Collision boundary",
      description: "Inspect the welded contact geometry from the same build.",
      values: { view: "contact" },
    },
  ],
  async build(values) {
    const { buildHallShell } = await import("./builder");
    return prismModel(buildHallShell(galleryAnchor), values.view);
  },
};
