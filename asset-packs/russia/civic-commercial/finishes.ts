import type { Draft, Shape } from "@scenurgy/buildings-pack/houses/draft";
import { historicPalette, substances as stock, tint as lot } from "../historic/finishes";
import { fittings, type Civic } from "./parameters";

/** Compose the same measured mineral and glazing library, plus a ceramic
 * enamel coating on an opaque metal spandrel. No light or reflected sky is
 * painted here; the shared renderer owns all optical quality decisions. */
export function civicPalette(p: Civic) {
  const materials = historicPalette(fittings(p));
  return {
    ...materials,
    // Auditorium and office walls use washable light plaster and a lower
    // impact-resistant concrete band keyed to the facade enamel pigment.
    ...(p.interior && {
      panel: {...materials.panel, rgb:p.enamelColour,roughness:.48},
      worn: {...materials.worn,rgb:0xe6eae9,weathering:.15*p.wear},
      floor: {...materials.floor,rgb:0x949c9e,roughness:.34},
    }),
    rail: {
      ...materials.rail,
      rgb: p.enamelColour,
      roughness: 0.23 + 0.49 * Math.max(p.rust, p.abandonment),
      clearFinish: p.enamelGloss * (1 - p.wear),
    },
  };
}
/** Keep pane stock brittle and service fixtures metallic. */
export const substances = (p: Civic) => stock(fittings(p));
/** Per-opening pigment variation, not per-vertex lighting. */
export function tint(d: Draft, p: Civic) {
  const pigment = lot(d, fittings(p));
  // A selective coating changes diffuse pigment only. Keep the same glass
  // stock, optical parallax and live reflections across all window meshes.
  return (s: Shape) =>
    pigment(s) *
    (s.type === "WindowPane" && !s.id.endsWith(".curtain.pane") ? 1 - 0.8 * p.filterContrast : 1);
}
