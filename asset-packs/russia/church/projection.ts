import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { Draft } from "@scenurgy/buildings-pack/houses/draft";

/** @param d - Requested schedule, not an assumed set of components.
 * @param model - Base projection including the rectangular occupied masses.
 * @returns Closed polygonal apse and drum sections in the same composite
 * volume. ExteriorWall sheets of this family are only the closed turned
 * shafts and sealed half-prisms. A bell stage has columns, not a shaft.
 * Thin sheet roofs and the genuinely open arcades remain outside it. */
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
      throw Error("Unexpected occupied drum stock");
    return { ...c, solid: true };
  });
  return {
    ...model,
    fracture: { ...recipe, section: { ...recipe.section, composite: true }, components },
  };
}
/** @param model - Freshly projected, not yet published inspection arrays.
 * The SDK survey owns hard stock normals. For the close-up metalwork
 * smooth the spun sides across profile stations while protecting the
 * spun foot and raised seam creases. Never touch the index/pick stream.
 * @param pleated - Preserve each radial strip on ribbed caps. */
export function smoothGores(model: GalleryModel, pleated: boolean) {
  for (const m of model.meshes) {
    const { positions, normals, indices } = m;
    if (!normals) continue;
    for (const range of m.surfaces ?? []) {
      if (range.partType !== "russia:DomeGore") continue;
      // Apse lead sheets are continuous even with raised seams on the main
      // cupola. Weld equal positions only within this semantic surface.
      const creases = pleated && m.part !== "roof";
      const first = range.firstIndex,
        last = first + range.indexCount;
      const groups = new Map<string, number[]>();
      let wedge = 0;
      const seen = new Set<number>();
      for (let k = first; k < last; k++) {
        const a = indices[k];
        if (a === undefined || seen.has(a)) continue;
        seen.add(a);
        const i = a * 3,
          vy = normals[i + 1] ?? 0;
        if (Math.abs(vy) > 0.99999) continue;
        // turn emits four distinct vertices per meridian quad in winding
        // order [lower, lower, upper, upper]. The first station is lowest.
        if (
          creases &&
          positions[i + 1] === positions[(indices[first] ?? 0) * 3 + 1] &&
          (a - (indices[first] ?? 0)) % 4 === 0
        )
          wedge++;
        const key =
          String(wedge) +
          ":" +
          String(positions[i]) +
          ":" +
          String(positions[i + 1]) +
          ":" +
          String(positions[i + 2]);
        const g = groups.get(key);
        if (g) g.push(i);
        else groups.set(key, [i]);
      }
      for (const offsets of groups.values()) {
        if (offsets.length < 2) continue;
        let x = 0,
          y = 0,
          z = 0;
        for (const i of offsets) {
          x += normals[i] ?? 0;
          y += normals[i + 1] ?? 0;
          z += normals[i + 2] ?? 0;
        }
        const n = Math.hypot(x, y, z);
        if (!n) continue;
        for (const i of offsets) {
          normals[i] = x / n;
          normals[i + 1] = y / n;
          normals[i + 2] = z / n;
        }
      }
    }
  }
}
