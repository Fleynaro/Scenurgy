import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
/** Viewer-only examples and controls for the pack-owned Tidemark courier builder. */
export default {
  id: "tidemark",
  name: "Tidemark courier",
  description:
    "Inspect the Meridian mail boat’s twin runners, wheelhouse and sealed mail compartment.",
  category: "Vehicles",
  tags: ["Authored", "Courier", "GLB"],
  fields: [
    {
      key: "finish",
      label: "Livery",
      kind: "select",
      options: [
        {
          value: "postal",
          label: "Postal orange",
        },
        {
          value: "harbor",
          label: "Harbor teal",
        },
      ],
    },
    {
      key: "lod",
      label: "Geometry detail",
      kind: "select",
      options: [
        {
          value: "near",
          label: "Refined",
        },
        {
          value: "far",
          label: "Coarse",
        },
      ],
    },
  ],
  presets: [
    {
      name: "Postal service",
      description: "Refined runners and postal orange lacquer.",
      values: {
        finish: "postal",
        lod: "near",
      },
    },
    {
      name: "Harbor duty",
      description: "Coarse runners and teal harbor lacquer.",
      values: {
        finish: "harbor",
        lod: "far",
      },
    },
  ],
  async build(values) {
    const { linkMeridianCourier, meridianManifest, bundledTidemarkSource, tidemarkDesign } =
      await import("../index");
    return buildGalleryProvider(
      meridianManifest,
      (pin) => linkMeridianCourier(pin, bundledTidemarkSource),
      { design: tidemarkDesign, finish: String(values.finish) },
      values.lod === "near" ? 0 : 1,
      1,
      {
        "meridian:postal": { rgb: 0xce7435, roughness: 0.39, metallic: 0.22 },
        "meridian:harbor": { rgb: 0x258d89, roughness: 0.39, metallic: 0.22 },
        "meridian:alloy": { rgb: 0x8f9faa, roughness: 0.38, metallic: 0.63 },
        "meridian:sealedGlass": { rgb: 0x233c5b, roughness: 0.21, metallic: 0.31 },
      },
    );
  },
} satisfies GalleryBuilder;
