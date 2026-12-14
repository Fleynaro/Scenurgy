import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { tableDimensions } from "./parameters";
import { joineryFields } from "../../gallery/fields";
import { joineryFinishes } from "../../gallery/finishes";
/** Viewer-only examples and controls for the pack-owned Joinery table builder. */
export default {
  id: "joinery-table",
  name: "Joinery table",
  description: "Build a work or dining surface with independently inspectable timber members.",
  category: "Furniture",
  tags: ["Timber", "Joinery"],
  fields: joineryFields(tableDimensions, [
    { value: "apron", label: "Apron frame" },
    { value: "trestle", label: "Trestle frame" },
  ]),
  presets: [
    {
      name: "Kitchen table",
      description: "Four square oak legs support a compact apron frame.",
      values: {
        style: "apron",
        wood: "oak",
        lod: "near",
        seed: 1729,
        width: 1.48,
        depth: 0.82,
        surfaceHeight: 0.76,
        topThickness: 0.044,
        stockWidth: 0.079,
      },
    },
    {
      name: "Workshop trestle",
      description: "A thick walnut slab spans paired trestle feet and a long stretcher.",
      values: {
        style: "trestle",
        wood: "walnut",
        lod: "near",
        seed: 493,
        width: 2.34,
        depth: 1.06,
        surfaceHeight: 0.88,
        topThickness: 0.075,
        stockWidth: 0.11,
      },
    },
  ],
  async build(values) {
    const { interiorManifest, linkInteriorTable } = await import("../../joinery");
    const { lod, seed, ...dimensions } = values;
    return buildGalleryProvider(
      interiorManifest,
      linkInteriorTable,
      dimensions,
      lod === "near" ? 0 : 1,
      Number(seed),
      joineryFinishes,
    );
  },
} satisfies GalleryBuilder;
