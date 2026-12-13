import { checkedGalleryValues, type GalleryField, type GalleryPreset } from "@scenurgy/asset-sdk";
import { decodeStrictJson } from "@scenurgy/contracts";
import { baseFinish, type Finish } from "@scenurgy/levels-pack";

/** Public link declaration. Both ports are named, never selected by nearest
 * neighbour. An omitted arc length or turn is a search variable. A supplied
 * value, including zero turn, is a hard constraint. Angles in the file are
 * signed degrees, measured from +X toward +Z. */
export interface PalaceLink {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly run?: number;
  readonly turn?: number;
}
/** The default route uses the two openings on opposite storeys independently.
 * The lower walk turns one way under the landing; the upper walk goes the
 * other way. The approach lands on the actual off-centre hangar entrance. */
export const palaceLinks: readonly PalaceLink[] = [
  { id: "apron", from: "foyer.entry", to: "hangar.approach", run: 30, turn: 0 },
  { id: "state", from: "foyer.upper", to: "throne.entry", run: 36, turn: 90 },
  { id: "arcade", from: "foyer.return", to: "northern.entry", run: 34, turn: -90 },
  { id: "service", from: "northern.return", to: "core.entry", run: 23, turn: 0 },
  { id: "works", from: "core.exit", to: "federation.entry", run: 32, turn: 90 },
];
/** A different graph, not a differently tinted preview. The Power Core has
 * a sealed return while the state walk reaches the throne via Northern Hall. */
export const upperProcession: readonly PalaceLink[] = [
  { id: "docks", from: "hangar.approach", to: "foyer.entry", run: 27, turn: 0 },
  { id: "state", from: "foyer.upper", to: "northern.entry", run: 33, turn: -90 },
  { id: "council", from: "northern.return", to: "throne.entry", run: 28, turn: 45 },
  { id: "stores", from: "foyer.return", to: "federation.entry", run: 36, turn: 90 },
  { id: "service", from: "federation.return", to: "core.exit", run: 32, turn: -45 },
];
/** [minimum, maximum, editor increment, default, label, inspector section].
 * The aperture intersection is the common domain of all participating packs.
 * The controls scale runs only; no transform scales rooms or their children. */
