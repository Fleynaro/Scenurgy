import { mineralStock } from "../gallery/mineral";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { frame } from "../gallery/ground";
import { SubtractiveVolumeBuilder } from "./builder";
/** Viewer-only examples and controls for the pack-owned Subtractive rock builder. */
export default {
  id: "subtractive-volume",
  name: "Subtractive rock",
  description:
    "Carve a passage from a solid rock ledge and inspect the emitted exterior and interior faces.",
  category: "Terrain",
  tags: ["Rock", "Cave", "Voxel"],
  fields: [
    {
      key: "width",
      label: "Passage width",
      kind: "range",
      min: 2,
      max: 8,
      step: 1,
      unit: "cells",
    },
    {
      key: "height",
      label: "Opening height",
      kind: "range",
      min: 2,
      max: 6,
      step: 1,
      unit: "cells",
    },
    {
      key: "cover",
      label: "Roof thickness",
      kind: "range",
      min: 1,
      max: 4,
      step: 1,
      unit: "cells",
    },
    {
      key: "plan",
      label: "Excavation",
      kind: "select",
      options: [
        {
          value: "tunnel",
          label: "Through tunnel",
        },
        {
          value: "alcove",
          label: "Blind alcove",
        },
      ],
    },
  ],
  presets: [
    {
      name: "Rock arch",
      description: "A wide tunnel passes completely through a low ledge.",
      values: {
        width: 6,
        height: 4,
        cover: 2,
        plan: "tunnel",
      },
    },
    {
      name: "Sheltered alcove",
      description: "A narrow dead-end excavation with a thick stone roof.",
      values: {
        width: 3,
        height: 5,
        cover: 3,
        plan: "alcove",
      },
    },
  ],
  async build(v) {
    const width = Number(v.width),
      height = Number(v.height),
      roof = Number(v.cover),
      from = Math.floor((14 - width) / 2);
    const columns = Array.from({ length: 14 * 14 }, (_, i) => {
      const x = i % 14,
        z = Math.floor(i / 14);
      // Bedrock extends under the whole tile. The gallery ledge has stepped shoulders
      // around a continuous roof, so a wider cut preserves cover above its full span.
      if (z < 2 || z >= 12) return 1;
      const shoulder = Math.max(0, Math.abs(x - 6.5) - width / 2);
      const crest = 2 - Math.floor(Math.abs(z - 6.5) / 2);
      return Math.max(1, 1 + height + roof + crest - Math.floor(1.5 * shoulder));
    });
    const voids = [
      {
        min: [from, 1, v.plan === "tunnel" ? 2 : 6] as const,
        max: [from + width, 1 + height, 12] as const,
      },
    ];
    const result = new SubtractiveVolumeBuilder().build({
      frame,
      sourcePin: await canonicalHash([columns, voids]),
      originMm: [0, 0, 0],
      cellMm: 1000,
      size: [14, 3 + height + roof, 14],
      columns,
      voids,
      protected: [],
      protectedComplete: true,
    });
    if (result.kind !== "Built") throw new Error("Rock build: " + result.reason);
    const g = result.mesh.geometry;
    return {
      // Both the tunnel and the blind alcove open towards positive Z.
      // A three-quarter default hides the passage behind its own shoulder.
      stage: {
        profile: "landscape",
        camera: [11, 8 + height, 40, 7, 1 + (height + roof) / 2, 7, 0.58],
      },
      meshes: [
        {
          part: g.id,
          material: "rock",
          color: [0.61, 0.55, 0.49],
          roughness: 0.91,
          surfaceMap: mineralStock(g.positions, "stone", g.normals),
          positions: g.positions,
          normals: g.normals,
          indices: g.indices,
        },
      ],
      facts: {
        "Collision triangles": result.mesh.collision.indices.length / 3,
        "Passage width (m)": width,
        "Headroom (m)": height,
      },
    };
  },
} satisfies GalleryBuilder;
