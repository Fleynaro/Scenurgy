import type { Draft, Finish, Shape } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Brezhnevka } from "./parameters";

/** @param p - Admitted façade and end-wall stock.
 * @returns Physical substrates shared by the SDK, inspector and damage. The
 * tile slot is reserved for projecting glass screens so their transparent
 * surface can never inherit the apartment's opaque room projection. */
export function brezhnevkaSubstances(p: Brezhnevka): Record<Finish, string> {
  return {
    wall: p.finish,
    beam: p.endFinish,
    plaster: p.finish,
    glass: "glass",
    tile: "glass",
    stone: "concrete",
    floor: "concrete",
    mortar: "plaster",
    wood: "wood",
    worn: p.interior ? "plaster" : "weatheredStock",
    brick: p.interior ? "wood" : "brick",
    roof: p.roof === "flat" ? "concrete" : "metal",
    panel: "metal",
    metal: "metal",
    light: "diffuser",
    trim: "metal",
    dark: "metal",
    accent: "metal",
    rail: "metal",
  };
}

/** @param a - Original coating. @param b - Deposit in sRGB8. @param t - Unit loss.
 * @returns Mixed pigment before rendering. No camera, orientation or lighting input. */
function mix(a: number, b: number, t: number) {
  let rgb = 0;
  for (const k of [0, 8, 16])
    rgb |= Math.round((1 - t) * ((a >>> k) & 255) + t * ((b >>> k) & 255)) << k;
  return rgb;
}

/** @param p - Physical envelope and independent palette. @returns Pack-local
 * material hints for global Eco / Standard / HD / Ultra HD, without changing
 * mesh detail or producing one unique texture per concrete panel. */
export function brezhnevkaPalette(p: Brezhnevka): Record<Finish, GalleryFinish> {
  const oxide = p.oxidation,
    weathering = 0.54 * p.wear + 0.46 * p.grime;
  const old = (rgb: number) => mix(mix(rgb, 0xcabfa9, p.age * 0.23), 0x605745, p.grime * 0.13);
  // Use bare concrete rather than the cast-panel stock: the module already
  // has real sealant geometry with a non-default bay pitch.
  function wall(rgb: number, stock: Brezhnevka["finish"]): GalleryFinish {
    return {
      rgb: old(rgb),
      stock,
      roughness: p.wallRoughness,
      stockStrength: stock === "concrete" ? 0.64 : stock === "brick" ? 0.98 : 0.68,
      weathering,
    };
  }
  function sheet(rgb: number, coated = true): GalleryFinish {
    return {
      rgb: mix(rgb, 0x7b4933, oxide * (coated ? 0.11 : 0.34)),
      stock: coated ? "enamel" : "metal",
      roughness: (coated ? 0.43 : 0.31) + oxide * 0.36,
      metallic: (coated ? 0.05 : 0.7) * (1 - oxide),
      weathering: oxide,
      stockStrength: 0.38,
    };
  }
  const pane: GalleryFinish = {
    rgb: p.glassColour,
    stock: "glass",
    roughness: 0.09 + 0.2 * p.haze,
    clearFinish: 0.72 - 0.34 * p.haze,
    weathering: p.haze,
  };
  return {
    wall: wall(p.wallColour, p.finish),
    beam: wall(p.endColour, p.endFinish),
    plaster: wall(p.coreColour, p.finish),
    stone: wall(p.plinthColour, "concrete"),
    floor: wall(p.balconyColour, "concrete"),
    mortar: wall(p.jointColour, "plaster"),
    glass: p.interior ? {...pane,opacity:0.19+0.24*p.haze} : pane,
    tile: { ...pane, opacity: 0.32 + 0.37 * p.haze },
    wood: {
      rgb: old(p.timberColour),
      roughness: 0.55 + 0.25 * p.age,
      weathering: p.wear,
      stock: "timber",
      stockStrength: 0.51,
    },
    roof:
      p.roof === "flat"
        ? { rgb: p.roofColour, roughness: 0.88, stock: "asphalt", weathering }
        : sheet(p.roofColour, false),
    worn: p.interior ? wall(0xece3d6,"plaster") : wall(mix(p.wallColour, 0x61432e, 0.14 + p.grime * 0.46), "plaster"),
    brick: p.interior ? {rgb:0xbf966a,roughness:.62,stock:"timber"} : wall(0xb68d71, "brick"),
    trim: sheet(p.frameColour),
    metal: sheet(0xa3a6a5, false),
    dark: sheet(p.entryColour),
    panel: { ...sheet(p.infillColour), clearFinish: 0.21 * (1 - p.oxidation) },
    accent: sheet(p.accentColour),
    rail: sheet(p.railColour, false),
    light: { rgb: 0xf6eedb, roughness: 0.5 },
  };
}

/** @param d - Geometry pass keyed by the admitted seed. @param p - Age sliders.
 * @returns A bounded linear per-part albedo multiplier. A patched bay is
 * relatively fresh; its surround shares a lot even across disjoint strips. */
export function pigment(d: Draft, p: Brezhnevka) {
  return (s: Shape) => {
    if (s.type === "ExteriorWall") {
      // The four cut pieces and inside returns belong to the same precast
      // pigment lot as the unbroken panel. Only real lighting defines their
      // depth: never imprint eight independent grey bands around a pane.
      const id = s.id.replace(/\.street\.(?:surround|jamb-?1|sill|head)$/, "");
      const repair = d.random(id + ".repair") < p.repairs;
      const stock = s.finish === "beam" ? p.endFinish : p.finish;
      const loss = repair ? 0 : 0.29 * p.wear * d.random(id + ".erosion") ** 2;
      const variation = stock === "brick" ? 0.16 : stock === "plaster" ? 0.57 : 1;
      return 1 - variation * (p.scatter * 0.26 * d.random(id + ".lot") + loss);
    }
    if (s.type === "WindowPane" || s.type === "BalconyGlazing")
      return 1 - (0.29 + 0.3 * p.haze) * d.random(s.id + ".dust");
    if (s.type === "Parapet" || s.type === "PanelFold")
      return 1 - 0.37 * p.age * d.random((s.options.parent ?? s.id) + ".lot");
    return 1;
  };
}
