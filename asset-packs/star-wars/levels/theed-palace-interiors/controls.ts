import type { GalleryField, GalleryPreset } from "@scenurgy/asset-sdk";

/** One table drives numeric input admission, inspector limits and sparse
 * overrides. Units are metres or fractions unless indicated. Step 1 marks
 * an integer, not rounding permission on other dimensions. */
export const domains = {
  width: [12, 28, 0.1, 12.8, "Inside width (m)", "Cell"],
  depth: [16, 38, 0.1, 22.4, "Inside length (m)", "Cell"],
  height: [8, 15, 0.1, 10.5, "Wall spring (m)", "Cell"],
  bays: [3, 8, 1, 5, "Bays along wall", "Cell"],
  crown: [0, 4, 0.1, 2.3, "Vault rise (m)", "Vault"],
  ribs: [0, 1, 0.01, 0.84, "Cross-rib relief", "Vault"],
  pierRadius: [0.22, 0.69, 0.01, 0.47, "Free column radius (m)", "Colonnade"],
  lanes: [0, 2, 1, 1, "Free column rows", "Colonnade"],
  columns: [1, 6, 1, 4, "Columns per row", "Colonnade"],
  laneOffset: [0.41, 0.73, 0.01, 0.61, "Dual row spacing / width", "Colonnade"],
  facets: [4, 20, 1, 16, "Shaft sections", "Colonnade"],
  engaged: [0, 1, 0.01, 0.7, "Engaged shaft relief", "Colonnade"],
  sideWindows: [0, 8, 1, 4, "Window bays per side", "Envelope"],
  windowRatio: [0.35, 0.8, 0.01, 0.62, "Window fraction of bay", "Envelope"],
  sill: [0.11, 0.48, 0.01, 0.33, "Sill / height", "Envelope"],
  fanRise: [0, 1, 0.01, 0.23, "Arched head rise", "Envelope"],
  mullions: [1, 9, 1, 5, "Vertical divisions", "Envelope"],
  transoms: [1, 8, 1, 4, "Horizontal divisions", "Envelope"],
  glassOpacity: [0, 0.95, 0.01, 0.56, "Pane opacity · 0 unglazed", "Envelope"],
  sideDoors: [0, 3, 1, 0, "Sealed door bays per side", "Envelope"],
  courses: [0, 16, 1, 0, "Masonry courses", "Envelope"],
  lining: [0, 1, 0.01, 0.88, "Panel lining depth", "Envelope"],
  tileCount: [2, 8, 1, 2, "Tiles across", "Pavement"],
  diamonds: [0, 4, 1, 3, "Nested diamond bands", "Pavement"],
  rings: [0, 6, 1, 0, "Radial bands", "Pavement"],
  sectors: [8, 36, 1, 20, "Medallion sectors", "Pavement"],
  medallion: [0.2, 0.87, 0.01, 0.73, "Medallion / interior", "Pavement"],
  stairRise: [4.9, 6.1, 0.1, 5.1, "Upper floor (m)", "Stairs"],
  steps: [19, 34, 1, 25, "Treads per flight", "Stairs"],
  stairRun: [6.3, 10, 0.1, 8.3, "Flight run (m)", "Stairs"],
  railHeight: [0.62, 1.2, 0.01, 0.92, "Handrail (m)", "Stairs"],
  landingDepth: [3.1, 5, 0.1, 4, "Landing length (m)", "Stairs"],
  portalWidth: [2.5, 5.2, 0.1, 4.2, "Finished width (m)", "Levels"],
  portalHeight: [2.6, 4.2, 0.1, 3.8, "Finished height (m)", "Levels"],
  linkLength: [5, 16, 0.1, 8, "Entry run (m)", "Levels"],
  returnTurn: [-40, 40, 0.5, 0, "Entry bend (°)", "Levels"],
  wallColor: [0, 0xffffff, 1, 0x493f38, "Wall field", "Palette"],
  shaftColor: [0, 0xffffff, 1, 0xb0583d, "Veined stone", "Palette"],
  trimColor: [0, 0xffffff, 1, 0xffe7b5, "Stone edging", "Palette"],
  floorColor: [0, 0xffffff, 1, 0xe0caa6, "Floor slabs", "Palette"],
  inlayColor: [0, 0xffffff, 1, 0x772f2e, "Floor inlay", "Palette"],
  veinStrength: [0, 1, 0.01, 0.51, "Mineral contrast", "Palette"],
  polish: [0, 1, 0.01, 0.54, "Stone polish", "Palette"],
  seed: [0, 65535, 1, 37, "Stone seed", "Palette"],
  chairs: [0, 8, 1, 0, "Council seats", "Fittings"],
  statues: [0, 2, 1, 2, "Sculptures", "Fittings"],
  lod: [0, 2, 1, 0, "LOD · near to far", "Inspection"],
} as const;
export const switches = {
  stairs: [false, "Twin stair and upper landing", "Stairs"],
  upperExit: [true, "Upper landing passage", "Stairs"],
  rearExit: [true, "Lower return passage", "Levels"],
  corridor: [false, "Include entry sweep", "Levels"],
  rearWindow: [false, "End-wall fanlight", "Envelope"],
  throne: [false, "Throne and writing desk", "Fittings"],
  lamps: [true, "Wall sconces", "Fittings"],
  finials: [true, "Stair urns", "Fittings"],
  cutaway: [true, "Hide front and roof", "Inspection"],
} as const;
export type InteriorControls = { readonly [K in keyof typeof domains]: number } & {
  readonly [K in keyof typeof switches]: boolean;
};
export type InteriorLod = 0 | 1 | 2;
export const interiorFields: GalleryField[] = [
  ...Object.entries(domains).map(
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
  ),
  ...Object.entries(switches).map(
    ([key, [, label, group]]): GalleryField => ({ key, kind: "toggle", label, group }),
  ),
];
const defaults = {
  ...Object.fromEntries(Object.entries(domains).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(switches).map(([k, v]) => [k, v[0]])),
} as InteriorControls;
/** @param input - Independent overrides. @returns Accepted geometry or explicit
 * refusal before any allocations. The height budget covers the whole vault. */
