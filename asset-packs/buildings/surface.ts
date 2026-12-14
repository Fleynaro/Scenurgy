import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Finish } from "./houses/draft";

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
