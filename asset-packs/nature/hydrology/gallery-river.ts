import { mineralStock, surveyStage } from "../gallery/mineral";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { frame, bank, detail, ground, survey } from "../gallery/ground";
import { buildRiverReach } from "./river-reach";
/** Viewer-only examples and controls for the pack-owned River reach builder. */
export default {
  id: "river-reach",
  name: "River reach",
  description: "Verify a sloping water strip against its indexed channel bed and both dry banks.",
  category: "Terrain",
  tags: ["Water", "River", "Shoreline"],
  fields: [
    {
      key: "detail",
      label: "Terrain subdivisions",
      kind: "select",
      options: [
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
      key: "axis",
      label: "Flow direction",
      kind: "select",
      options: [
        {
          value: "x",
          label: "Along X",
        },
        {
          value: "z",
          label: "Along Z",
        },
      ],
    },
    {
      key: "width",
      label: "Channel width",
      kind: "select",
      options: [
        {
          value: "8",
          label: "8 m",
        },
        {
          value: "16",
          label: "16 m",
        },
      ],
    },
    {
      key: "grade",
      label: "Longitudinal grade",
      kind: "select",
      options: [
        {
          value: "125",
          label: "12.5%",
        },
        {
          value: "250",
          label: "25%",
        },
      ],
    },
  ],
  presets: [
    {
      name: "Shallow crossing",
      description: "An eight-metre-wide channel flowing along X.",
      values: {
        detail: "16",
        axis: "x",
        width: "8",
        grade: "125",
      },
    },
    {
      name: "Steep river cut",
      description: "A broad channel descends twice as steeply along Z.",
      values: {
        detail: "32",
        axis: "z",
        width: "16",
        grade: "250",
      },
    },
  ],
  async build(v) {
    const alongX = v.axis === "x",
      halfWidth = Number(v.width) / 2,
      grade = Number(v.grade),
      sourceMm = 48 * grade;
    const tile = await survey(
      ["gallery-river", alongX, halfWidth, grade],
      detail(v.detail),
      (x, z) => {
        const u = alongX ? x : z,
          across = alongX ? z : x;
        return Math.round(
          (56 - u) * grade + 1000 * Math.min(1, Math.abs(across - 32) / halfWidth - 1),
        );
      },
    );
    const water = buildRiverReach(bank(tile), {
      profile: {
        frame,
        sourceDigest: tile.samplerDigest,
        complete: true,
        sourceMm,
        outletMm: 0,
        minGradePermille: grade,
        maxGradePermille: grade,
        stations: [8, 32, 56].map((u) => ({
          xMm: 1000 * (alongX ? u : 32),
          zMm: 1000 * (alongX ? 32 : u),
          window: { minMm: 0, maxMm: sourceMm },
        })),
      },
      halfWidthMm: halfWidth * 1000,
      minCenterDepthMm: 1000,
    });
    if (water.kind !== "Witness") throw new Error("River reach: " + water.reason);
    return {
      stage: surveyStage,
      // Observer-only advection follows the downhill survey, not camera orientation.
      water: [{ surfaces: ["reach"], current: alongX ? [grade / 125, 0] : [0, grade / 125] }],
      meshes: [
        ground(tile, "river bank", [0.48, 0.53, 0.34]),
        {
          part: "reach",
          material: "river water",
          color: [0.21, 0.59, 0.63],
          roughness: 0.25,
          surfaceMap: mineralStock(water.mesh.positions, "water", undefined, alongX ? "x" : "z"),
          positions: water.mesh.positions,
          normals: water.mesh.normals,
          indices: water.mesh.indices,
        },
      ],
      facts: {
        "Reach length (m)": 48,
        "Verified width (m)": halfWidth * 2,
        "Drop (m)": sourceMm / 1000,
      },
    };
  },
} satisfies GalleryBuilder;
