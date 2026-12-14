import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Shape, Draft, Finish } from "./houses/draft";

/** @param role - Architectural use, not a style or a renderer-side name heuristic.
 * @param substance - Final physical stock, including an explicit cladding override.
 * @param sheet - Whether the builder delegated its regular joints to the material.
 * @returns Presentation only. A lightweight facade shell can carry a whole bond,
 * while a single stone, brick or trimmed reveal gets only the substrate. A
 * weathered remnant with no known substrate keeps its original patina. */
export function facing(
  role: Finish,
  substance: string,
  sheet: boolean,
): Pick<GalleryFinish, "stock"> {
  const courses = sheet && role === "wall";
  switch (substance) {
    case "wood":
      return { stock: "timber" };
    case "brick":
      return { stock: courses ? "brick" : "clay" };
    case "stone":
      return { stock: courses ? "ashlar" : "stone" };
    case "concrete":
      return { stock: courses ? "cast" : "concrete" };
    case "glass":
    case "ceramic":
    case "plaster":
      return { stock: substance };
    case "metal":
      if (courses || role === "panel") return { stock: "panel" };
      return { stock: role === "metal" || role === "rail" ? "metal" : "enamel" };
    default:
      return {};
  }
}

/** @param d - Authoritative wall assembly and seed for this occurrence.
 * @param s - Shape that owns the optical pick range.
 * @param modeled - Do not put fictitious rooms in cutaways or destructible views.
 * @returns Optional appearance metadata on a real pane, never a room entity.
 *
 * +Z is the exterior in each wall chart, including non-axial elevations.
 * Both the last face of the jambed prism and the cheaper skin quad are
 * emitted in that convention by houses/mesh. Door glass, balcony railings,
 * translucent roofs, bay returns and unglazed holes are not exterior panes. */
export function aperture(d: Draft, s: Shape, modeled: boolean) {
  if (
    modeled ||
    s.type !== "WindowPane" ||
    s.finish !== "glass" ||
    s.options.rotateX ||
    s.options.rotateZ ||
    (!s.points && s.size[0] <= s.size[2]) ||
    (s.points && s.points.length !== 4)
  )
    return {};
  const parent = s.options.parent;
  const assembly = parent && d.groups.get(parent)?.type;
  // Compact single-pane shells sometimes use one wall as owner. In that
  // case, keep the separate window identities instead of joining a facade.
  const key = parent && (assembly === "Window" || assembly === "ShopWindow") ? parent : s.id;
  return { windowOpening: 1 + Math.floor(d.random("opening:" + key) * 0xffffff) };
}
