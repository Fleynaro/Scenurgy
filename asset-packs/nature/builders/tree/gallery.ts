import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildCoarseTreePrototype } from "./prototype";
import { treeMeshes } from "./gallery-instance";
/** Viewer-only examples and controls for the pack-owned Evergreen prototype builder. */
export default {
  id: "evergreen",
  featured: true,
  name: "Evergreen prototype",
  description: "Scale the faceted bark and three needle whorls of the coarse tree prototype.",
  category: "Nature",
  tags: ["Tree", "Vegetation"],
  fields: [
    {
      key: "height",
      label: "Tree height",
      kind: "range",
      min: 1,
      max: 18,
      step: 0.25,
      unit: "m",
    },
    {
      key: "trunk",
      label: "Trunk radius",
      kind: "range",
      min: 0.1,
      max: 1.2,
      step: 0.05,
      unit: "m",
    },
    {
      key: "crown",
      label: "Crown radius",
      kind: "range",
      min: 0.5,
      max: 5,
      step: 0.25,
      unit: "m",
    },
  ],
  presets: [
    {
      name: "Ridge spruce",
      description: "A slim, tall conifer with a narrow crown.",
      values: {
        height: 8,
        trunk: 0.35,
        crown: 1.5,
      },
    },
    {
      name: "Open-grown fir",
      description: "A shorter tree with a thick trunk and widely spread boughs.",
      values: {
        height: 5,
        trunk: 0.55,
        crown: 2.75,
      },
    },
  ],
  build(v) {
    return {
      meshes: treeMeshes(
        buildCoarseTreePrototype(),
        [0, 0, 0],
        Number(v.height),
        Number(v.trunk),
        Number(v.crown),
        0,
      ),
      facts: { "Needle whorls": 3, Representation: "Coarse prototype" },
    };
  },
} satisfies GalleryBuilder;
