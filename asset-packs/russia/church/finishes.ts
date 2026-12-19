import type { Draft, Shape, Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Church } from "./parameters";

/** @param p - Wall substrate. Pigment must not change physical response. */
export const substances = (p: Church): Record<Finish, string> => ({
  wall: p.finish,
  stone: "stone",
  light: "plaster",
  floor: "stone",
  dark: "wood",
  wood: "wood",
  roof: "metal",
  rail: "metal",
  trim: "metal",
  metal: "metal",
  beam: "metal",
  panel: "metal",
  glass: "glass",
  tile: "glass",
  brick: "brick",
  plaster: "plaster",
  accent: "ceramic",
  worn: "weatheredStock",
  mortar: "plaster",
});
/** @returns Pigment mixture in sRGB, never scene lighting. */
function mix(a: number, b: number, t: number) {
  let rgb = 0;
  for (const shift of [0, 8, 16])
    rgb |= Math.round(((a >>> shift) & 255) * (1 - t) + ((b >>> shift) & 255) * t) << shift;
  return rgb;
}
/** @param p - Intrinsic painted surfaces. Metal leaf has a different response
 * from the thinner, pigmented and more oxidised standing-seam roofs. */
export function churchPalette(p: Church): Record<Finish, GalleryFinish> {
  const age = 0.55 * p.grime + 0.45 * p.wear,
    mineral = (rgb: number, stock: Church["finish"] = "plaster"): GalleryFinish => ({
      rgb: mix(mix(rgb, 0xddd3bf, p.age * 0.4), 0x726153, p.grime * 0.31),
      stock: stock === "stone" ? "ashlar" : stock,
      roughness: p.roughness,
      weathering: age,
      stockStrength: stock === "brick" ? 0.78 : 0.58,
    }),
    steel = (rgb: number, metallic: number): GalleryFinish => ({
      rgb: mix(rgb, 0x915642, p.rust * 0.43),
      metallic: metallic * (1 - p.rust * 0.85),
      stock: metallic > 0.6 ? "metal" : "enamel",
      roughness: 0.21 + p.rust * 0.49 + 0.17 * (1 - metallic),
      weathering: p.rust,
      stockStrength: 0.28,
      clearFinish: 0.56 * (1 - p.rust),
    }),
    oak = (rgb: number): GalleryFinish => ({
      rgb,
      stock: "timber",
      roughness: 0.54 + 0.25 * age,
      weathering: age,
    }),
    pane: GalleryFinish = {
      rgb: p.glassColour,
      stock: "glass",
      roughness: 0.12 + 0.4 * p.glassHaze,
      clearFinish: 0.91 - 0.42 * p.glassHaze,
      weathering: p.glassHaze,
    };
  return {
    wall: mineral(p.wallColour, p.finish),
    light: mineral(p.trimColour),
    stone: mineral(p.stoneColour, "stone"),
    plaster: mineral(p.wallColour),
    floor: mineral(p.plinthColour, "stone"),
    dark: oak(p.doorColour),
    wood: oak(mix(p.doorColour, 0xd39d51, 0.35)),
    trim: steel(p.frameColour, 0.3),
    metal: steel(p.giltColour, p.gilt),
    beam: steel(p.crownColour, p.gilt),
    panel: steel(p.sideColour, p.gilt),
    roof: steel(p.roofColour, 0.42),
    rail: steel(0x59483d, 0.32),
    glass: p.interior?{...pane,opacity:.22+.31*p.glassHaze}:pane,
    tile: { ...pane, rgb: mix(p.glassColour, 0x241e17, 0.48) },
    accent: { ...mineral(p.muralColour), stock: "ceramic" },
    worn: mineral(0x38302c),
    brick: mineral(0xa86647, "brick"),
    mortar: mineral(0xc1a98f),
  };
}
/** @returns Stable variation per installed piece, not a random shade per triangle. */
export const churchTint = (d: Draft, p: Church) => (s: Shape) =>
  s.finish === "glass"
    ? 0.73 + 0.27 * d.random(s.id + ".film")
    : ["wall", "floor", "stone", "light"].includes(s.finish)
      ? 1 - (0.038 + p.wear * 0.202) * d.random(s.id + ".lot") ** 3
      : 1;