const domains = {
  seed: [0, 65535, 1, 327, "Variation seed", "Plan"],
  heading: [-180, 180, 1, 0, "Foyer heading (°)", "Plan"],
  runScale: [0.75, 1.5, 0.05, 1, "Passage length scale", "Plan"],
  width: [3, 5.2, 0.1, 4.2, "Clear aperture width (m)", "Plan"],
  height: [3, 4.2, 0.1, 3.8, "Clear aperture height (m)", "Plan"],
  coreWidth: [2.6, 5.4, 0.1, 4.2, "Power core door width (m)", "Plan"],
  hangarWidth: [2.6, 6, 0.1, 4.2, "Hangar door width (m)", "Plan"],
  portalX: [-12, 12, 0.25, 9, "Hangar entrance offset (m)", "Plan"],
  landing: [4.9, 6.1, 0.1, 5.1, "Upper landing (m)", "Plan"],
  pairs: [0, 4, 1, 3, "Pairs of N-1 craft", "Rooms"],
  council: [0, 8, 1, 5, "Council seats", "Rooms"],
  beamColor: [0, 0xffffff, 1, 0xec78be, "Light columns", "Rooms"],
  stone: [0, 0xffffff, 1, 0xc79971, "Stone", "Palace walks"],
  vein: [0, 1, 0.01, 0.51, "Marble veining", "Palace walks"],
  polish: [0, 1, 0.01, 0.54, "Marble polish", "Palace walks"],
  revetment: [0, 1, 0.05, 0.25, "Dado height / wall", "Palace walks"],
  floor: [0, 0xffffff, 1, 0xe0caa6, "Paving", "Palace walks"],
  bronze: [0, 0xffffff, 1, 0x916134, "Bronze", "Palace walks"],
  inlay: [0, 0xffffff, 1, 0x772f2e, "Inlay", "Palace walks"],
  lamp: [0, 0xffffff, 1, 0xffebb4, "Lanterns", "Palace walks"],
  bay: [2.5, 5, 0.1, 4, "Bay spacing (m)", "Palace walks"],
  recess: [0, 2, 1, 1, "Recess rows", "Palace walks"],
  archRise: [0.1, 0.9, 0.05, 0.55, "Niche arch rise", "Palace walks"],
  tilePitch: [0.75, 2.5, 0.05, 1.15, "Paving pitch (m)", "Palace walks"],
  windows: [0, 1, 0.05, 0.6, "Glazed bay density", "Palace walks"],
  tint: [0, 0xffffff, 1, 0x9fcada, "Glass tint", "Palace walks"],
  glass: [0.15, 0.95, 0.05, 0.5, "Pane opacity", "Palace walks"],
  lights: [0, 3, 1, 2, "Lights per bay", "Palace walks"],
  lod: [0, 2, 1, 1, "Assembly LOD", "Inspection"],
} as const;
const toggles = {
  mirror: [false, "Reverse passage bends", "Plan"],
  royal: [true, "Berthed royal starship", "Rooms"],
  bronzeCraft: [true, "Bronze N-1 finish", "Rooms"],
  consoles: [true, "Power core consoles", "Rooms"],
  cutaway: [true, "Survey cutaway", "Inspection"],
} as const;
export type PalaceControls = { readonly [K in keyof typeof domains]: number } & {
  readonly [K in keyof typeof toggles]: boolean;
} & { readonly routes: string };
export type PalaceLod = 0 | 1 | 2;
const inputBudget = {
  maxBytes: 8192,
  maxDepth: 4,
  maxNodes: 200,
  maxArrayItems: 10,
  maxObjectFields: 5,
};
export const palaceFields: GalleryField[] = [
  {
    key: "routes",
    label: "Room connections",
    group: "Plan",
    kind: "json",
    maxBytes: inputBudget.maxBytes,
    help: "Array of {id,from,to,run?,turn?}. Name endpoints as room.socket. Run is in metres and turn in degrees.",
  },
  ...Object.entries(domains).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    kind: "range",
    key,
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(toggles).map<GalleryField>(([key, [, label, group]]) => ({
    kind: "toggle",
    key,
    label,
    group,
  })),
];
const defaults = {
  routes: JSON.stringify(palaceLinks, null, 2),
  ...Object.fromEntries(Object.entries(domains).map(([k, d]) => [k, d[3]])),
  ...Object.fromEntries(Object.entries(toggles).map(([k, d]) => [k, d[0]])),
};
/** @param input - A sparse assignment or full editor snapshot.
 * @returns Valid, complete data; programmatic builds default to a full shell. */
export function admitPalace(input: Partial<PalaceControls> = {}): PalaceControls {
  return checkedGalleryValues(
    { fields: palaceFields },
    { ...defaults, cutaway: false, ...input },
  ) as PalaceControls;
}
/** @param c - Bounded JSON, including sparse optional angles.
 * @returns Stable edge order. Reject duplicated IDs and typos before search
 * rather than interpreting an unknown constraint as permission to guess. */
