import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Draft, Finish, Shape } from "@scenurgy/buildings-pack/houses/draft";
import type { Garage } from "./parameters";

/** @param p - Resolved stock. @returns Class of each possible cut. The same
 * painted steel still exposes metal on a pressed leaf or an oxidised angle. */
export function garageSubstances(p: Garage): Record<Finish, string> {
  const steel = "metal";
  return {
    wall: p.shell === "steel" ? steel : p.shell,
    wood: steel,
    beam: steel,
    stone: "concrete",
    trim: steel,
    glass: "glass",
    metal: steel,
    roof: steel,
    dark: steel,
    light: steel,
    accent: steel,
    worn: steel,
    plaster: "plaster",
    floor: "concrete",
    tile: steel,
    rail: steel,
    panel: steel,
    brick: "brick",
    mortar: "concrete",
  };
}

/** @param a - Base enamel. @param b - Exposed pigment. @param t - Weight.
 * @returns A packed sRGB swatch. Do not encode light or shadows into paint. */
function mix(a: number, b: number, t: number) {
  let rgb = 0;
  for (const s of [0, 8, 16])
    rgb |= Math.round(((a >>> s) & 255) * (1 - t) + ((b >>> s) & 255) * t) << s;
  return rgb;
}
/** @param p - Pigment and independent age axes. @returns Finish bindings for
 * the shared physical-surface renderer, never pre-lit photography. */
export function garagePalette(p: Garage): Record<Finish, GalleryFinish> {
  const weathering = 0.65 * p.rust + 0.35 * p.grime;
  const steel = (rgb: number, coated = true): GalleryFinish => ({
    rgb: mix(
      mix(rgb, 0xd3d0c7, coated ? p.fading * 0.33 : 0),
      0x813e25,
      p.rust * (coated ? 0.24 : 0.47),
    ),
    stock: coated ? "enamel" : "metal",
    roughness: 0.4 + 0.52 * weathering,
    weathering,
    metallic: (coated ? 0.19 : 0.64) * (1 - p.rust),
    clearFinish: coated ? 0.32 * (1 - weathering) : 0,
  });
  const base: GalleryFinish = {
    rgb: 0x928c7f,
    stock: "concrete",
    roughness: 0.87,
    weathering: p.grime,
  };
  const wall: GalleryFinish =
    p.shell === "steel"
      ? steel(p.wallColour)
      : {
          rgb: p.wallColour,
          stock: p.shell,
          roughness: 0.84,
          weathering: p.grime,
        };
  const angle = steel(p.trimColour, false);
  return {
    wall,
    wood: angle,
    beam: angle,
    stone: base,
    trim: angle,
    glass: { rgb: 0x5b6874, stock: "glass", roughness: 0.17 },
    metal: steel(0x646061, false),
    roof: steel(p.roofColour, false),
    dark: steel(0x282621, false),
    light: steel(0xf4ead6),
    accent: steel(p.accentColour),
    worn: { rgb: 0x874122, stock: "metal", metallic: 0.1, roughness: 0.93, weathering: 0.96 },
    plaster: { rgb: p.wallColour, stock: "plaster", roughness: 0.82 },
    floor: base,
    tile: steel(p.repairColour),
    rail: angle,
    panel: steel(p.gateColour),
    brick: { rgb: p.wallColour, stock: "brick", roughness: 0.85 },
    mortar: base,
  };
}

/** @param d - The same named variation channels used in construction.
 * @param p - Exposure. @returns Owner tint shared between both gate halves. */
export function garageTint(d: Draft, p: Garage) {
  return (s: Shape) => {
    const bay = s.id.split(".")[0] ?? s.id;
    return s.finish === "light"
      ? 1
      : s.finish === "worn"
        ? 0.5 + 0.48 * d.random(s.id + ".scale")
        : 1 - (0.13 * p.grime + 0.12 * p.fading) * d.random(bay + ".lot");
  };
}
