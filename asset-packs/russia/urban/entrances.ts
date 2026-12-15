import { walkUpAxis, walkUpPorch, walkUpSectionWidth } from "../khrushchyovka/site";
import { liftEntryFace, liftPorch, liftSection, liftSectionWidth } from "../brezhnevka/site";
import type { EntranceApproach, PanelRecipe } from "./measure";

/**
 * Cold exterior entry axes and clearances for the existing panel families.
 * Shares the construction's actual porch stations; no Draft, worker,
 * mesh or gallery. Use the dedicated reference survey to affirm support,
 * all-LOD stock and full silhouette bounds of a finally admitted proposal.
 * @param stock - Complete checked native recipe.
 * @returns Section-order entrances, in asset-local metres with +Z outward,
 * before site elevation and yaw. No value is a navigable interior port.
 */
export function panelEntrances(stock: PanelRecipe): readonly EntranceApproach[] {
  if (stock.kind === "khrushchyovka") {
    const p = stock.params, span = walkUpSectionWidth(p), e = walkUpPorch(p);
    return Array.from({ length: p.sections }, (_, i) =>
      entry(
        "front.s" + String(i) + ".f1.core.entrance",
        ".door",
        walkUpAxis(p, i, span),
        p.depth / 2,
        p.plinth,
        p.doorWidth,
        e.steps > 1 ? e.treadWidth : e.landingWidth,
        e,
      ));
  }
  const p = stock.params, span = liftSectionWidth(p), e = liftPorch(p);
  return Array.from({ length: p.sections }, (_, i) => {
    const { x, z } = liftSection(p, i, span);
    const façade = p.depth / 2 + z + liftEntryFace(p);
    return entry(
      "section" + String(i + 1) + ".front.entry",
      ".leaf",
      x,
      façade,
      p.plinth,
      p.doorWidth,
      e.landingWidth,
      e,
    );
  });
}

/** @param id - Native entrance parent. @param suffix - Exact leaf key suffix.
 * @param x - Stair axis. @param face - Main entry face plane.
 * @param rise - Landing elevation above grade. @param doorWidth - Closed leaf width.
 * @param stairWidth - Smallest supported tread width. @param e - Actual porch lengths and count.
 * @returns External approach and corridor extending beyond the toe, in native axes. */
function entry(
  id: string,
  suffix: string,
  x: number,
  face: number,
  rise: number,
  doorWidth: number,
  stairWidth: number,
  e: { readonly leaf: number; readonly toe: number; readonly steps: number; readonly landingDepth: number },
): EntranceApproach {
  const z = face + e.leaf;
  const end = Math.max(z, face + e.landingDepth + (e.steps - 1) * e.toe);
  const corridorHalfWidth = Math.max(0.75, Math.min(1.2, stairWidth / 2));
  return {
    id,
    leaves: [id + suffix],
    threshold: [x, rise, z],
    usableWidth: Math.min(stairWidth, doorWidth - 0.04),
    stairWidth,
    landingRise: rise,
    normal: [0, 1],
    approach: [x, end + 0.55],
    clearance: { min: [x - corridorHalfWidth, z], max: [x + corridorHalfWidth, end + 2.4] },
  };
}
