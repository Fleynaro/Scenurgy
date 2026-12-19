import { walkUpAxis, walkUpEntrySide, walkUpPorch, walkUpSectionWidth } from "../khrushchyovka/site";
import { liftEntryFace, liftPorch, liftSection, liftSectionWidth } from "../brezhnevka/site";
import type { EntranceApproach, PanelRecipe } from "./measure";

/** Extra clear ground beyond the physical stair toe used by approach poses, metres. */
export const panelApproachLead = 0.55;

/**
 * Cold exterior entry axes and clearances for the existing panel families.
 * Shares the construction's actual porch stations; no Draft, worker,
 * mesh or gallery. Use the dedicated reference survey to affirm support,
 * all-LOD stock and full silhouette bounds of a finally admitted proposal.
 * @param stock - Complete checked native recipe.
 * @returns Entrance chart order in asset-local metres, before site elevation
 * and yaw. The housing can face +Z or -Z; no value is a navigable interior port.
 */
export function panelEntrances(stock: PanelRecipe): readonly EntranceApproach[] {
  if (stock.kind === "khrushchyovka") {
    const p = stock.params, span = walkUpSectionWidth(p), e = walkUpPorch(p);
    const side = walkUpEntrySide(p), outward = side === "rear" ? -1 : 1;
    return Array.from({ length: p.sections }, (_, i) =>
      entry(
        side + ".s" + String(i) + ".f1.core.entrance",
        ".door",
        // Elevation rotates 180° for the courtyard: both X and Z change sign.
        outward * walkUpAxis(p, i, span),
        p.depth / 2,
        p.plinth,
        p.doorWidth,
        e.steps > 1 ? e.treadWidth : e.landingWidth,
        e,
        outward,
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
 * @param outward - Sign of the facade's Z axis; depth arguments are unsigned metres.
 * @returns External approach and axis-aligned corridor extending beyond the toe, in native axes. */
function entry(
  id: string,
  suffix: string,
  x: number,
  face: number,
  rise: number,
  doorWidth: number,
  stairWidth: number,
  e: { readonly leaf: number; readonly toe: number; readonly steps: number; readonly landingDepth: number },
  outward: -1 | 1 = 1,
): EntranceApproach {
  const depth = face + e.leaf;
  const z = outward * depth;
  const end = Math.max(depth, face + e.landingDepth + (e.steps - 1) * e.toe);
  const reach = outward * (end + 2.4);
  const corridorHalfWidth = Math.max(0.75, Math.min(1.2, stairWidth / 2));
  return {
    id,
    leaves: [id + suffix],
    threshold: [x, rise, z],
    usableWidth: Math.min(stairWidth, doorWidth - 0.04),
    stairWidth,
    landingRise: rise,
    normal: [0, outward],
    approach: [x, outward * (end + panelApproachLead)],
    clearance: { min: [x - corridorHalfWidth, Math.min(z, reach)], max: [x + corridorHalfWidth, Math.max(z, reach)] },
  };
}
