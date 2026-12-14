import type {
  GalleryBuilder,
  GalleryField,
  GalleryTextureQuality,
  GalleryValues,
  GalleryModel,
} from "@scenurgy/asset-sdk";
import type { PrimaryMapWidth } from "./atlas";
import { planet } from "./planet";
import { smallBody } from "./small-body";

/** Standalone renderer opt-in. The original system providers never carry it. */
interface StandaloneBodyCard extends GalleryBuilder {
  readonly inspectionMapsLod: "near";
  /** @param values - The unchanged builder recipe.
   * @param quality - Source budget admitted by the Gallery, never read from values.
   * @returns A model at the recipe's LOD, with an atlas only if applicable. */
  buildInspection(values: GalleryValues, quality: GalleryTextureQuality): GalleryModel;
}

/** One of the deterministic builders shared with the space system. */
interface PrimaryCard extends GalleryBuilder {
  /** @param values - Complete admitted recipe. @param width - Bounded atlas width.
   * @returns Same geometry at any texture tier, including when no texture applies. */
  buildMapped(values: GalleryValues, width: PrimaryMapWidth): GalleryModel;
}

const primaryWidths = {
  eco: 512,
  standard: 1024,
  hd: 2048,
  ultra: 4096,
} as const;

/** This retired control exists only to validate earlier files before
 * discarding it. It is never exposed as a control, preset or worker value. */
const retiredMapField: GalleryField = {
  key: "closeMaps",
  kind: "toggle",
  label: "Close-up maps",
};

/**
 * @param source - A real, synchronous primary-body provider, not a preview mesh.
 * @returns The standalone adapter with a local source sampling capability.
 *
 * Keep the ordinary provider input exact. A system cannot inherit a viewer's
 * Ultra choice, and an old serialized checkbox cannot override current quality.
 */
function inspectionCard(source: PrimaryCard): StandaloneBodyCard {
  return {
    ...source,
    inspectionMapsLod: "near",
    previousSettings: [
      ...(source.previousSettings ?? []),
      {
        fields: [...source.fields, retiredMapField],
        additions: {},
        retired: ["closeMaps"],
      },
    ],
    build: source.build.bind(source),
    buildInspection(values, quality) {
      if (!Object.hasOwn(primaryWidths, quality))
        throw new RangeError("Cosmos: invalid inspection map quality");
      return source.buildMapped(values, primaryWidths[quality]);
    },
  };
}

export const standaloneWorlds: readonly StandaloneBodyCard[] = [planet, smallBody].map(
  inspectionCard,
);