export function connections(c: PalaceControls): PalaceLink[] {
  const raw: unknown = decodeStrictJson(c.routes, inputBudget);
  if (!Array.isArray(raw) || raw.length < 1) throw RangeError("Missing palace routes");
  const ids = new Set<string>();
  const links: PalaceLink[] = [];
  for (const entry of raw as unknown[]) {
    if (
      typeof entry !== "object" ||
      !entry ||
      Array.isArray(entry) ||
      Object.keys(entry).some((k) => !["id", "from", "to", "run", "turn"].includes(k))
    )
      throw RangeError("Invalid palace edge");
    const { id, from, to, run, turn } = entry as Record<string, unknown>;
    if (
      typeof id !== "string" ||
      !/^[a-z][a-z0-9-]{0,19}$/u.test(id) ||
      ids.has(id) ||
      typeof from !== "string" ||
      typeof to !== "string" ||
      from === to
    )
      throw RangeError("Invalid or duplicate link address");
    if (
      run !== undefined &&
      (typeof run !== "number" || !Number.isFinite(run) || run < 8 || run > 56)
    )
      throw RangeError("Corridor run must be 8–56 m");
    if (
      turn !== undefined &&
      (typeof turn !== "number" || !Number.isFinite(turn) || Math.abs(turn) > 135)
    )
      throw RangeError("Passage bend must be within ±135 degrees");
    ids.add(id);
    links.push({
      id,
      from,
      to,
      ...(run === undefined ? {} : { run }),
      ...(turn === undefined ? {} : { turn }),
    });
  }
  return links.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
/** @param c - Shared lining channels. @returns A native Levels finish with
 * checked glazed openings and no service machinery crossing a palace walk. */
export function galleryFinish(c: PalaceControls): Finish {
  return {
    ...baseFinish,
    wall: c.stone,
    deck: c.floor,
    rib: c.bronze,
    light: c.lamp,
    accent: c.inlay,
    wainscot: c.inlay,
    basalt: c.bronze,
    calcite: c.floor,
    roughness: 0.36,
    metal: 0.1,
    windows: 0,
    passageWindows: c.windows,
    glass: c.glass,
    glassTint: c.tint,
    unglazed: 0,
    windowSill: 0.26,
    windowHead: 0.83,
    windowSpan: 0.57,
    mullions: 2,
    transoms: 1,
    ribs: 0.66,
    trim: 0.115,
    lamps: c.lights,
    pipes: 0,
    overhead: 0,
    panels: 0,
    grille: 0,
    stripes: 0,
    portalLight: 0,
    edgeTrim: 0,
    deckJoints: 0,
    guidance: 0,
    abandonment: 0,
    damage: 0,
    bay: c.bay,
    recessRows: c.recess,
    archRise: c.archRise,
    archPoint: 0.18,
    plinth: 0.09,
    pinstripe: 0.05,
    dado: c.revetment,
    courses: 1,
    blockLength: 3.8,
    mortar: 0.009,
    strata: 0.02,
    stone: 0.17,
    tilePitch: c.tilePitch,
    contrastingTiles: 0.67,
  };
}
/** @param name - Label. @param description - Tour note. @param patch -
 * Independent edits. No branch of the solver receives an example name. */
function preset(
  name: string,
  description: string,
  patch: Partial<PalaceControls> = {},
): GalleryPreset {
  return { name, description, values: admitPalace({ cutaway: true, ...patch }) };
}
export const palacePresets = [
  preset(
    "Theed · Royal Palace",
    "Hangar and two levels of state rooms connected to a deep power core.",
  ),
  preset(
    "Upper procession",
    "The Northern Hall precedes the throne; the lower service gallery leads through the Federation Wing.",
    {
      routes: JSON.stringify(upperProcession, null, 2),
      coreWidth: 3.2,
      hangarWidth: 5.1,
      width: 4.5,
      runScale: 1.1,
      landing: 5.5,
      windows: 0.8,
      bronzeCraft: false,
      heading: -18,
      seed: 714,
    },
  ),
  preset("Evening audience", "Intact corridors, warm marble, tinted windows and four escorts.", {
    pairs: 2,
    bronzeCraft: false,
    cutaway: false,
    council: 6,
    mirror: true,
    glass: 0.65,
    stone: 0xbe9078,
    floor: 0xbfa385,
    bronze: 0x694f3a,
    inlay: 0x553327,
    tint: 0x796c9c,
    beamColor: 0xb091ed,
    windows: 0.6,
    lights: 3,
    seed: 292,
  }),
];
