import { mineralStock, surveyStage } from "../gallery/mineral";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { frame, bank, detail, ground, survey } from "../gallery/ground";
import { buildLakeMesh } from "../builders/water-mesh";
/** Viewer-only examples and controls for the pack-owned Clipped lake builder. */
export default {
  id: "lake-surface",
  name: "Clipped lake",
  description: "Clip a horizontal lake to the seed-connected portion of a triangulated basin.",
  category: "Terrain",
  tags: ["Water", "Lake", "Shoreline"],
  fields: [
    {
      key: "detail",
      label: "Terrain subdivisions",
      kind: "select",
      options: [
        {
          value: "8",
          label: "8 × 8",
        },
        {
          value: "16",
          label: "16 × 16",
        },
        {
          value: "32",
          label: "32 × 32",
        },
        {
          value: "64",
          label: "64 × 64",
        },
      ],
    },
    {
      key: "level",
      label: "Water level",
      kind: "range",
      min: 1,
      max: 8,
      step: 0.5,
      unit: "m",
    },
    {
      key: "length",
      label: "Basin length scale",
      kind: "range",
      min: 12,
      max: 32,
      step: 1,
      unit: "m",
    },
    {
      key: "width",
      label: "Basin width scale",
      kind: "range",
      min: 8,
      max: 25,
      step: 1,
      unit: "m",
    },
  ],
  presets: [
    {
      name: "Round tarn",
      description: "A broad pool within nearly circular banks.",
      values: {
        detail: "32",
        level: 5,
        length: 25,
        width: 23,
      },
    },
    {
      name: "Long reservoir",
      description: "High water in a narrow, elongated valley.",
      values: {
        detail: "32",
        level: 6,
        length: 31,
        width: 13,
      },
    },
  ],
  async build(v) {
    const xScale = Number(v.length),
      zScale = Number(v.width),
      level = Number(v.level) * 1000;
    const tile = await survey(["gallery-lake", xScale, zScale], detail(v.detail), (x, z) =>
      Math.round(1000 * Math.min(11, 7 * (((x - 32) / xScale) ** 2 + ((z - 32) / zScale) ** 2))),
    );
    const water = buildLakeMesh(bank(tile), {
      frame,
      surfaceDigest: tile.samplerDigest,
      seedXM: 32,
      seedZM: 32,
      waterLevelMm: level,
    });
    if (water.kind !== "WaterMesh") throw new Error("Lake mesh: " + water.reason);
    return {
      stage: surveyStage,
      water: [{ surfaces: ["lake"] }],
      meshes: [
        ground(tile, "basin bank", [0.49, 0.55, 0.35]),
        {
          part: "lake",
          material: "lake water",
          color: [0.17, 0.57, 0.7],
          roughness: 0.21,
          surfaceMap: mineralStock(water.positions, "water"),
          positions: water.positions,
          normals: water.normals,
          indices: water.indices,
        },
      ],
      facts: {
        "Water area (m²)": Math.round(water.areaM2),
        "Water volume (m³)": Math.round(water.volumeM3),
      },
    };
  },
} satisfies GalleryBuilder;
