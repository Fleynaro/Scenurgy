import { vehicleFinishes } from "../fabrication/finishes";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { key, type ShipParameters } from "./parameters";

/** Stock is a physical property. Neither a different paint nor a seed
 * may turn a solid panel into a window. The five shell roles inherit the
 * selected stock. A polished deadlight on a solid hull is a dark insert,
 * not a fictitious hole or a transparent way to see into the bilge. */
export const substance = {
  hull: "steel",
  bottom: "steel",
  stripe: "steel",
  band: "steel",
  house: "steel",
  roof: "alloy",
  deck: "teak",
  liner: "composite",
  trim: "brass",
  glass: "glass",
  deadlight: "enamel",
  spar: "alloy",
  sail: "canvas",
  rope: "hemp",
  rail: "alloy",
  stack: "steel",
  dark: "steel",
  rubber: "rubber",
  load: "steel",
  accent: "steel",
  neutral: "steel",
  red: "glass",
  green: "glass",
  white: "glass",
} as const;
export type Paint = keyof typeof substance;
/** @param role - Surface finish key. @returns Gallery-independent material pin. */
export const finishID = (role: Paint) => key("finish-" + role);
/** @param p - Stock selection. @param role - Material boundary.
 * @returns Actual solid, including timber trim and spars on wooden ships. */
export function stock(p: ShipParameters, role: Paint) {
  if (["hull", "bottom", "stripe", "band", "house"].includes(role)) return p.stock;
  if ((role === "rail" && p.rail === "timber") || (role === "spar" && p.stock === "oak"))
    return "oak";
  return substance[role];
}
/** @param p - Complete recipe. @returns Gallery PBR bindings. No renderer or texture
 * allocation in a provider. Opaque topcoat keeps substrate metalness low; only
 * fittings are bare metal. Weathering is sampled in metres, not in hull lengths. */
export function palette(p: ShipParameters) {
  const gloss = p.gloss / 100;
  const coat = (rgb: number, roughness = 0.8 - gloss * 0.55, metallic = 0.04): GalleryFinish => ({
    rgb,
    roughness,
    metallic,
    weathering: p.weathering / 100,
    weatheringScale: p.grain / 100,
    clearFinish: gloss * 0.7,
  });
  const roles: Record<Paint, GalleryFinish> = {
    hull: coat(p.hullPaint),
    bottom: coat(p.bottomPaint, 0.7),
    stripe: coat(p.stripePaint),
    band: coat(p.bandPaint),
    house: coat(p.housePaint),
    roof: coat(p.roofPaint, 0.52),
    deck: coat(p.deckPaint, 0.76, 0),
    liner: coat(p.liningPaint, 0.7, 0),
    trim: coat(p.trimPaint, 0.29, 0.53),
    glass: { rgb: p.glassPaint, roughness: 0.12, opacity: p.shade / 100, clearFinish: 0.96 },
    deadlight: coat(p.glassPaint, 0.17, 0.08),
    spar: coat(p.mastPaint, 0.42),
    sail: { rgb: p.clothPaint, roughness: 0.89 },
    rope: { rgb: 0x47392a, roughness: 0.86 },
    rail: coat(p.railPaint, 0.32),
    stack: coat(p.stackPaint, 0.58),
    dark: coat(0x20242a, 0.58),
    rubber: { rgb: 0x181719, roughness: 0.9 },
    load: coat(p.cargoPaint, 0.65),
    accent: coat(p.cargoAccent, 0.52),
    neutral: coat(0xced2cb, 0.64),
    red: { rgb: 0xfe311b, roughness: 0.2, emission: 1.05 },
    green: { rgb: 0x0ddd97, roughness: 0.2, emission: 1.05 },
    white: { rgb: 0xfef9c4, roughness: 0.2, emission: 1.05 },
  };
  return vehicleFinishes<Paint>(finishID, roles, (role) => stock(p, role), {
    roof: "enamel",
    spar: stock(p, "spar") === "oak" ? "upright" : "metal",
  });
}
