import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Draft, Finish, Shape } from "@scenurgy/buildings-pack/houses/draft";
import type { TvTower } from "./parameters";

/** @returns Stock role to physical substance. Paint bands on steel are not
 * different materials at fracture. Glass and warning lenses remain separate. */
export function substances(): Record<Finish, string> {
  return {
    wall: "concrete",
    wood: "wood",
    beam: "metal",
    stone: "concrete",
    trim: "metal",
    glass: "glass",
    metal: "metal",
    roof: "metal",
    dark: "metal",
    light: "diffuser",
    accent: "metal",
    worn: "metal",
    plaster: "plaster",
    floor: "metal",
    tile: "ceramic",
    rail: "metal",
    panel: "metal",
    brick: "brick",
    mortar: "concrete",
  };
}
/** @param a - Base swatch. @param b - Contaminant. @param t - Mixing fraction.
 * @returns Packed sRGB pigment; the renderer alone supplies light. */
function mix(a: number, b: number, t: number) {
  let out = 0;
  for (const n of [0, 8, 16])
    out |= Math.round((1 - t) * ((a >>> n) & 255) + t * ((b >>> n) & 255)) << n;
  return out;
}
/** @param p - Material and exposure controls. @returns PBR source stock;
 * the common shader independently selects Eco through Ultra HD detail. */
export function towerPalette(p: TvTower): Record<Finish, GalleryFinish> {
  const wear = 0.62 * p.rust + 0.38 * p.grime;
  const metal = (rgb: number, coat = false): GalleryFinish => ({
    stock: coat ? "enamel" : "metal",
    rgb: mix(mix(rgb, 0xc4c0b7, p.fading * (coat ? 0.57 : 0.15)), 0x86402c, 0.48 * p.rust),
    metallic: (coat ? 0.14 : 0.76) * (1 - wear),
    roughness: (coat ? 0.33 : 0.4) + wear * 0.49,
    clearFinish: coat ? 0.42 * (1 - wear) : 0,
    weathering: wear,
  });
  const iron = metal(p.metalColour),
    cast: GalleryFinish = {
      stock: "concrete",
      rgb: mix(p.coreColour, 0x605644, 0.4 * p.grime),
      roughness: 0.72 + 0.22 * p.aging,
      weathering: 0.55 * p.aging + 0.45 * p.grime,
    };
  return {
    wall: { ...cast, stock: "cast" },
    stone: cast,
    beam: metal(p.paintColour, true),
    trim: metal(p.whiteColour, true),
    metal: iron,
    dark: metal(mix(p.metalColour, 0x252b31, 0.87)),
    roof: metal(p.metalColour, true),
    glass: {
      stock: "glass",
      rgb: p.glassColour,
      roughness: 0.08 + 0.32 * p.grime,
      clearFinish: 0.85 - 0.6 * p.grime,
      weathering: p.grime,
    },
    light: { stock: "glass", rgb: p.lampColour, roughness: 0.24, emission: p.output },
    panel: { ...metal(p.whiteColour, true), stock: "panel" },
    wood: iron,
    accent: iron,
    worn: iron,
    plaster: cast,
    floor: iron,
    tile: iron,
    rail: iron,
    brick: cast,
    mortar: cast,
  };
}
/** @param d - Variant-local seed. @param p - Oxidation and repair controls.
 * @returns One multiplier per member. Constant over its facets; no baked AO. */
export const pigment = (d: Draft, p: TvTower) => (shape: Shape) => {
  if (shape.finish === "light" || d.random(shape.id + ".renewal") < p.patch) return 1;
  const wear = shape.finish === "wall" || shape.finish === "stone" ? p.aging : p.rust;
  return 1 - d.random(shape.id + ".lot") * (wear * 0.29 + p.grime * 0.16);
};
