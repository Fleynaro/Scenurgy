import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";

/**
 * [min, max, step, default, label, group]. All pitches are in finished metres,
 * not relative to a particular character mesh. The small minimum pitch still
 * leaves 0.70 m either side of the 2.40 m branch for its dressed jambs.
 */
const ranges = {
  width: [4.6, 13, 0.1, 6, "Interior width (m)", "Envelope"],
  height: [3.8, 11, 0.1, 5.2, "Floor to vault (m)", "Envelope"],
  bays: [2, 9, 1, 4, "Level landings", "Envelope"],
  pitch: [3.8, 6.5, 0.1, 4, "Landing length (m)", "Envelope"],
  steps: [0, 18, 1, 0, "Risers per flight", "Grade"],
  riser: [0.1, 0.19, 0.005, 0.15, "Step rise (m)", "Grade"],
  tread: [0.26, 0.48, 0.01, 0.32, "Step run (m)", "Grade"],
  rail: [0, 0.95, 0.05, 0, "Stair parapet (m)", "Grade"],
  window: [0, 0.68, 0.01, 0, "Glazed fraction of bay", "Windows"],
  glassOpacity: [0.08, 0.95, 0.01, 0.52, "Glazing opacity", "Windows"],
  spring: [0.15, 1, 0.05, 0.95, "Arch rounding", "Windows"],
  pillar: [0.16, 0.36, 0.01, 0.28, "Shaft radius (m)", "Piers"],
  flutes: [0, 14, 1, 0, "Vertical flutes", "Piers"],
  crown: [0, 1, 0.05, 0.4, "Knee brace reach", "Piers"],
  pedestal: [0.35, 1.6, 0.05, 0.85, "Plinth height (m)", "Piers"],
  reveal: [0, 1, 0.05, 0.85, "Round-headed pier niche", "Piers"],
  girths: [0, 5, 1, 0, "Wall friezes", "Stonework"],
  plaque: [0, 1, 0.05, 0.65, "Relief medallion diameter (m)", "Stonework"],
  ribs: [0, 14, 1, 0, "Ceiling slats per bay", "Vault"],
  stars: [0, 12, 1, 0, "Coffer rosettes across", "Vault"],
  carpet: [0, 0.88, 0.01, 0, "Carpet width fraction", "Paving"],
  band: [0, 1, 0.05, 0, "Inlaid carpet motif", "Paving"],
  roundel: [0, 1, 0.05, 0, "Border rosette diameter", "Paving"],
  lampHeight: [1.45, 2.5, 0.05, 1.85, "Light centre (m)", "Lighting"],
  lampSize: [0.08, 0.23, 0.01, 0.14, "Bowl radius (m)", "Lighting"],
  tube: [0.12, 0.85, 0.01, 0.42, "Luminous cylinder (m)", "Lighting"],
  gain: [0, 3, 0.05, 1.35, "Emitter gain", "Lighting"],
  // Saved Models drafts require exactly one validated value per field.
  // Keep the old domain for import, but never expose it or consume it.
  wash: [0, 1, 0.01, 0, "Legacy contrast (ignored)", "Compatibility"],
  wall: [0, 0xffffff, 1, 0x978678, "Wall", "Tint"],
  shaft: [0, 0xffffff, 1, 0xb7a899, "Shaft", "Tint"],
  rim: [0, 0xffffff, 1, 0xd0bb9b, "Dressed trim", "Tint"],
  metal: [0, 0xffffff, 1, 0x665038, "Bronze", "Tint"],
  paving: [0, 0xffffff, 1, 0x6c6566, "Floor", "Tint"],
  rug: [0, 0xffffff, 1, 0x8d5c45, "Carpet", "Tint"],
  ceiling: [0, 0xffffff, 1, 0x81715c, "Soffit", "Tint"],
  glass: [0, 0xffffff, 1, 0x355776, "Glass", "Tint"],
  light: [0, 0xffffff, 1, 0xffdfac, "Diffuser", "Tint"],
  polish: [0, 1, 0.01, 0.47, "Stone polish", "Finish"],
  grain: [0, 1, 0.01, 0.42, "Mineral grain", "Finish"],
  seed: [0, 65535, 1, 177, "Grain seed", "Finish"],
  lod: [0, 2, 1, 0, "Detail level", "View"],
} as const;
/** Switches do not choose a theme. In particular branch and door are
 * different instructions: a closed leaf never creates a passage contract. */
const switches = {
  repeated: [false, "Stairs between all bays", "Grade"],
  carpetStairs: [true, "Carry carpet up steps", "Paving"],
  left: [false, "First bay: −X outlet", "Passages"],
  right: [false, "First bay: +X outlet", "Passages"],
  sideDoor: [false, "Recessed side door", "Passages"],
  endDoor: [false, "Close far outlet", "Passages"],
  blindEnd: [false, "Solid dressed end wall", "Passages"],
  paired: [false, "Two lamps per panel", "Lighting"],
  cutaway: [false, "Remove roof and east wall in preview", "View"],
} as const;
export type Detail = 0 | 1 | 2;
export type CorridorControls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof switches]: boolean;
};
export type Edits = Partial<CorridorControls>;
export const corridorFields: readonly GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(key === "wash" ? { visibleWhen: [] } : {}),
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(switches).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    label,
    group,
    kind: "toggle",
  })),
];
const initial = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(switches).map(([k, v]) => [k, v[0]])),
};
/** @param edits - Sparse programmatic overrides. @returns A complete
 * checked snapshot. Reject rather than rounding a submitted measurement. */
export function corridorControls(edits: Edits = {}): CorridorControls {
  return checkedGalleryValues(
    { fields: corridorFields },
    { ...initial, ...edits },
  ) as CorridorControls;
}
