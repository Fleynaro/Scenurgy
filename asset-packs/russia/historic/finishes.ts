import type { Draft, Shape } from "@scenurgy/buildings-pack/houses/draft";
import { stalinkaPalette, tint as lot, substances as stock } from "../stalinka/finishes";
import type { Historic } from "./parameters";

/** @param p - Pigments and observed exposure.
 * @returns Metre-scale stock. Abandonment changes pigment and surface only;
 * it never silently breaks additional panes or introduces a plaster crack. */
export function historicPalette(p: Historic) {
  const common = stalinkaPalette({
    ...p,
    age: 1 - (1 - p.age) * (1 - 0.6 * p.abandonment),
    grime: 1 - (1 - p.grime) * (1 - 0.76 * p.abandonment),
    wear: 1 - (1 - p.wear) * (1 - 0.62 * p.abandonment),
    glassHaze: Math.max(p.glassHaze, 0.72 * p.abandonment),
    rust: 1 - (1 - p.rust) * (1 - 0.68 * p.abandonment),
  });
  return {
    ...common,
    ...(p.interior && { panel:{...common.panel,rgb:p.baseColour} }),
    // A damaged opening is capped in worn, neutral lime stock. Reusing
    // the accent would stamp exterior brick courses into every broken light.
    worn: p.interior ? common.worn : { ...common.worn, rgb: 0x675f58, roughness: 0.96, weathering: 0.1, stockStrength: 0.06 },
    plaster: { ...common.plaster, rgb: 0x8e8268, weathering: 0.83 },
    brick: { ...common.brick, rgb: 0xad5940 },
  };
}
/** @param p - Selected mineral facing. @returns Actual physical stock. */
export const substances = (p: Historic) => stock(p);
/** @param d - Same pinned draft as the retained surface ranges.
 * @param p - Maintenance decisions.
 * @returns A paint-lot multiplier for each panel and a dark stop on unglazed
 * openings, independent of the external illumination. */
export function tint(d: Draft, p: Historic) {
  const existing = lot(d, p);
  return (s: Shape) =>
    s.type === "OpeningBack" || (s.type === "Fanlight" && s.finish === "worn")
      ? 0.14 + 0.09 * d.random(s.id.slice(0, s.id.lastIndexOf(".")) + ".recess")
      : s.type === "PlasterCrack"
        ? 0.54 + 0.42 * d.random(s.id + ".fissure")
        : s.type === "Patch"
          ? 0.61 + 0.38 * d.random(s.id)
          : existing(s);
}
