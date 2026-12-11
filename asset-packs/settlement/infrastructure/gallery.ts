import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { galleryAnchor, prismModel } from "../geometry/gallery-prisms";

/** The viewer samples the paving provider's exactly representable millimetre domain. */
export const gallery: GalleryBuilder = {
  id: "level-pavement",
  name: "Level pavement",
  category: "Infrastructure",
  description:
    "A closed stone paving layer over a level rectangular bed, with independent contact geometry.",
  tags: ["ground", "paving", "slab"],
  fields: [
    { key: "length", label: "Length", kind: "range", min: 1, max: 24, step: 0.5, unit: "m" },
    { key: "width", label: "Width", kind: "range", min: 0.5, max: 12, step: 0.5, unit: "m" },
    {
      key: "thickness",
      label: "Thickness",
      kind: "range",
      min: 125,
      max: 1000,
      step: 125,
      unit: "mm",
    },
  ],
  presets: [
    {
      name: "Footpath",
      description: "Eight metres of narrow, low-profile stone paving.",
      values: { length: 8, width: 1.5, thickness: 125 },
    },
    {
      name: "Courtyard plinth",
      description: "A square six-metre bed with a raised stone section.",
      values: { length: 6, width: 6, thickness: 500 },
    },
  ],
  async build(v) {
    const { materializeLevelPavement } = await import("./level-pavement");
    const layer = materializeLevelPavement({
      frame: galleryAnchor.frame,
      groundMm: 0,
      thicknessMm: Number(v.thickness),
      footprint: {
        minXmm: 0,
        maxXmm: Number(v.length) * 1000,
        minZmm: 0,
        maxZmm: Number(v.width) * 1000,
      },
    });
    if (!layer)
      throw new RangeError("Pavement dimensions are outside the exact construction domain");
    return prismModel(layer, "assembly");
  },
};
