import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { trafficSignalState, type SignalPhase } from "../traffic-signal/state";
import { key } from "./frame";
import type { GalleryValues } from "@scenurgy/asset-sdk";

/** Each finish batches one physical substrate. Layer pigment and gloss vary
 * independently; a grey painted wooden picket never silently becomes steel. */
export const street12Stock = {
  wood: "timber",
  metal: "steel",
  trim: "metal",
  stone: "stone",
  joint: "mortar",
  glass: "glass",
  light: "diffuser",
  paint: "coating",
  soil: "loam",
  leaf: "foliage",
  bloom: "petal",
  heart: "pollen",
  lining: "rubber",
} as const;
// New coatings must not change the catalog hashes of earlier editions.
export const stock = {
  ...street12Stock,
  warning: "coating",
  blue: "coating",
  priority: "coating",
  ink: "coating",
  red: "diffuser",
  amber: "diffuser",
  green: "diffuser",
} as const;
/** Additive cast-concrete stock. Old fixture editions still use their original manifest. */
export const currentStock = { ...stock, concrete: "concrete" } as const;
export type Stock = keyof typeof currentStock;
/** Wall thickness is geometric. Only clear glazing transmits a ray. */
export const glassTransmission = 0.76;
/** @param p - Admitted recipe, not UI state.
 * @returns Gallery swatches, using metre-anchored detail to avoid stretching
 * grain across consecutive spans. Finishes are independent of part addressing. */
export function palette(p: GalleryValues) {
  const wear = Number(p.wear),
    polish = Number(p.polish);
  const color = (name: Stock, fallback: number) => Number(p[name] ?? fallback);
  const paint = { roughness: 0.82 - 0.59 * polish, weathering: wear, clearFinish: polish * 0.47 };
  // A generated world carries only the current material, not a running
  // signal controller. Keep cold lenses dark there too. The interactive
  // projection supplies full RGB to the existing per-fixture dimmers.
  const state = trafficSignalState((p.phase ?? "off") as SignalPhase);
  function lens(k: keyof typeof state, fallback: number): GalleryFinish {
    const hot = color(k, fallback);
    const emission = state[k] * Number(p.emission ?? 0);
    const cold = (v: number) => Math.round((v & 255) * 0.22);
    const rgb = emission ? hot : (cold(hot >> 16) << 16) | (cold(hot >> 8) << 8) | cold(hot);
    return { rgb, roughness: 0.22, clearFinish: 0.78, emission };
  }
  const recipe: Record<Stock, GalleryFinish> = {
    warning: { stock: "enamel", ...paint, rgb: color("warning", 0xc11c2d) },
    blue: { stock: "enamel", ...paint, rgb: color("blue", 0x1058ae) },
    priority: { stock: "enamel", ...paint, rgb: color("priority", 0xffc528) },
    ink: { stock: "enamel", ...paint, rgb: color("ink", 0x16191b) },
    red: lens("red", 0xff2d15),
    amber: lens("amber", 0xffb20c),
    green: lens("green", 0x1aff76),
    // A timber mast is sawn along local Y; slats follow their horizontal span.
    wood: {
      stock: p.shaft === "wood" ? "upright" : "timber",
      ...paint,
      rgb: color("wood", 0x975633),
    },
    metal: { stock: "enamel", ...paint, rgb: color("metal", 0x37484e), metallic: 0.55 },
    trim: { stock: "metal", ...paint, rgb: color("trim", 0xcb9844), metallic: 0.77 },
    stone: { stock: "stone", rgb: color("stone", 0xc0af94), roughness: 0.9, weathering: wear },
    joint: { stock: "concrete", rgb: color("joint", 0x796b60), roughness: 0.97, weathering: wear },
    concrete: { stock: "concrete", rgb: color("concrete", 0xa8aaa6), roughness: 0.91, weathering: wear },
    glass: {
      stock: "glass",
      rgb: color("glass", 0x92c7ce),
      roughness: 0.09,
      opacity: 1 - glassTransmission,
    },
    light: { rgb: color("light", 0xffcc83), roughness: 0.26, emission: Number(p.emission ?? 0) },
    paint: { stock: "enamel", ...paint, rgb: color("paint", 0xf1e8dc) },
    soil: { rgb: color("soil", 0x493429), roughness: 0.97 },
    leaf: { rgb: color("leaf", 0x427444), roughness: 0.74 },
    bloom: { rgb: color("bloom", 0xe75d70), roughness: 0.65 },
    heart: { rgb: color("heart", 0xffc044), roughness: 0.81 },
    lining: { stock: "rubber", rgb: color("lining", 0x252931), roughness: 0.92 },
  };
  return Object.fromEntries(
    Object.entries(recipe).map(([name, finish]) => [key("finish." + name), finish]),
  );
}
