import type { Draft, Finish, Shape } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { ShoppingCentre as P } from "./parameters";

/** Structural backing remains concrete even under a sheet-metal cassette. */
export function shoppingCentreSubstances(p: P): Record<Finish, string> {
  return {
    wall: "concrete",
    wood: "wood",
    beam: "metal",
    stone: "concrete",
    trim: "metal",
    glass: "glass",
    metal: "metal",
    roof: "concrete",
    dark: "metal",
    light: "diffuser",
    accent: "metal",
    worn: "weatheredStock",
    plaster: p.facing,
    floor: "diffuser",
    tile: "glass",
    rail: "metal",
    panel: p.facing,
    brick: "metal",
    mortar: "metal",
  };
}
/** Per-channel paint blending in pigment space, independent of exposure. */
function tint(a: number, b: number, loss: number) {
  let out = 0;
  for (const shift of [0, 8, 16])
    out |= Math.round(((a >>> shift) & 255) * (1 - loss) + ((b >>> shift) & 255) * loss) << shift;
  return out;
}
/** PBR recipes carry stock hints to the shared device-tier renderer. The
 * moving door glass is translucent; window stock alone uses room parallax. */
export function shoppingCentrePalette(p: P): Record<Finish, GalleryFinish> {
  const patina = 0.68 * p.grime + 0.32 * p.age;
  const paint = (rgb: number) => tint(tint(rgb, 0xcab9a1, 0.36 * p.age), 0x645446, 0.21 * p.grime);
  const sheet = (rgb: number, raw = false): GalleryFinish => ({
    rgb: tint(paint(rgb), 0x8c4a28, p.oxide * (raw ? 0.46 : 0.16)),
    stock: raw ? "metal" : "enamel",
    roughness: (raw ? 0.3 : 0.4) + 0.37 * p.oxide,
    metallic: (raw ? 0.8 : 0.08) * (1 - p.oxide),
    weathering: p.oxide,
    stockStrength: 0.37,
  });
  const skin = (rgb: number): GalleryFinish => ({
    ...(p.facing === "metal" ? sheet(rgb) : { rgb: paint(rgb) }),
    roughness: p.roughness,
    stock: p.facing === "metal" ? "panel" : p.facing,
    weathering: patina,
    stockStrength: 0.49,
  });
  const cast = (rgb: number): GalleryFinish => ({
    rgb: paint(rgb),
    stock: "concrete",
    weathering: patina,
    roughness: 0.81,
    stockStrength: 0.63,
  });
  const pane: GalleryFinish = {
    rgb: p.glassTint,
    stock: "glass",
    roughness: 0.07 + 0.25 * p.haze,
    clearFinish: 0.9 - 0.51 * p.haze,
    weathering: p.haze,
  };
  return {
    wall: cast(0x646462),
    stone: cast(p.plinthTint),
    floor: { rgb: 0xffefd3, stock: "enamel", emission: p.lights, roughness: 0.22 },
    wood: { rgb: paint(0x9f7050), stock: "timber", roughness: 0.76, weathering: patina },
    plaster: skin(p.pierTint),
    panel: skin(p.wallTint),
    beam: sheet(p.stripeTint),
    metal: sheet(0xa7aaae, true),
    trim: sheet(p.frameTint),
    rail: sheet(p.crownTint),
    dark: sheet(p.titleTint),
    accent: sheet(p.signTint),
    brick: sheet(p.inkTint),
    mortar: sheet(p.tileTint),
    roof: { rgb: paint(p.roofTint), roughness: 0.86, stock: "asphalt", weathering: patina },
    glass: p.interior ? { ...pane, opacity: 0.32 + 0.32 * p.haze } : pane,
    tile: { ...pane, opacity: 0.37 + 0.32 * p.haze },
    worn: cast(0x544c46),
    light: { rgb: p.lettering, stock: "enamel", roughness: 0.38, emission: p.letterPower },
  };
}
/** Variation belongs to panels, never to a vertex hash or a fixed light direction. */
export function shoppingPigment(d: Draft, p: P) {
  return (s: Shape) =>
    s.finish === "panel" || s.finish === "plaster"
      ? 1 - p.patch * 0.32 * d.random(s.id + ".lot")
      : s.finish === "glass"
        ? 1 - (0.09 + 0.28 * p.haze) * d.random(s.id + ".dust")
        : 1;
}
