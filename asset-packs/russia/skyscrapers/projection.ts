import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { Draft } from "@scenurgy/buildings-pack/houses/draft";

/** @param d - Requested schedule, not an assumed set of components.
 * @param model - Base projection including the rectangular occupied masses.
 * @returns Closed polygonal tower segments in the same composite
 * volume. ExteriorWall sheets of this family are only the closed turned
 * shafts. The thin curtain wall is an independent skin.
 * Thin sheet roofs and the genuinely open crowns remain outside it. */
export function roundCores(d: Draft, model: GalleryModel): GalleryModel {
  const recipe = model.fracture;
  if (!recipe?.section) return model;
  const curved = new Set(
    d.shapes.filter((s) => s.points && s.type === "ExteriorWall").map((s) => s.id),
  );
  if (!curved.size) return model;
  const components = recipe.components.map((c) => {
    if (!curved.has(c.part)) return c;
    if (c.fixed || c.coreKind !== "masonry" || c.breakaway)
      throw Error("Unexpected occupied tower stock");
    return { ...c, solid: true };
  });
  return {
    ...model,
    fracture: { ...recipe, section: { ...recipe.section, composite: true }, components },
  };
}
