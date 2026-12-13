import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { Detail } from "../corridors";

/** Min, max, editor increment, initial value, label and section. Linear measures
 * are finished metres; colour channels use the same packed sRGB8 as the rooms.
 * These are assembly dimensions, not canonical measurements of the Temple. */
const ranges = {
  hallDepth: [36, 46, 1, 40, "Both hall depths (m)", "Courts"],
  hallWidth: [34, 44, 1, 40, "Skylight hall span (m)", "Courts"],
  terrace: [1.8, 2.8, 0.1, 2.4, "Skylight landing rise (m)", "Courts"],
  lights: [2, 6, 1, 4, "Skylights", "Courts"],
  banners: [0, 4, 1, 2, "Hang textile every N bays (0 off)", "Courts"],
  returnLength: [21, 26, 0.5, 22, "Elbow to stair lobby (m)", "Circulation"],
  stairWidth: [4.6, 5.6, 0.1, 5, "Flight width (m)", "Circulation"],
  westRiser: [0.14, 0.18, 0.005, 0.15, "West riser height (m)", "Circulation"],
  eastRiser: [0.15, 0.19, 0.005, 0.17, "East riser height (m)", "Circulation"],
  galleryBays: [5, 7, 1, 6, "Rear gallery bays", "Circulation"],
  wingLength: [23, 29, 0.5, 26, "Wing link length (m)", "Circulation"],
  liftRise: [7, 40, 0.05, 18.9, "Lift travel (m)", "Towers"],
  approachBays: [4, 9, 1, 8, "Flat lift approach bays", "Towers"],
  towerFlights: [5, 8, 1, 7, "Council flights", "Towers"],
  towerSteps: [12, 17, 1, 15, "Council risers per flight", "Towers"],
  towerRise: [0.15, 0.19, 0.005, 0.18, "Council riser (m)", "Towers"],
  delegates: [0, 12, 1, 12, "Council chairs", "Towers"],
  stars: [0, 400, 1, 240, "Star Map projection points", "Towers"],
  readers: [0, 4, 1, 3, "Archive reading stations", "Records"],
  stacks: [1, 3, 1, 2, "Pairs of storage banks", "Records"],
  crystal: [0, 0xffffff, 1, 0x66c8ff, "Archive emission", "Finishes"],
  textile: [0, 0xffffff, 1, 0x244fa9, "Stair runner colour", "Finishes"],
  lamp: [0, 0xffffff, 1, 0xffdfac, "Corridor light", "Finishes"],
  lod: [0, 2, 1, 1, "Detail level", "Inspection"],
} as const;
const toggles = {
  councilStairs: [false, "Historical staircase instead of lift", "Towers"],
  parkUp: [false, "Park car at upper landing", "Towers"],
  cutaway: [false, "Survey · peel structure in preview only", "Inspection"],
  west: [true, "West LAAT/i", "Hangar"],
  east: [true, "East LAAT/i", "Hangar"],
} as const;
export type TempleSettings = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof toggles]: boolean;
};
// New casts use a lift. Imported complete drafts predate that provider
// and must retain their authored flight layout and room coordinates.
export const liftDefaults = { councilStairs: true, parkUp: false, liftRise: 18.9, approachBays: 8 };
function visibility(key: string) {
  if (key.startsWith("tower")) return { visibleWhen: [{ councilStairs: [true] }] };
  if (key === "parkUp" || key === "liftRise" || key === "approachBays")
    return { visibleWhen: [{ councilStairs: [false] }] };
  return {};
}
export const templeFields: readonly GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    ...visibility(key),
    min,
    max,
    step,
    label,
    group,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(toggles).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    ...visibility(key),
    label,
    group,
    kind: "toggle",
  })),
];
const initial = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(toggles).map(([k, v]) => [k, v[0]])),
};
/** Validate before allocating rooms. A riser request is never silently
 * clipped: if the stacked slabs would collide the caller must adjust it. */
export function templeControls(lod: Detail, edits: Partial<TempleSettings> = {}) {
  const c = checkedGalleryValues(
    { fields: templeFields },
    { ...initial, ...edits, lod },
  ) as TempleSettings;
  const bridge = 40 * c.westRiser,
    upper = bridge + 60 * c.eastRiser;
  // Cross-deck ceiling is at 15.4, roof adds 0.32 and the floor above
  // is 0.29 thick. Reserve a small service void above the uppermost finial.
  // Ignore arithmetic noise only, never a physical fraction of a millimetre.
  if (upper < 16.2 - 1e-9) throw RangeError("Overlapping hall slabs: increase east or west risers");
  return {
    ...c,
    lod,
    bridge,
    upper,
    councilRise: c.councilStairs ? c.towerFlights * c.towerSteps * c.towerRise : c.liftRise,
  };
}
