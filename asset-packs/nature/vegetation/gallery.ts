import { surveyStage } from "../gallery/mineral";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler } from "../terrain/relief";
import { TerrainTileBuilder } from "../builders/tile";
import { frame, cell, ground } from "../gallery/ground";
import { buildCoarseTreePrototype } from "../builders/tree/prototype";
import { treeMeshes } from "../builders/tree/gallery-instance";
import { ReliefVegetationGround } from "./relief-ground";
import { VegetationDistribution } from "./distribution";
/** Viewer-only examples and controls for the pack-owned Vegetation distribution builder. */
export default {
  id: "vegetation-scatter",
  name: "Vegetation distribution",
  description:
    "Grow a bounded stand from the accepted sites of the seeded vegetation distribution.",
  category: "Nature",
  tags: ["Forest", "Scatter", "Seeded"],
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
      key: "density",
      label: "Attempts per tile",
      kind: "range",
      min: 4,
      max: 36,
      step: 1,
    },
    {
      key: "spacing",
      label: "Minimum spacing",
      kind: "range",
      min: 2,
      max: 14,
      step: 1,
      unit: "m",
    },
  ],
  presets: [
    {
      name: "Open parkland",
      description: "Widely spaced conifers on a single surveyed tile.",
      values: {
        seed: 1729,
        density: 16,
        spacing: 12,
      },
    },
    {
      name: "Dense woodland",
      description: "Many planting attempts with close trunk spacing.",
      values: {
        seed: 573,
        density: 36,
        spacing: 4,
      },
    },
  ],
  heavy: true,
  previewImage: new URL("./vegetation-scatter.jpg", import.meta.url).href,
  async build(v) {
    const seed = parseWorldSeed(Number(v.seed));
    const relief = await ReliefSampler.prepare({
      frame,
      seed,
      featureKey: "gallery/planting-ground",
      datumMm: 0,
      bands: [],
    });
    const substrate = await ReliefVegetationGround.prepare(relief, {
      min: { x: -2, z: -2 },
      max: { x: 2, z: 2 },
      attemptsPerCell: Number(v.density),
      exclusions: [],
    });
    const scatter = await VegetationDistribution.prepare({
      frame,
      seed,
      featureKey: "gallery/planting",
      minRadiusMm: 360,
      maxRadiusMm: 750,
      minSpacingMm: Number(v.spacing) * 1000,
      maxSlopePermille: 0,
    });
    const sites = scatter.distribute(cell, substrate),
      tree = buildCoarseTreePrototype(),
      tile = new TerrainTileBuilder(relief).build(cell, 4);
    const meshes = sites.candidates.flatMap((site) => {
      const radius = site.radiusMm / 1000;
      return treeMeshes(
        tree,
        [site.xM, site.heightMm / 1000, site.zM],
        radius * (12 + 4 * ((site.priority >>> 16) / 65536)),
        radius,
        radius * (3.2 + 1.2 * (((site.priority >>> 8) & 255) / 256)),
        2 * Math.PI * ((site.priority & 65535) / 65536),
        "-" + String(site.ordinal),
      );
    });
    return {
      stage: surveyStage,
      meshes: [ground(tile, "forest floor", [0.5, 0.56, 0.36]), ...meshes],
      facts: {
        "Accepted sites": sites.candidates.length,
        "Tile side (m)": 64,
        Seed: Number(v.seed),
      },
    };
  },
} satisfies GalleryBuilder;
