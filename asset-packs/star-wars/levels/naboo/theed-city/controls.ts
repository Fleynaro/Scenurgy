import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";

/** [min, max, increment, default, inspector name, panel]. All solids are in
 * metres. -1 on a route choice asks the seed, zero is an explicit decision. */
export const domains = {
  seed: [0, 65535, 1, 711, "Layout seed", "Route"],
  turn: [-2, 1, 1, 1, "Gate turn · −2 auto, −1 left, 0 straight, 1 right", "Route"],
  ascentFirst: [-1, 1, 1, 0, "Steps before gallery · −1 auto", "Route"],
  spur: [-1, 1, 1, 1, "Side overlook · −1 auto", "Route"],
  harbor: [0, 1, 1, 1, "Canal and embankments", "Waterfront"],
  district: [0, 24, 1, 17, "Outer skyline blocks", "Waterfront"],
  width: [3, 5.4, 0.1, 4.2, "Passage width (m)", "Passage"],
  head: [2.9, 4.5, 0.1, 3.7, "Clear headroom (m)", "Passage"],
  square: [19, 28, 0.5, 23, "Terrace width (m)", "Court"],
  run: [14, 23, 0.5, 18, "Terrace depth (m)", "Court"],
  bridge: [5, 12, 0.5, 7, "Bridge length (m)", "Viaduct"],
  balusters: [0.38, 0.85, 0.01, 0.48, "Spindle pitch (m)", "Viaduct"],
  drop: [0.6, 2, 0.1, 1.2, "Canal drop (m)", "Viaduct"],
  rise: [1.6, 3.8, 0.1, 2.6, "Upper square height (m)", "Steps"],
  tread: [0.3, 0.52, 0.01, 0.39, "Step depth (m)", "Steps"],
  riser: [0.13, 0.19, 0.01, 0.16, "Maximum riser (m)", "Steps"],
  open: [0, 1, 0.01, 1, "Paired gates · initial opening", "Gate"],
  coffers: [1, 6, 1, 3, "Recesses per door", "Gate"],
  bays: [2, 6, 1, 4, "Gallery bays", "Loggia"],
  pitch: [3.5, 5.5, 0.1, 4.3, "Column pitch (m)", "Loggia"],
  shaft: [0.23, 0.39, 0.01, 0.29, "Shaft radius (m)", "Arcade"],
  arch: [0.45, 1, 0.01, 0.88, "Arch rise / radius", "Arcade"],
  ring: [0.14, 0.35, 0.01, 0.24, "Voussoir depth (m)", "Arcade"],
  glaze: [0, 1, 0.05, 0.5, "Glazed side bays", "Loggia"],
  tiers: [2, 5, 1, 3, "Palazzo floors", "Roofline"],
  drum: [2, 3.4, 0.1, 2.7, "Cupola radius (m)", "Roofline"],
  crown: [0.5, 1.45, 0.05, 0.95, "Dome height / radius", "Roofline"],
  lantern: [0, 1, 1, 1, "Roof lantern", "Roofline"],
  trees: [0, 5, 1, 3, "Cypresses per bed", "Gardens"],
  growth: [0.55, 1.3, 0.05, 1, "Cypress stature", "Gardens"],
  falls: [1, 4, 1, 3, "Water weirs", "Cascade"],
  jet: [0.38, 0.9, 0.01, 0.77, "Curtain width / spillway", "Cascade"],
  stone: [0, 0xffffff, 1, 0xdeb885, "Coursed stone", "Palette"],
  trim: [0, 0xffffff, 1, 0xffe7ba, "Carved limestone", "Palette"],
  roof: [0, 0xffffff, 1, 0x568b7b, "Oxidised copper", "Palette"],
  tile: [0, 0xffffff, 1, 0x94513b, "Marble border", "Palette"],
  banner: [0, 0xffffff, 1, 0x792b31, "Standard cloth", "Palette"],
  pool: [0, 0xffffff, 1, 0x399795, "Canal colour", "Palette"],
  patina: [0, 1, 0.01, 0.64, "Mineral grain", "Palette"],
  polish: [0, 1, 0.01, 0.42, "Marble polish", "Palette"],
  lamps: [0, 1, 0.05, 0.65, "Lantern output", "Light"],
  phase: [0, 1, 0.01, 0.22, "Sky · day to night", "Light"],
  lod: [0, 2, 1, 0, "LOD · near to far", "Inspection"],
} as const;
export type TheedControls = { readonly [K in keyof typeof domains]: number };
export const fields = Object.entries(domains).map(
  ([key, [min, max, step, , label, group]]): GalleryField => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  }),
);
export const defaults = Object.fromEntries(
  Object.entries(domains).map(([k, a]) => [k, a[3]]),
) as TheedControls;
/** Numeric admission is shared by Models and direct consumers, including
 * the parameter lattice. No special treatment of named demonstrations. */
export function resolveTheed(input: Partial<TheedControls> = {}): TheedControls {
  return checkedGalleryValues({ fields }, { ...defaults, ...input }) as TheedControls;
}
/** Keep independent streams for decisions, so a new flower or a new LOD
 * cannot consume a random sample meant for the next gate. */
export function variation(seed: number, channel: number) {
  let h = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(channel + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
