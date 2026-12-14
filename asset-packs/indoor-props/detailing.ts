import type { GalleryGeometryQuality, GalleryModel } from "@scenurgy/asset-sdk";

/** Near inspection only. The two workshops retain their own Standard tooling.
 * Cardinal samples preserve supports, multiples of eight also hit the corners
 * of square-to-round flanges. Tiny stock is intentionally cheaper than a jug.
 * These are samples on the original design curves, never a subdivision pass. */
export const tooling = {
  eco: { turn: 20, bore: 16, wire: 8, steps: 12, lip: 6, corner: 3, fillet: 0 },
  standard: { turn: 32, bore: 24, wire: 12, steps: 16, lip: 8, corner: 5, fillet: 1 },
  high: { turn: 48, bore: 40, wire: 16, steps: 20, lip: 10, corner: 7, fillet: 2 },
  ultra: { turn: 64, bore: 64, wire: 20, steps: 24, lip: 12, corner: 10, fillet: 4 },
} as const satisfies Record<GalleryGeometryQuality, unknown>;

/** A custom edit can multiply dozens of loops or bevels. Preserve the entire
 * recipe, including attachments and controls, by lowering tool resolution as
 * a unit. Only an explicit budget refusal may retry; never mask a build error.
 * If Standard itself violates its contract, the usual validator must fail. */
export function withinBudget<T extends GalleryModel>(
  requested: GalleryGeometryQuality,
  make: (tier: GalleryGeometryQuality) => T | undefined,
): T {
  let tier = requested;
  for (;;) {
    const result = make(tier);
    if (result)
      return tier === requested
        ? result
        : {
            ...result,
            facts: { ...result.facts, "Geometry (budget limit)": tier },
          };
    if (tier === "ultra") tier = "high";
    else if (tier === "high") tier = "standard";
    else throw Error("Indoor stock exceeds triangle budget");
  }
}
