import type { Draft, Finish, Shape } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Block } from "./parameters";

/** Substrate survives changes to paint, inspection quality and seed. A
 * transparent balcony infill needs a separate draw from room-mapped panes.
 * The membrane is supported by a concrete deck. */
export function substances(p: Block): Record<Finish, string> {
  return {
    wall: p.finish,
    beam: p.endFinish,
    plaster: p.finish,
    wood: "wood",
    stone: "concrete",
    trim: "metal",
    glass: "glass",
    metal: "metal",
    roof: p.roofing === "metal" ? "metal" : "concrete",
    dark: "metal",
    light: "metal",
    accent: "metal",
    worn: p.interior ? "plaster" : "weatheredStock",
    floor: "concrete",
    tile: "glass",
    rail: "metal",
    panel: "metal",
    brick: p.interior ? "wood" : "brick",
    mortar: "plaster",
  };
}

/** @returns A single per-channel mix of packed sRGB swatches; renderer
 * converts once to linear space before applying optional paint-lot tint. */
function mix(a: number, b: number, t: number) {
  let rgb = 0;
  for (const channel of [0, 8, 16])
    rgb |= Math.round(((a >>> channel) & 255) * (1 - t) + ((b >>> channel) & 255) * t) << channel;
  return rgb;
}

/** @returns PhysicalSurface stock hints in metres. Use concrete without an
 * extra procedural grid on the individually jointed panels; brick gets a
 * real staggered bond. Macro ageing, mineral contamination and local steel
 * oxidation are independent, never painted ambient occlusion or shadows. */
export function palette(p: Block): Record<Finish, GalleryFinish> {
  const weathering = 0.63 * p.grime + 0.37 * p.wear;
  const old = (rgb: number) => mix(mix(rgb, 0xc5bba8, p.age * 0.25), 0x5a5448, 0.16 * p.grime);
  const wall = (rgb: number, stock: Block["finish"]): GalleryFinish => ({
    rgb: old(rgb),
    roughness: p.roughness,
    stock,
    // Concrete should read as fine aggregate, not pronounced vertical
    // timber grain. Panel-scale patch contrast belongs in pigment().
    stockStrength: stock === "concrete" ? 0.47 + 0.26 * p.wear : stock === "brick" ? 0.98 : 0.79,
    weathering: stock === "concrete" ? weathering * 0.78 : weathering,
  });
  const steel = (rgb: number, coat = false): GalleryFinish => ({
    rgb: mix(rgb, 0x80513c, p.rust * (coat ? 0.23 : 0.39)),
    roughness: (coat ? 0.39 : 0.47) + 0.32 * p.rust,
    metallic: (coat ? 0.12 : 0.53) * (1 - p.rust),
    stock: coat ? "enamel" : "metal",
    weathering: p.rust,
    stockStrength: 0.72,
  });
  const glass: GalleryFinish = {
    rgb: p.glassColour,
    roughness: 0.1 + 0.24 * p.glassHaze,
    stock: "glass",
    weathering: p.glassHaze,
    clearFinish: 0.76 - 0.35 * p.glassHaze,
  };
  return {
    wall: wall(p.wallColour, p.finish),
    beam: wall(p.endColour, p.endFinish),
    plaster: wall(mix(p.wallColour, p.bandColour, p.stairBand), p.finish),
    wood: {
      rgb: old(p.timberColour),
      roughness: 0.61 + 0.21 * p.age,
      stock: "timber",
      stockStrength: 0.55,
      weathering: p.wear,
    },
    trim: steel(p.frameColour, true),
    metal: steel(p.metalColour),
    stone: wall(0xabaaa4, "concrete"),
    floor: wall(p.plinthColour, "concrete"),
    glass: p.interior ? { ...glass, opacity: 0.17 + 0.22 * p.glassHaze } : glass,
    tile: { ...glass, opacity: 0.3 + 0.36 * p.glassHaze },
    roof:
      p.roofing === "metal"
        ? steel(p.roofColour)
        : { rgb: p.roofColour, stock: "asphalt", roughness: 0.89, weathering },
    rail: steel(0x343739),
    light: steel(0xdab042, true),
    dark: steel(p.entryColour, true),
    accent: steel(p.alternateColour, true),
    panel: { ...steel(p.balconyColour, true), clearFinish: 0.25 * (1 - p.rust) },
    brick: p.interior
      ? {
          rgb: 0xb68b60,
          stock: "timber",
          roughness: 0.51,
          stockStrength: 0.92,
          weathering: 0.16 * p.wear,
        }
      : wall(0xb18a68, "brick"),
    mortar: wall(p.jointColour, "plaster"),
    worn: p.interior
      ? {
          rgb: 0xe9dfc7,
          stock: "plaster",
          roughness: 0.84,
          weathering: 0.24 * p.wear,
          stockStrength: 0.72,
        }
      : wall(0x736d61, "plaster"),
  };
}

/** A panel is poured in one lot: all four reveal strips receive the SAME
 * factor even when disjoint after batching. Repaired panels have brighter
 * pigment; individual sashes and claddings are replaced independently. */
export function pigment(d: Draft, p: Block) {
  return (s: Shape) => {
    if (s.type === "ExteriorWall" && s.id !== "occupied") {
      const replaced = d.random(s.id + ".patch") < p.repairs;
      const loss = d.random(s.id + ".erosion") ** 3 * p.wear * 0.26;
      // Whole-bay dark squares represent different pours, not individual
      // brick lots. Keep mortar and clay continuous across the opening.
      const stock = s.finish === "beam" ? p.endFinish : p.finish;
      const variation = stock === "brick" ? 0.16 : stock === "plaster" ? 0.57 : 1;
      return 1 - variation * (p.mottling * 0.24 * d.random(s.id + ".lot") + (replaced ? 0 : loss));
    }
    if (s.type === "BalconyPanel" || s.type === "PanelFold")
      return 1 - p.wear * 0.38 * d.random((s.options.parent ?? s.id) + ".coat");
    if (s.type === "WindowPane" || s.type === "BalconyGlazing")
      return 1 - (0.29 + 0.3 * p.glassHaze) * d.random(s.id + ".dust");
    return 1;
  };
}
