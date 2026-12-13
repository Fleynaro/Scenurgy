import { surveyStage } from "../gallery/mineral";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { parseWorldSeed } from "@scenurgy/contracts";
import { frame, cell, detail, ground } from "../gallery/ground";
import { ReliefSampler } from "./relief";
import { TerrainTileBuilder } from "../builders/tile";
/** Viewer-only examples and controls for the pack-owned Relief tile builder. */
export default {
  id: "relief-tile",
  name: "Relief tile",
  description:
    "Sample seeded relief bands into a terrain tile with a continuous, one-metre border.",
  category: "Terrain",
  tags: ["Heightfield", "Seeded"],
  fields: [
    {
      key: "seed",
      label: "Variation seed",
      kind: "range",
      min: 1,
      max: 9999,
      step: 1,
    },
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
      key: "band",
      label: "Relief band",
      kind: "select",
      options: [
        {
          value: "smooth",
          label: "Rolling",
        },
        {
          value: "ridge",
          label: "Ridged",
        },
      ],
    },
    {
      key: "height",
      label: "Relief amplitude",
      kind: "range",
      min: 1,
      max: 24,
      step: 1,
      unit: "m",
    },
    {
      key: "wavelength",
      label: "Wavelength",
      kind: "range",
      min: 8,
      max: 64,
      step: 1,
      unit: "m",
    },
  ],
  presets: [
    {
      name: "Grassland folds",
      description: "Broad, shallow hills with a fine edge lattice.",
      values: {
        seed: 1729,
        detail: "32",
        band: "smooth",
        height: 8,
        wavelength: 32,
      },
    },
    {
      name: "High ridges",
      description: "Shorter ridged bands form a rough stone upland.",
      values: {
        seed: 679,
        detail: "64",
        band: "ridge",
        height: 22,
        wavelength: 22,
      },
    },
  ],
  async build(v) {
    const ridge = v.band === "ridge",
      sampler = await ReliefSampler.prepare({
        seed: parseWorldSeed(Number(v.seed)),
        frame,
        featureKey: "gallery/relief",
        datumMm: 0,
        bands: [
          {
            kind: ridge ? "ridge" : "smooth",
            amplitudeMm: Number(v.height) * 1000,
            wavelengthM: Number(v.wavelength),
          },
        ],
      });
    const tile = new TerrainTileBuilder(sampler).build(cell, detail(v.detail));
    return {
      stage: surveyStage,
      meshes: [
        ground(
          tile,
          ridge ? "upland stone" : "meadow",
          ridge ? [0.58, 0.54, 0.48] : [0.43, 0.58, 0.32],
          ridge ? "stone" : "bank",
        ),
      ],
      facts: { "Tile side (m)": 64, Subdivisions: tile.detail, Seed: Number(v.seed) },
    };
  },
} satisfies GalleryBuilder;
