import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { liveries, type LaatParameters } from "../../../spacecraft/ships/laat/parameters";

/**
 * Metres unless stated. Width and aisle minima leave room for a real 17 m
 * span, the wall ribs and a clear route even on the smallest casting.
 * There are no style switches: shape, equipment and finishes are orthogonal.
 */
const ranges = {
  width: [54, 92, 0.5, 62, "Bay width (m)", "Structure"],
  depth: [44, 84, 0.5, 53, "Bay length (m)", "Structure"],
  height: [14, 26, 0.5, 16, "Roof height (m)", "Structure"],
  bays: [3, 8, 1, 5, "Wall bays", "Structure"],
  haunch: [0.12, 0.36, 0.01, 0.28, "Brace fraction of height", "Structure"],
  louvers: [3, 36, 1, 22, "Fins per ventilation bank", "Structure"],
  rib: [0.35, 1.1, 0.05, 0.75, "Rib web (m)", "Structure"],
  aisle: [5, 9, 0.25, 7, "Clear aisle (m)", "Deck"],
  pad: [5, 10, 0.25, 8, "Berth roundel radius (m)", "Deck"],
  stripe: [0.1, 1, 0.05, 0.6, "Guide stripe (m)", "Deck"],
  chevrons: [0, 12, 1, 6, "Landing marks per rail", "Deck"],
  crates: [0, 6, 1, 3, "Store piles per flank", "Deck"],
  stack: [1, 3, 1, 2, "Case tiers", "Deck"],
  caseWidth: [1.1, 1.95, 0.05, 1.65, "Case width (m)", "Cargo"],
  caseDepth: [1, 2, 0.05, 1.6, "Case depth (m)", "Cargo"],
  caseHeight: [0.7, 1.6, 0.01, 1.28, "Case height (m)", "Cargo"],
  cap: [0.1, 0.3, 0.01, 0.2, "Lid share", "Cargo"],
  clasps: [1, 6, 1, 2, "Latches per face", "Cargo"],
  inset: [0.35, 0.88, 0.01, 0.76, "Grip panel width fraction", "Cargo"],
  berthShift: [-6, 6, 0.25, 0, "Parking offset along bay (m)", "Parking"],
  doorOpening: [0, 100, 1, 100, "LAAT/i bay open (%)", "Parking"],
  weathering: [0, 100, 1, 55, "Hull wear (%)", "Parking"],
  seed: [0, 65535, 1, 1729, "Provider seed", "Parking"],
  crewOffset: [-8, 8, 0.25, 0, "Entrance lateral position (m)", "Entrance"],
  doorWidth: [2.4, 4, 0.1, 2.4, "Free span (m)", "Entrance"],
  doorHeight: [2.8, 4.2, 0.1, 2.8, "Clear height (m)", "Entrance"],
  opening: [0.42, 0.78, 0.01, 0.6, "Span / wall width", "Flight aperture"],
  rise: [0.68, 0.9, 0.01, 0.79, "Clear rise / height", "Flight aperture"],
  flattening: [0.05, 0.35, 0.01, 0.2, "Sill cut below deck", "Flight aperture"],
  rim: [0.32, 1, 0.02, 0.88, "Reveal band (m)", "Flight aperture"],
  apronDrop: [0, 10, 0.25, 5.5, "Sub-deck fascia (m)", "Flight aperture"],
  catwalk: [3, 12, 0.25, 7.5, "Exterior tongue (m)", "Flight aperture"],
  tongueWidth: [3, 7, 0.25, 5, "Tongue width (m)", "Flight aperture"],
  roundel: [2, 5, 0.1, 3.7, "Threshold roundel radius (m)", "Flight aperture"],
  radius: [0.6, 1.65, 0.05, 1.2, "Pendant radius (m)", "Downlight"],
  drop: [2, 5, 0.1, 4.4, "Pendant drop (m)", "Downlight"],
  studs: [2, 10, 1, 4, "Pilot lamps", "Downlight"],
  spread: [0.1, 0.32, 0.01, 0.16, "Cone widening per metre", "Downlight"],
  mist: [0, 0.22, 0.01, 0.07, "Shaft opacity", "Downlight"],
  pairs: [0, 6, 1, 4, "Pendant pairs", "Lighting"],
  bowl: [3, 6, 0.25, 5.5, "Central bowl radius (m)", "Lighting"],
  wear: [0, 1, 0.05, 0.35, "Panel weathering", "Finish"],
  trim: [0, 1, 0.05, 0.6, "Metal polish", "Finish"],
  gain: [0, 4, 0.05, 1.5, "Emission gain", "Finish"],
  panels: [0, 0xffffff, 1, 0x323b49, "Wall enamel", "Finish"],
  deck: [0, 0xffffff, 1, 0x747f91, "Deck", "Finish"],
  ribTint: [0, 0xffffff, 1, 0x243044, "Frames", "Finish"],
  brass: [0, 0xffffff, 1, 0x907648, "Guide stripe", "Finish"],
  lamp: [0, 0xffffff, 1, 0x93cfff, "Cool light", "Finish"],
  pilot: [0, 0xffffff, 1, 0xffdc9e, "Pilot light", "Finish"],
  lod: [0, 2, 1, 0, "Detail level", "View"],
} as const;
const switches = {
  canisters: [true, "Utility cylinder groups", "Deck"],
  west: [true, "West LAAT/i", "Parking"],
  east: [true, "East LAAT/i", "Parking"],
  runningLights: [true, "LAAT/i running lights", "Parking"],
  service: [true, "Auxiliary hatch", "Entrance"],
  doorClosed: [true, "Seal auxiliary hatch", "Entrance"],
  cutaway: [false, "Lift roof and starboard wall for inspection", "View"],
} as const;
export type Detail = 0 | 1 | 2;
export type Controls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof switches]: boolean;
} & { readonly livery: LaatParameters["livery"] };
export type Edits = Partial<Controls>;
export const fields: readonly GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    min,
    max,
    step,
    label,
    group,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(switches).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    label,
    group,
    kind: "toggle",
  })),
  {
    key: "livery",
    kind: "select",
    label: "LAAT/i enamel",
    group: "Parking",
    options: liveries.map((value) => ({ value, label: value })),
  },
];
const defaults = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(switches).map(([k, v]) => [k, v[0]])),
  livery: "crimson",
};
/** One checked set of low-level edits is shared by the planner and cards. */
export const controls = (edits: Edits = {}) =>
  checkedGalleryValues({ fields }, { ...defaults, ...edits }) as Controls;
