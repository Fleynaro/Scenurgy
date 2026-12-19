import type { Draft, Shape, Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Stalinka } from "./parameters";

/** @param p - Surface choices.
 * @returns Physical stock: an iron rack stays metal even with a limestone-coloured paint. */
export function substances(p: Pick<Stalinka, "finish" | "baseFinish" | "interior">): Record<Finish, string> {
  return {
    wall: p.finish,
    wood: "wood",
    beam: p.baseFinish,
    stone: "stone",
    trim: "metal",
    glass: "glass",
    metal: "metal",
    roof: "metal",
    dark: "wood",
    light: "plaster",
    accent: p.finish,
    worn: p.interior?"plaster":"weatheredStock",
    plaster: "plaster",
    floor: "stone",
    tile: "glass",
    rail: "metal",
    panel: "concrete",
    brick: "brick",
    mortar: "plaster",
  };
}
/** @returns Channel-wise interpolation between sRGB paint chips a and b, before illumination. */
function mix(a: number, b: number, t: number) {
  let rgb = 0;
  for (const n of [0, 8, 16])
    rgb |= Math.round(((a >>> n) & 255) * (1 - t) + ((b >>> n) & 255) * t) << n;
  return rgb;
}
/** @param p - Pigment and wear inputs.
 * @returns Compatible metre-scale stock descriptors. Models owns Eco to Ultra
 * quality and the room projection; the provider never allocates a per-window map. */
export function stalinkaPalette(
  p: Pick<
    Stalinka,
    | "finish"
    | "baseFinish"
    | "grime"
    | "wear"
    | "age"
    | "roughness"
    | "rust"
    | "interior"
    | "glassHaze"
    | "wallColour"
    | "baseColour"
    | "upperColour"
    | "stoneColour"
    | "trimColour"
    | "plinthColour"
    | "frameColour"
    | "timberColour"
    | "glassColour"
    | "railColour"
    | "roofColour"
    | "metalColour"
    | "doorColour"
  >,
): Record<Finish, GalleryFinish> {
  const weathering = 0.65 * p.grime + 0.35 * p.wear;
  // Fading leaches pigment towards warm lime; oxidation affects steel only.
  const fade = (rgb: number) => mix(mix(rgb, 0xcac2ae, 0.36 * p.age), 0x69594e, 0.19 * p.grime);
  const mineral = (
    rgb: number,
    stock: Stalinka["finish"] | "concrete" = "plaster",
  ): GalleryFinish => ({
    rgb: fade(rgb),
    stock,
    roughness: p.roughness,
    weathering,
    stockStrength: stock === "concrete" ? 0.6 : stock === "brick" ? 0.98 : 0.74,
  });
  const steel = (rgb: number, painted = false): GalleryFinish => ({
    rgb: mix(rgb, 0x804834, 0.34 * p.rust),
    stock: painted ? "enamel" : "metal",
    roughness: 0.4 + 0.37 * p.rust,
    metallic: (painted ? 0.09 : 0.58) * (1 - p.rust),
    weathering: p.rust,
    stockStrength: 0.51,
  });
  const oak = (rgb: number): GalleryFinish => ({
    rgb: fade(rgb),
    stock: "timber",
    roughness: 0.5 + 0.29 * p.age,
    weathering: p.wear,
    stockStrength: 0.5,
  });
  const glass: GalleryFinish = {
    rgb: p.glassColour,
    stock: "glass",
    roughness: 0.1 + 0.24 * p.glassHaze,
    clearFinish: 0.82 - 0.35 * p.glassHaze,
    weathering: p.glassHaze,
  };
  return {
    wall: mineral(p.wallColour, p.finish),
    beam: mineral(p.baseColour, p.baseFinish),
    accent: mineral(p.upperColour, p.finish),
    stone: mineral(p.stoneColour, "stone"),
    light: mineral(p.trimColour),
    floor: mineral(p.plinthColour, "stone"),
    plaster: mineral(p.wallColour),
    panel: mineral(p.stoneColour, "concrete"),
    mortar: mineral(mix(p.baseColour, 0x60584b, 0.42)),
    worn: mineral(p.interior?0xf9ebcc:0xa79b8a),
    brick: mineral(0xac7456, "brick"),
    wood: oak(p.timberColour),
    dark: oak(p.doorColour),
    rail: steel(p.railColour, true),
    trim: steel(p.frameColour, true),
    metal: steel(p.metalColour),
    roof: steel(p.roofColour),
    glass: p.interior ? {...glass,opacity:.18+.18*p.glassHaze}:glass,
    tile: { ...glass, rgb: mix(p.glassColour, 0x292621, 0.42) },
  };
}
/** @param d - Stable bay addresses. @param p - Independent wear controls.
 * @returns Linear pigment scalar; no dependence on camera direction or light.
 * Split masonry strips in one panel use one lot, so changes to mesh LOD
 * cannot leave a painted cross around the opening. */
export function tint(d: Draft, p: Pick<Stalinka, "repairs" | "wear" | "scatter">) {
  return (s: Shape) => {
    if (s.type === "WindowPane") return 0.74 + 0.26 * d.random(s.id + ".film");
    if (s.type === "ExteriorWall") {
      const erosion =
        d.random(s.id + ".repair") < p.repairs ? 0 : d.random(s.id + ".wear") ** 4 * p.wear;
      return 1 - 0.24 * p.scatter * d.random(s.id + ".lot") - 0.18 * erosion;
    }
    return 1;
  };
}
