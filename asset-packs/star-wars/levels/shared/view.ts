import type {
  AssetConstruction,
  GalleryBuilder,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";

/** An ordinary inspection forgets the construction immediately, as before.
 * The opt-in projection receives the *same* construction that emitted the
 * displayed draws. No retained global cache or second provider invocation. */
type LevelView = (
  model: GalleryModel,
  source: GalleryModel | { readonly construction: AssetConstruction },
) => GalleryModel;
export const levelView: LevelView = (model) => model;

/** @param card - Original builder including class-based cards.
 * @param values - Settings after removal of the opt-in editor toggle.
 * @returns Damage-capable inspection; pure shell cards with no furniture
 * need only their surface batches and can ignore the additional argument. */
export async function inspectLevel(card: GalleryBuilder, values: GalleryValues) {
  const { interiorProjection } = await import("./fracture");
  const provider: {
    build(draft: GalleryValues, view: LevelView): ReturnType<GalleryBuilder["build"]>;
  } = card;
  const output = await provider.build(values, (model, source) =>
    interiorProjection(model, "construction" in source ? source.construction : undefined),
  );
  return output.fracture ? output : interiorProjection(output);
}
