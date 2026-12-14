import { checkedGalleryValues, type GalleryField, type GalleryPreset } from "@scenurgy/asset-sdk";
import type { Detail } from "../transfer-corridors";

/** [minimum, maximum, grid increment, reference, caption, group]. All
 * horizontal measurements are along the walking centreline, not the wall.
 * The reference establishes silhouette and ordering, not canonical metres.
 * Bounds keep all paired elbows on opposite sides of the transfer junction,
 * even with a large transverse offset, leaving room for the last straight. */
const measures = {
  beamPairs: [1, 4, 1, 1, "Cross-beam pairs", "Hangar"],
  foreApproach: [3.5, 16, 0.1, 10, "Forward approaches (m)", "Hangar loops"],
  aftApproach: [3.5, 16, 0.1, 5.6, "Aft approaches (m)", "Hangar loops"],
  foreRadius: [5, 11, 0.1, 6.8, "Forward bend radius (m)", "Hangar loops"],
  aftRadius: [5, 11, 0.1, 7.4, "Aft bend radius (m)", "Hangar loops"],
  foreOffset: [-3, 3, 0.1, 0, "Forward junction X (m)", "Hangar loops"],
  aftOffset: [-3, 3, 0.1, 0, "Aft junction X (m)", "Hangar loops"],
  crewWidth: [3.6, 6, 0.1, 5.2, "Hangar route width (m)", "Hangar loops"],
  crewHeight: [3, 4.5, 0.1, 4, "Hangar route height (m)", "Hangar loops"],
  bridgeLink: [3.5, 18, 0.1, 6, "Link to capsule gallery (m)", "Command"],
  podPairs: [1, 6, 1, 4, "Capsule pairs", "Command"],
  hatchOpening: [0, 1, 0.05, 0, "Capsule opening", "Command"],
  shaftLink: [4, 24, 0.1, 9.4, "Lower lift approach (m)", "Tower"],
  deckRise: [28, 96, 0.1, 52, "Landing separation (m)", "Tower"],
  wells: [1, 3, 1, 2, "Parallel wells", "Tower"],
  dockedLevel: [1, 2, 1, 1, "Occupied landing", "Tower"],
  upperLink: [3.5, 18, 0.1, 7.2, "Upper transfer (m)", "Tower"],
  portalX: [-2.5, 2.5, 0.05, 0, "Offset in quarters (m)", "Tower"],
  pitch: [3.3, 5, 0.1, 4.2, "Transfer panel pitch (m)", "Lining"],
  wear: [0, 1, 0.01, 0.34, "Transfer wear", "Lining"],
  light: [0, 0xffffff, 1, 0xbfe5ff, "Transfer lights", "Lining"],
} as const;
const flags = {
  cutaway: [true, "Open inspection view", "View"],
  parked: [true, "Parked vehicles", "Hangar"],
  equipment: [true, "Mounted equipment", "Hangar"],
  equipmentMotion: [false, "Animate service equipment", "Hangar"],
  flightClosed: [false, "Close flight shutter", "Hangar"],
  dockedOpen: [true, "Open docked car", "Tower"],
} as const;
export type ShipLayoutControls = { readonly [K in keyof typeof measures]: number } & {
  readonly [K in keyof typeof flags]: boolean;
};
export const shipLayoutFields: readonly GalleryField[] = [
  { key: "lod", kind: "range", min: 0, max: 2, step: 1, label: "Detail level", group: "View" },
  ...Object.entries(flags).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    kind: "toggle",
    label,
    group,
  })),
  ...Object.entries(measures).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
];
export const shipLayoutDefaults = {
  ...Object.fromEntries(Object.entries(measures).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, v[0]])),
} as ShipLayoutControls;

/** @param lod - Exactly one requested representation. @param edits - Sparse
 * director input. Reject unknown or non-grid values before allocating rooms. */
export function readShipControls(lod: Detail, edits: Partial<ShipLayoutControls>) {
  if (Object.hasOwn(edits, "lod")) throw RangeError("Choose ship detail once");
  return checkedGalleryValues(
    { fields: shipLayoutFields },
    { ...shipLayoutDefaults, ...edits, lod },
  ) as ShipLayoutControls & { readonly lod: Detail };
}
/** @returns Editable input, not a style or topology selector in disguise. */
function preset(
  name: string,
  description: string,
  lod: Detail,
  edits: Partial<ShipLayoutControls>,
): GalleryPreset {
  return { name, description, values: readShipControls(lod, edits) };
}
export const shipLayoutPresets = [
  preset(
    "Bridge to observation tower",
    "Paired crew routes and a two-well lift beside the main flight deck.",
    1,
    {},
  ),
  preset(
    "Long ascent",
    "Offset intersections, warm service lighting, raised car and open capsule collars.",
    2,
    {
      foreApproach: 7.6,
      aftApproach: 11,
      foreRadius: 9,
      aftRadius: 5.8,
      foreOffset: 2.7,
      aftOffset: -2,
      crewWidth: 4.1,
      deckRise: 74,
      wells: 1,
      dockedLevel: 2,
      portalX: 1.85,
      hatchOpening: 1,
      light: 0xffc485,
      wear: 0.79,
      flightClosed: true,
    },
  ),
  preset(
    "Intact inspection",
    "Uncut envelopes and a clear flight deck for checking the outer route.",
    2,
    {
      cutaway: false,
      parked: false,
      equipment: false,
      podPairs: 2,
      deckRise: 36,
      flightClosed: true,
      upperLink: 12,
    },
  ),
] as const;
