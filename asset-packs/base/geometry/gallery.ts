import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { makeBeveledBox } from "./beveled-box";
/** Viewer-only examples and controls for the pack-owned Beveled box builder. */
export default {
  id: "beveled-box",
  name: "Beveled box",
  description: "Round the edges of a solid block and compare the actual corner tessellation.",
  category: "Geometry",
  tags: ["Primitive", "Bevel"],
  fields: [
    {
      key: "width",
      label: "Width",
      kind: "range",
      min: 0.25,
      max: 5,
      step: 0.05,
      unit: "m",
    },
    {
      key: "height",
      label: "Height",
      kind: "range",
      min: 0.25,
      max: 5,
      step: 0.05,
      unit: "m",
    },
    {
      key: "depth",
      label: "Depth",
      kind: "range",
      min: 0.25,
      max: 5,
      step: 0.05,
      unit: "m",
    },
    {
      key: "radius",
      label: "Edge radius",
      kind: "range",
      min: 0,
      max: 50,
      step: 1,
      unit: "%",
    },
    {
      key: "steps",
      label: "Corner segments",
      kind: "range",
      min: 1,
      max: 12,
      step: 1,
    },
    {
      key: "finish",
      label: "Inspection finish",
      kind: "select",
      options: [
        {
          value: "slate",
          label: "Blue slate",
        },
        {
          value: "copper",
          label: "Copper",
        },
      ],
    },
  ],
  presets: [
    {
      name: "Machined block",
      description: "A low, wide block with a fine fillet.",
      values: {
        width: 2.4,
        height: 0.9,
        depth: 1.3,
        radius: 12,
        steps: 3,
        finish: "slate",
      },
    },
    {
      name: "Rounded billet",
      description: "A copper billet with a deep polished edge.",
      values: {
        width: 1.25,
        height: 1.65,
        depth: 1.25,
        radius: 40,
        steps: 8,
        finish: "copper",
      },
    },
  ],
  build(v) {
    const size = [Number(v.width), Number(v.height), Number(v.depth)] as const;
    const radius = (Math.min(...size) * Number(v.radius)) / 100;
    const g = makeBeveledBox({
      id: parseLocalId("block", ""),
      slot: parseLocalId("surface", ""),
      size,
      radius,
      steps: Number(v.steps),
      materialScale: 1,
    });
    const copper = v.finish === "copper";
    return {
      meshes: [
        {
          part: g.id,
          material: String(v.finish),
          color: copper ? [0.75, 0.44, 0.28] : [0.33, 0.49, 0.58],
          roughness: copper ? 0.29 : 0.6,
          metallic: copper ? 0.65 : 0.12,
          positions: g.positions,
          normals: g.normals,
          indices: g.indices,
        },
      ],
      facts: { "Bevel radius (m)": Number(radius.toFixed(3)) },
    };
  },
} satisfies GalleryBuilder;
