import type { GalleryBuilder, GalleryValues, GalleryModel } from "@scenurgy/asset-sdk";
import { planet } from "./planet";
import { smallBody } from "./small-body";

interface PrimaryCard extends GalleryBuilder {
  build(values: GalleryValues, close?: boolean): GalleryModel;
}

/**
 * @param source - A real, synchronous primary-body provider, not a preview mesh.
 * @returns The standalone editor with an explicit opt-in to denser source texels.
 *
 * This is deliberately outside the recipes consumed by durable Worlds and
 * multi-body compositions. A system cannot accidentally request 2K maps on
 * every planet, nor can a viewer-quality change silently re-run the provider.
 */
function inspectionCard(source: PrimaryCard): GalleryBuilder {
  const additions = { closeMaps: false };
  return {
    ...source,
    previousSettings: [{ fields: source.fields, additions }],
    fields: [
      ...source.fields,
      {
        key: "closeMaps",
        kind: "toggle",
        label: "Close-up maps · 2K",
        group: "Body",
        visibleWhen: [{ lod: ["near"] }],
        help: "Sample the original surface at 2048 × 1024 and any cloud layer at 1024 × 512. Up to 10 MiB of source pixels. Independent of viewer HD.",
      },
    ],
    presets: source.presets.map((preset) => ({
      ...preset,
      values: { ...preset.values, ...additions },
    })),
    build(values) {
      const { closeMaps, ...recipe } = values;
      if (typeof closeMaps !== "boolean") throw new RangeError("Cosmos: invalid closeMaps");
      return source.build(recipe, closeMaps);
    },
  };
}

export const standaloneWorlds: readonly GalleryBuilder[] = [planet, smallBody].map(inspectionCard);