export function resolveInterior(input: Partial<InteriorControls> = {}): InteriorControls {
  // Treat absent controls as requests for a compatible starting point.
  // Explicit conflicts still fail; never drop an authored window or column.
  const reserved = input.stairs || input.throne || input.chairs;
  const c = {
    ...defaults,
    ...(reserved ? { lanes: 0, statues: 0 } : {}),
    ...(input.rearWindow || input.throne ? { rearExit: false } : {}),
    sideWindows: Math.min(
      defaults.sideWindows,
      (input.bays ?? defaults.bays) - (input.sideDoors ?? 0),
    ),
    ...input,
  };

  for (const [k, n] of Object.entries(c)) {
    if (Object.hasOwn(domains, k)) {
      const [lo, hi, step] = domains[k as keyof typeof domains];
      if (
        typeof n !== "number" ||
        !Number.isFinite(n) ||
        n < lo ||
        n > hi ||
        (step === 1 && !Number.isInteger(n))
      )
        throw RangeError("Invalid palace dimension: " + k);
    } else if (!Object.hasOwn(switches, k) || typeof n !== "boolean")
      throw RangeError("Invalid palace channel: " + k);
  }
  if (c.sideDoors + c.sideWindows > c.bays)
    throw RangeError("The selected bays cannot share doors and windows");
  if (c.rearWindow && c.rearExit) throw RangeError("Conflicting end-wall apertures");
  if (
    c.stairs &&
    (c.width / 2 - c.portalWidth / 2 < 3.1 ||
      c.lanes ||
      c.throne ||
      c.chairs ||
      c.rearWindow ||
      c.statues ||
      c.depth - c.stairRun - c.landingDepth < 3.4 ||
      c.height - c.stairRise < c.portalHeight + 0.62)
  )
    throw RangeError("Keep both flights, overhead and landings clear");
  if (
    (c.throne && (c.rearExit || c.lanes === 1 || c.depth < 17)) ||
    (c.chairs && (c.lanes === 1 || c.width < 15))
  )
    throw RangeError("Unsuitable council furniture clearance");
  return c;
}
/** @param name - Presentation only. @param description - Editing hint.
 * @param p - Starting controls. No renderer branches on these labels. */
function example(name: string, description: string, p: Partial<InteriorControls>): GalleryPreset {
  return { name, description, values: resolveInterior(p) };
}
export const interiorPresets = [
  example(
    "Federation Spawn",
    "Orange service masonry with a dark gridded floor and bolted doors.",
    {
      width: 12,
      depth: 27,
      height: 11.2,
      bays: 5,
      crown: 0,
      lanes: 0,
      engaged: 0.22,
      sideWindows: 0,
      sideDoors: 2,
      courses: 11,
      lining: 0.04,
      tileCount: 4,
      diamonds: 0,
      rearExit: false,
      wallColor: 0xbf602f,
      shaftColor: 0x894328,
      trimColor: 0xb07646,
      floorColor: 0x443f42,
      inlayColor: 0x9b755e,
      veinStrength: 0.11,
      polish: 0.1,
      statues: 0,
    },
  ),
  example("Northern Hall", "An axial colonnade, high lights and paired geometric pavement.", {}),
  example(
    "Main Foyer",
    "Two flights flank a real lower passage. A separate upper opening serves the landing.",
    {
      width: 17.8,
      depth: 22,
      height: 12.4,
      bays: 4,
      stairs: true,
      lanes: 0,
      statues: 0,
      sideWindows: 4,
      fanRise: 0,
      sill: 0.38,
      engaged: 0.9,
      crown: 2.5,
      tileCount: 3,
      diamonds: 2,
      facets: 8,
    },
  ),
  example("Throne Room", "A fanlight, council seating, grouped piers and radial marble inlay.", {
    width: 19.5,
    depth: 21.5,
    height: 9,
    bays: 4,
    lanes: 2,
    columns: 3,
    laneOffset: 0.68,
    pierRadius: 0.66,
    facets: 8,
    sideWindows: 0,
    sideDoors: 1,
    engaged: 0.98,
    rearExit: false,
    rearWindow: true,
    fanRise: 0.89,
    sill: 0.12,
    diamonds: 0,
    rings: 5,
    sectors: 24,
    chairs: 5,
    throne: true,
    statues: 0,
    tileCount: 4,
    medallion: 0.68,
  }),
] as const;
/** Stable composition keys. Reordering or translating the gallery cannot
 * change a caller's choice of architectural controls. */
export const palaceDefaults = {
  federation: resolveInterior(interiorPresets[0].values),
  northern: resolveInterior(interiorPresets[1].values),
  foyer: resolveInterior(interiorPresets[2].values),
  throne: resolveInterior(interiorPresets[3].values),
} as const;
