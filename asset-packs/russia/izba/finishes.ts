import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Draft, Finish, Shape } from "@scenurgy/buildings-pack/houses/draft";
import type { Izba } from "./parameters";

/** Finish and load-bearing stock are independent; whitewash never changes a
 * brick substrate into pine and a painted iron roof is still sheet metal. */
export function substances(p: Izba): Record<Finish, string> {
  return {
    wall: "wood",
    wood: "wood",
    beam: "wood",
    stone: p.footing,
    trim: "wood",
    glass: "glass",
    metal: "metal",
    roof: p.roof === "boards" ? "wood" : p.roof === "slate" ? "stone" : "metal",
    dark: "wood",
    light: "wood",
    accent: "wood",
    worn: "wood",
    plaster: "brick",
    floor: "wood",
    tile: "wood",
    rail: "wood",
    panel: "wood",
    brick: "brick",
    mortar: "wood",
  };
}
/** Linear interpolation of packed swatches before conversion by the stock renderer. */
function mix(a: number, b: number, t: number) {
  let c = 0;
  for (const shift of [0, 8, 16])
    c |= Math.round(((a >>> shift) & 255) * (1 - t) + ((b >>> shift) & 255) * t) << shift;
  return c;
}
/** Optical ageing is shared by SDK slots and the Models pane. */
export const clouding = (p: Izba) => 1 - (1 - p.haze) * (1 - p.abandonment * 0.64);
/** @param p - Authored intrinsic pigments and exposure. @returns Continuous stock
 * for actual cut boards, bond fields for masonry and separate rough metal and glass.
 * The shared renderer, not geometry or the house seed, selects the shading tier. */
export function izbaPalette(p: Izba): Record<Finish, GalleryFinish> {
  const age = p.age,
    exposure = 0.33 * p.grime + 0.42 * p.wear + 0.25 * p.abandonment;
  const silver = (c: number) => mix(mix(c, 0x817e75, 0.74 * age), 0x3e362e, 0.26 * p.grime);
  const pine = (c: number, vertical = false, painted = false): GalleryFinish => ({
    rgb: painted ? mix(c, silver(p.logColour), 0.49 * p.wear + 0.16 * age) : silver(c),
    stock: vertical ? "upright" : "timber",
    weathering: exposure,
    stockStrength: painted ? 0.43 + 0.55 * p.wear : 0.98,
    roughness: (painted ? 0.49 : 0.67) + 0.24 * exposure,
    clearFinish: painted ? 0.26 * (1 - p.wear) : 0.02,
  });
  const metal: GalleryFinish = {
    rgb: mix(p.roofColour, 0x90482c, 0.48 * p.rust),
    stock: "metal",
    weathering: p.rust,
    metallic: 0.55 * (1 - p.rust),
    roughness: 0.39 + 0.48 * p.rust,
  };
  const glass = clouding(p);
  return {
    wall: pine(p.logColour),
    wood: pine(p.gableColour, true, true),
    beam: pine(p.endColour),
    stone: {
      rgb: p.baseColour,
      stock: p.footing === "stone" ? "ashlar" : p.footing,
      weathering: exposure,
      roughness: 0.89,
    },
    trim: pine(p.surroundColour, true, true),
    accent: pine(p.accentColour, false, true),
    glass: {
      rgb: p.glassColour,
      ...(p.interior && {opacity:.15+.31*glass}),
      roughness: 0.1 + 0.35 * glass,
      stock: "glass",
      weathering: glass,
      clearFinish: 0.8 - 0.55 * glass,
    },
    metal,
    roof:
      p.roof === "boards"
        ? pine(p.roofColour, true)
        : p.roof === "slate"
          ? { rgb: p.roofColour, stock: "stone", weathering: exposure, roughness: 0.8 }
          : metal,
    dark: pine(mix(p.logColour, 0x211812, 0.64)),
    light: pine(p.sashColour, true, true),
    worn: pine(mix(p.logColour, 0x8e7362, 0.51)),
    plaster: {
      rgb: p.lowerColour,
      stock: p.lower === "plaster" ? "plaster" : "brick",
      roughness: 0.81,
      weathering: exposure,
    },
    floor: pine(p.logColour, true),
    tile: pine(p.doorColour, true, true),
    rail: pine(p.shutterColour, true, true),
    panel: pine(p.sidingColour, p.cut === "upright", true),
    brick: { rgb: p.chimneyColour, roughness: 0.88, stock: "brick", weathering: exposure },
    mortar: pine(mix(p.endColour, 0x49280f, 0.5)),
  };
}
/** Identical facets from one member get one lot. No face-normal or position
 * term: neither contact shadows nor highlights may be recorded as colour. */
export function pigment(d: Draft, p: Izba) {
  return (s: Shape) => {
    if (s.finish === "glass") return 0.76 + 0.24 * d.random(s.id);
    if (s.finish === "metal" || s.finish === "roof") return 1 - 0.27 * p.rust * d.random(s.id);
    if (s.finish === "stone" || s.finish === "brick" || s.finish === "plaster") return 1;
    const renewed = d.random(s.id + ".patch") < p.repairs;
    return renewed
      ? 1
      : 1 -
          0.29 * p.weather * d.random(s.id + ".lot") -
          0.25 * p.grime * d.random(s.id + ".dirt") ** 3;
  };
}
