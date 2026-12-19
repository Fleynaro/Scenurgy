import type { GalleryBuilder } from "@scenurgy/asset-sdk";

/** Additive toggle shared by families which implement a measured layout. */
export const interiorControl = {
  kind: "toggle",
  label: "Build walkable interiors",
  initial: false as boolean,
} as const;

/** @param decoded - Validated full form. @returns Immutable recipe. Omitting
 * the disabled switch preserves the shape of signed exterior-only recipes. */
export function occupiedRecipe<T extends { readonly interior: boolean }>(decoded: T) {
  const { interior, ...exterior } = decoded;
  return Object.freeze(interior ? decoded : exterior);
}

/** @param card - Current inspector with a new interior field.
 * @returns A compatibility route for complete saved forms from the shell edition. */
export function previousExterior(card: GalleryBuilder): GalleryBuilder {
  return {
    ...card,
    previousSettings: [
      ...(card.previousSettings ?? []),
      {
        fields: card.fields.filter((f) => f.key !== "interior"),
        additions: { interior: false },
        alsoDestructible: true,
      },
    ],
  };
}
