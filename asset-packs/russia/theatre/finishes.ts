import type { Draft, Shape, Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Theatre } from "./parameters";

/** @param p - Substrate assignment, independent of pigments.
 * @returns Roles for vision, attachment and actual fracture sections. */
export function substances(p: Theatre): Record<Finish, string> {
  return {
    wall: p.finish,
    beam: p.finish,
    accent: "ceramic",
    panel: "concrete",
    plaster: "plaster",
    floor: "stone",
    stone: "stone",
    wood: "wood",
    dark: "wood",
    glass: "glass",
    tile: "glass",
    metal: "metal",
    trim: "metal",
    roof: "metal",
    rail: "metal",
    light: "diffuser",
    worn: "weatheredStock",
    brick: "stone",
    mortar: "concrete",
  };
}
/** @param a - Dry pigment. @param b - Secondary lot.
 * @param t - Mixture by channel. Never mix in lighting, reflections or AO. */
function blend(a: number, b: number, t: number) {
  let v = 0;
  for (const shift of [0, 8, 16])
    v |= Math.round((1 - t) * ((a >>> shift) & 255) + t * ((b >>> shift) & 255)) << shift;
  return v;
}
/** @param p - Current construction. @returns Physical finishes for the shared
 * Eco through Ultra HD material compiler. No per-bay texture allocations. */
export function theatrePalette(p: Theatre): Record<Finish, GalleryFinish> {
  const patina = p.wear * 0.55 + p.grime * 0.45;
  const mineral = (rgb: number, stock: Theatre["finish"] = "stone"): GalleryFinish => ({
    rgb: blend(blend(rgb, 0xd5c8b4, p.age * 0.4), 0x6a625f, p.grime * 0.35),
    stock,
    roughness: p.roughness,
    stockStrength: stock === "brick" ? 0.82 : 0.55,
    weathering: patina,
  });
  const metal = (rgb: number, paint = false): GalleryFinish => ({
    rgb: blend(rgb, 0x944925, p.rust * 0.39),
    stock: paint ? "enamel" : "metal",
    roughness: 0.29 + p.rust * 0.42,
    metallic: (paint ? 0.1 : 0.7) * (1 - p.rust),
    stockStrength: 0.44,
    weathering: p.rust,
  });
  const timber = (rgb: number): GalleryFinish => ({
    rgb: blend(rgb, 0x857361, p.age * 0.52),
    stock: "timber",
    roughness: 0.48 + p.wear * 0.35,
    stockStrength: 0.67,
    weathering: patina,
  });
  const glass: GalleryFinish = {
    rgb: p.glazing,
    stock: "glass",
    roughness: 0.085 + p.glassHaze * 0.35,
    clearFinish: 0.8 - p.glassHaze * 0.45,
    weathering: p.glassHaze,
  };
  return {
    wall: mineral(p.face, p.finish),
    beam: mineral(p.podium, p.finish),
    panel: mineral(p.face, "concrete"),
    plaster: mineral(p.trim, "plaster"),
    brick: mineral(p.stone),
    stone: mineral(p.column),
    floor: mineral(p.base),
    mortar: mineral(0x544c48, "concrete"),
    glass: p.interior ? { ...glass, opacity: 0.32 + 0.38 * p.glassHaze } : glass,
    tile: { ...glass, rgb: blend(p.glazing, 0x2a3544, 0.46) },
    wood: timber(0xa8885b),
    dark: timber(p.joinery),
    trim: metal(p.frame, true),
    rail: metal(p.rail, true),
    roof: metal(p.roof),
    metal: metal(p.gilding),
    accent: { ...mineral(p.playbill), roughness: 0.52 },
    worn: mineral(0x54483d, "concrete"),
    light: { rgb: p.glow, emission: p.lampPower, stock: "glass", roughness: 0.32 },
  };
}
/** @param d - Per-build variation stream. @param p - Weathering.
 * @returns Linear lot variation keyed by physical owner, not draw order. */
export function tint(d: Draft, p: Theatre) {
  return (s: Shape) =>
    s.type === "WindowPane"
      ? 0.72 + 0.28 * d.random(s.id + ".film")
      : ["wall", "beam", "brick", "stone", "plaster"].includes(s.finish)
        ? 1 -
          d.random(s.id + ".lot") * 0.35 * p.scatter -
          0.27 * p.wear * d.random(s.id + ".chip") ** 4
        : 1;
}
