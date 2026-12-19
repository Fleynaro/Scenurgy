import type { Draft, Shape, Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Skyscrapers } from "./parameters";

/** Wall substrate. Pigment must not change physical response. */
export const substances = (): Record<Finish, string> => ({
  wall: "concrete",
  stone: "stone",
  light: "metal",
  floor: "stone",
  dark: "metal",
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
  accent: "metal",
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
/** @returns The same glass can have very different coating, spandrel and frame hues. */
export function skyscrapersPalette(p: Skyscrapers): Record<Finish, GalleryFinish> {
  const metal = (rgb: number, metallic = 0.62): GalleryFinish => ({
    rgb,
    metallic,
    roughness: 0.24 + 0.36 * p.grime,
    stock: "metal",
    stockStrength: 0.17,
    clearFinish: 0.33,
    weathering: p.grime,
  });
  const pane: GalleryFinish = {
    rgb: p.glassColour,
    stock: "glass",
    metallic: p.gloss * 0.29,
    clearFinish: p.gloss,
    roughness: 0.18 - 0.11 * p.gloss + 0.46 * p.glassHaze,
    weathering: p.glassHaze,
  };
  const masonry: GalleryFinish = {
    rgb: p.base,
    stock: "concrete",
    roughness: 0.67,
    weathering: p.grime,
    stockStrength: 0.49,
  };
  return {
    wall: masonry,
    floor: p.interior
      ? { ...masonry, stock: "ashlar", rgb: mix(p.base, 0xe3dece, 0.57), roughness: 0.36 }
      : masonry,
    stone: { ...masonry, stock: "ashlar" },
    wood: { ...masonry, stock: "timber", ...(p.interior && { rgb: 0xac7751 }) },
    dark: metal(mix(p.panelColour, 0x101a20, 0.61)),
    metal: metal(p.alloy),
    rail: metal(p.alloy),
    light: metal(p.edging, 0.25),
    accent: p.interior ? { ...metal(0xffefd2, 0.12), emission: 0.76 } : metal(p.edging, 0.29),
    trim: metal(p.edging, 0.22),
    beam: metal(p.alloy),
    roof: metal(mix(p.base, 0x425265, 0.53)),
    panel: metal(p.panelColour, 0.37),
    glass: p.interior ? { ...pane, opacity: 0.38 + 0.36 * p.glassHaze } : pane,
    tile: { ...pane, rgb: mix(p.glassColour, 0x061922, 0.59) },
    worn: masonry,
    mortar: masonry,
    brick: masonry,
    plaster: p.interior
      ? { ...masonry, stock: "plaster", rgb: mix(0xf4ebd8, p.edging, 0.12), stockStrength: 0.21 }
      : masonry,
  };
}
/** @returns Deterministic pane lots, not a light/shadow or reflection texture. */
export function glassLots(d: Draft, p: Skyscrapers) {
  return (s: Shape) =>
    s.type === "WindowPane" || s.type === "CoatedPane"
      ? 1 + (d.random(s.id) - 0.5) * p.variation
      : 1;
}
