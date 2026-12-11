import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { assemblyField, galleryAnchor, prismModel } from "../geometry/gallery-prisms";

/** Viewer examples for this fixed construction edition. Physical dimensions belong to its profile. */
export const gallery: GalleryBuilder = {
  id: "gable-cottage",
  name: "Gable cottage",
  category: "Architecture",
  description:
    "Fixed gabled shell with an open west threshold, real window apertures and two slate roof slopes.",
  tags: ["fixed edition", "collision", "timber"],
  fields: [assemblyField("timber", "Timber joinery")],
  presets: [
    {
      name: "Finished cottage",
      description: "The full plaster and slate shell at its finished threshold.",
      values: { view: "assembly" },
    },
    {
      name: "Exposed joinery",
      description: "Isolate the jambs, kingpost, heads and sills from the shell.",
      values: { view: "timber" },
    },
    {
      name: "Collision boundary",
      description: "Inspect the welded contact geometry from the same build.",
      values: { view: "contact" },
    },
  ],
  async build(values) {
    const { buildCottageShell } = await import("./builder");
    return prismModel(buildCottageShell(galleryAnchor), values.view);
  },
};
