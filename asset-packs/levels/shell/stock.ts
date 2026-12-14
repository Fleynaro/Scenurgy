import type { GalleryMesh, GalleryStock } from "@scenurgy/asset-sdk";
import type { Finish } from "../plan/spec";
import type { Paint } from "./surface";

/** @param p - A batched surface channel, not a part name or preset.
 * @param f - The resolved controls of this particular room or passage.
 * @returns The exposed skin. This may differ from the structural substance:
 * a ceramic floor can sit on an alloy deck. Never change the substrate, a
 * fracture section or a signed optical slot to achieve a visual finish.
 *
 * Use continuous processes, not the tiled variants. Bond, grout, coffer and
 * panel edges are already made by the shell in its own curved chart. A second
 * planar grid would crawl across those edges and through tapered openings.
 * Do not inspect the current mesh to choose: the far LOD omits small joints. */
function skin(p: Paint, f: Finish) {
  const mineral = f.erosion > 0 || f.courses > 0 || f.stone > 0;
  switch (p) {
    case "basalt":
    case "calcite":
      return "stone";
    case "wall":
      // This channel wraps onto the soffit. An exposed bedrock ceiling
      // must not pick up a metallic finish from a service rack below it.
      if (mineral) return "stone";
      return f.panels || f.metal ? "enamel" : "plaster";
    case "wainscot":
      return "plaster";
    case "deck":
      if (f.erosion) return "stone";
      if (f.tilePitch) return "ceramic";
      if (mineral) return f.deckJoints ? "concrete" : "stone";
      return f.deckJoints || f.metal ? "metal" : "concrete";
    case "accent":
      return f.tilePitch && f.contrastingTiles ? "ceramic" : "enamel";
    case "rib":
    case "cavity":
      // Returns, jambs and arch ribs share the masonry where present.
      return mineral && !f.metal ? "stone" : "metal";
    case "steel":
    case "worn":
      return "metal";
    case "pipe":
      return "enamel";
    case "glass":
      return "glass";
    case "light":
    case "button":
    case "diffuser":
    case "leaves":
      // Do not coat emissive lenses (even when switched off), or add
      // industrial marks to the foliage growing over a broken lining.
      return undefined;
  }
}

/** Artistic dry-finish biases, not fitted physical constants. Abraded
 * walking surfaces and exposed oxides scatter more than rolled brightwork;
 * a glazed tile is smoother than a chalky wall at the same master setting.
 * Use a bounded skew rather than a multiplier that clips half the slider. */
const bias = {
  stone: 0.35,
  concrete: 0.6,
  plaster: 0.56,
  metal: -0.38,
  enamel: -0.22,
  ceramic: -0.5,
} as const satisfies Partial<Record<GalleryStock, number>>;

/** @param p - Emitted surface. @param f - Independent master controls.
 * @returns Scene-independent scalar PBR inputs and a shared sampler key.
 * No private quality selector, UV stream, precomputed lighting or new draw. */
export function surfaceResponse(
  p: Paint,
  f: Finish,
): Pick<GalleryMesh, "stock" | "roughness" | "metallic"> {
  const stock = skin(p, f);
  if (stock === "glass") return { stock, roughness: 0.13, metallic: 0 };
  const slope =
    p === "worn" ? 0.8 : p === "deck" && stock === "metal" ? 0.32 : stock ? bias[stock] : 0;
  // r + k*r*(1-r) stays monotone on [0,1] for |k| <= 1 and fixes both
  // endpoints. Keep the original age and water-film response afterwards.
  const r = f.roughness;
  const dry = r + slope * r * (1 - r);
  const roughness = Math.max(
    0.03 * f.wetness,
    Math.min(1, dry + 0.35 * f.abandonment) * (1 - 0.78 * f.wetness),
  );
  // Treat the metal slider as exposed conductor coverage. In paint and
  // corrosion, favour the dielectric outer layer until bright substrate
  // dominates: the mid point becomes 1/16, while an explicit 1 stays 1.
  const metallic =
    stock === "enamel" || p === "worn" ? f.metal ** 4 : stock === "metal" ? f.metal : 0;
  return { ...(stock ? { stock } : {}), roughness, metallic };
}
