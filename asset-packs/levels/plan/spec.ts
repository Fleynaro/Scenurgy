import { decodeStrictJson, freezeData } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";

/** The same scalar vocabulary drives Gallery controls and partial World
 * overrides. Each row is [minimum, maximum, suggested step, default, label].
 * Steps guide the UI; nonintegral dimensions are never rounded on input.
 * Packed 24-bit colours map directly to editor colour pickers. */
const originalDomains = {
  wall: [0, 0xffffff, 1, 0x536373, "Shell paint"],
  deck: [0, 0xffffff, 1, 0x303946, "Deck paint"],
  rib: [0, 0xffffff, 1, 0x243040, "Ribs & joints"],
  pipe: [0, 0xffffff, 1, 0xbd572a, "Service pipes"],
  light: [0, 0xffffff, 1, 0x75e4ff, "Guide lights"],
  accent: [0, 0xffffff, 1, 0xf2a332, "Markings"],
  leaves: [0, 0xffffff, 1, 0x628746, "Foliage"],
  metal: [0, 1, 0.01, 0.48, "Metallic response"],
  roughness: [0, 1, 0.01, 0.46, "Roughness"],
  bay: [1.4, 5, 0.1, 2.4, "Panel pitch (m)"],
  trim: [0.025, 0.18, 0.005, 0.095, "Frame thickness (m)"],
  ribs: [0, 1, 0.01, 0.92, "Rib projection"],
  panels: [0, 1, 0.01, 0.9, "Inset panel coverage"],
  pipes: [0, 6, 1, 2, "Pipes on each wall"],
  overhead: [0, 6, 1, 1, "Ceiling conduits"],
  radius: [0.018, 0.085, 0.001, 0.05, "Pipe radius (m)"],
  lamps: [0, 6, 1, 2, "Lamps per bay"],
  lightWidth: [0.035, 0.8, 0.005, 0.16, "Lamp width fraction"],
  glow: [0, 3, 0.05, 1.35, "Emission"],
  guidance: [0, 1, 0.01, 0.8, "Edge guidance"],
  grille: [0, 1, 0.01, 0.55, "Vent frequency"],
  stripes: [0, 1, 0.01, 0.72, "Hazard marking density"],
  windows: [0, 1, 0.01, 0.32, "Window coverage"],
  glass: [0, 1, 0.01, 0.25, "Pane opacity"],
  abandonment: [0, 1, 0.01, 0.06, "Abandonment"],
  damage: [0, 1, 0.01, 0.02, "Broken fittings"],
  overgrowth: [0, 1, 0.01, 0, "Vegetation coverage"],
  density: [0, 1, 0.01, 0.65, "Leaves per vine"],
  vineLength: [0.15, 3, 0.05, 1.3, "Vine length (m)"],
  stone: [0, 1, 0.01, 0, "Masonry relief"],
  rings: [0, 5, 1, 2, "Ceiling rings"],
  button: [0, 0xffffff, 1, 0x46feb1, "Button colour"],
} as const;
/** Additive neutral inputs. A v1 settings file keeps the same surface
 * revision: absent values select its exact earlier geometric boundary.
 * Keep the head and sill ranges disjoint so a Director cannot request
 * a negative opening even before a concrete room is selected. */
export const apertureDomains = {
  passageWindows: [0, 1, 0.01, 0, "Glazed passage bays"],
  windowBias: [-1, 1, 0.01, 0, "Passage windows · left / right"],
  windowSill: [0.1, 0.48, 0.01, 0.24, "Sill / wall height"],
  windowHead: [0.54, 0.9, 0.01, 0.8, "Head / wall height"],
  windowSpan: [0.18, 0.96, 0.01, 0.8, "Opening / bay width"],
  windowTaper: [-0.74, 0.74, 0.01, 0, "Taper · narrow foot / head"],
  alternateTaper: [0, 1, 1, 0, "Reverse alternate tapers"],
  mullions: [0, 6, 1, 0, "Vertical glazing bars"],
  transoms: [0, 4, 1, 0, "Horizontal glazing bars"],
  unglazed: [0, 1, 0.01, 0, "Empty window fraction"],
  glassTint: [0, 0xffffff, 1, 0x88b6ce, "Pane tint"],
} as const;
/** Surface morphology is independent of the chosen profile, structure,
 * utility runs and lighting. All deviations stay inside nominated volumes. */
export const bedrockDomains = {
  erosion: [0, 1, 0.01, 0, "Inward rock relief"],
  rockSoftness: [0, 1, 0.01, 0, "Stone normal blending"],
  floorRelief: [0, 0.12, 0.005, 0, "Floor undulation (m)"],
  grain: [0.25, 3, 0.05, 1, "Rock feature scale (m)"],
  strata: [0, 1, 0.01, 0, "Mineral banding"],
  drips: [0, 1, 0.01, 0, "Ceiling accretion density"],
  dripLength: [0.1, 2.5, 0.05, 0.9, "Maximum deposit length (m)"],
  scree: [0, 1, 0.01, 0, "Stone fragments along edges"],
  outcrops: [0, 1, 0.01, 0, "Ground accretion"],
  wetness: [0, 1, 0.01, 0, "Wet sheen"],
  calcite: [0, 0xffffff, 1, 0xb3ada3, "Mineral seams"],
  basalt: [0, 0xffffff, 1, 0x484039, "Deep strata"],
} as const;
/** Brick bonds, blind arches, painted bands and rails share a bay chart.
 * Repetition and weathering are independent; no field names a venue. */
export const liningDomains = {
  courses: [0, 14, 1, 0, "Masonry rows"],
  blockLength: [0.35, 2.5, 0.05, 0.9, "Target stone length (m)"],
  bondOffset: [0, 1, 0.05, 0.5, "Alternate row offset"],
  mortar: [0.003, 0.05, 0.001, 0.014, "Joint width (m)"],
  recessRows: [0, 3, 1, 0, "Recess tiers per bay"],
  archRise: [0.1, 0.9, 0.01, 0.45, "Arch / recess height"],
  archPoint: [0, 1, 0.01, 0, "Pointed crown"],
  reveal: [0.02, 0.26, 0.005, 0.15, "Recess depth (m)"],
  plinth: [0, 0.24, 0.005, 0, "Skirting (m)"],
  dado: [0, 0.75, 0.01, 0, "Lower lining / wall height"],
  chairRail: [0, 0.16, 0.005, 0, "Protective rail diameter (m)"],
  railHeight: [0.55, 1.35, 0.01, 0.93, "Rail elevation (m)"],
  pinstripe: [0, 0.18, 0.005, 0, "Lining border width (m)"],
  rackTop: [0, 0.7, 0.01, 0, "Service rack height fraction · 0 auto"],
  deckJoints: [0, 1, 1, 1, "Grooves & utility drains"],
  edgeTrim: [0, 1, 1, 1, "Technical room fascia"],
  portalLight: [0, 1, 1, 1, "Luminous portal strips"],
  tilePitch: [0, 2.5, 0.05, 0, "Floor tile pitch (m · 0 off)"],
  contrastingTiles: [0, 1, 0.01, 0, "Accent tile density"],
  cofferCount: [0, 10, 1, 0, "Ceiling panel divisions"],
  wainscot: [0, 0xffffff, 1, 0x73908b, "Lower lining colour"],
} as const;
export const extraDomains = { ...apertureDomains, ...bedrockDomains, ...liningDomains };
export const domains = { ...originalDomains, ...extraDomains };
export type Finish = { readonly [K in keyof typeof domains]: number };
export const baseFinish = Object.freeze(
  Object.fromEntries(Object.entries(domains).map(([k, d]) => [k, d[3]])),
) as Finish;
/** @param f - Resolved module finish. @returns The exact keys used when
 * the caller's document was authored. Neutral additions need not alter a
 * resident v1 dependency fingerprint or the measurements of old saves. */
export function recipeChannels(f: Finish) {
  return Object.fromEntries(
    Object.entries(f).filter(
      ([key, value]) =>
        !Object.hasOwn(extraDomains, key) || value !== baseFinish[key as keyof Finish],
    ),
  );
}
/** A keyed profile is a topology-compatible cross-section, NOT a scene or
 * a style. The two ends of one link may use unrelated profiles. */
export const profiles = ["square", "chamfer", "arch", "round", "vault"] as const;
export type Profile = (typeof profiles)[number];
export const doors = ["none", "split", "iris", "shutter", "swing"] as const;
export type Door = (typeof doors)[number];
/** One volume, centred on its finished floor. Unspecified dimensions are
 * chosen before socket placement; the local paint overlays the global one. */
export interface Room {
  readonly id: string;
  readonly at?: Vec3;
  readonly shape?: "box" | "round";
  readonly width?: number;
  readonly depth?: number;
  readonly height?: number;
  readonly finish?: Partial<Finish>;
}
/** Directed passage. Bearing is from +X toward +Z, turn signed in degrees,
 * run measured along the centre line in horizontal projection, rise in m.
 * The target outward normal always opposes the arriving tangent. */
export interface Passage {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly bearing?: number;
  readonly turn?: number;
  readonly run?: number;
  readonly rise?: number;
  readonly stairs?: boolean;
  readonly width?: number;
  readonly height?: number;
  readonly profile?: Profile;
  readonly endWidth?: number;
  readonly endHeight?: number;
  readonly endProfile?: Profile;
  readonly door?: Door;
  readonly open?: boolean;
  readonly finish?: Partial<Finish>;
}
/** Optional high-level demand and a sparse, hard set of constraints.
 * Explicit links may form branches or close an already fitted cycle.
 * The room count includes named nodes. Unnamed nodes have reserved IDs. */
export interface LevelIntent {
  readonly seed?: number;
  readonly count?: number | readonly [number, number];
  readonly decks?: number;
  readonly storey?: number;
  readonly branching?: number;
  readonly roundness?: number;
  readonly curvature?: number;
  readonly width?: number;
  readonly height?: number;
  readonly profile?: Profile;
  readonly finish?: Partial<Finish>;
  readonly rooms?: readonly Room[];
  readonly links?: readonly Passage[];
}
export const limits = {
  maxBytes: 32768,
  maxArrayItems: 64,
  maxDepth: 8,
  maxNodes: 4096,
  maxObjectFields: 128,
} as const;
type Bag = Readonly<Record<string, unknown>>;
const roomKeys = ["id", "at", "shape", "width", "height", "depth", "finish"];
const passKeys = [
  "id",
  "from",
  "to",
  "bearing",
  "turn",
  "run",
  "rise",
  "stairs",
  "width",
  "height",
  "profile",
  "endWidth",
  "endHeight",
  "endProfile",
  "door",
  "open",
  "finish",
];
const rootKeys = [
  "seed",
  "count",
  "decks",
  "storey",
  "branching",
  "roundness",
  "curvature",
  "width",
  "height",
  "profile",
  "finish",
  "rooms",
  "links",
];
/** @param x - Untrusted decoded branch. @param keys - Closed spelling set.
 * @returns Only for objects with no ignored payload, including unknown extensions. */
function object(x: unknown, keys: readonly string[]): asserts x is Bag {
  if (!x || Array.isArray(x) || typeof x !== "object")
    throw new TypeError("Expected level descriptor");
  for (const key of Object.keys(x))
    if (!keys.includes(key)) throw new TypeError("Unsupported level field: " + key);
}
/** @param x - Present scalar. @param min - Inclusive low limit. @param max -
 * Inclusive high limit. @param discrete - Require integer. @returns Valid scalar. */
function scalar(x: unknown, min: number, max: number, discrete = false) {
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    x < min ||
    x > max ||
    (discrete && !Number.isInteger(x))
  )
    throw new RangeError("Level scalar outside " + String(min) + ".." + String(max));
  return x;
}
/** @param x - Style override. @returns Only after every supplied value is admitted. */
function paint(x: unknown) {
  object(x, Object.keys(domains));
  for (const [key, v] of Object.entries(x)) {
    const [min, max, step] = domains[key as keyof Finish];
    scalar(v, min, max, step === 1);
  }
}
/** @param o - Descriptor with optional size and finish. @param room - Use room
 * rather than passage ranges. @returns On legal individual dimensions. */
function common(o: Bag, room = false) {
  if ("finish" in o) paint(o.finish);
  for (const key of ["width", "endWidth"])
    if (key in o) scalar(o[key], room ? 4 : 2, room ? 52 : 9);
  for (const key of ["height", "endHeight"])
    if (key in o) scalar(o[key], room ? 2.8 : 2.3, room ? 20 : 7);
  for (const key of ["profile", "endProfile"])
    if (key in o && !profiles.some((v) => v === o[key]))
      throw new TypeError("Unknown aperture profile");
}
/** @param x - Opaque user ID. @returns Legal short prefix, leaving room for
 * semantic part suffixes. No punctuation that collides with derived IDs. */
function key(x: unknown) {
  if (typeof x !== "string" || !/^[A-Za-z][a-zA-Z0-9_-]{0,23}$/u.test(x) || /[\r\n]/u.test(x))
    throw new TypeError("Invalid module ID");
  return x;
}
/** @param x - Already byte/depth/schema-bounded input. @returns Only for the
 * closed grammar; duplicates and dangling relationships fail before search. */
function check(x: unknown): asserts x is LevelIntent {
  object(x, rootKeys);
  common(x);
  if ("seed" in x) scalar(x.seed, 0, 0xffffffff, true);
  if ("count" in x) {
    if (Array.isArray(x.count)) {
      if (x.count.length !== 2) throw new TypeError("Expected [min,max]");
      scalar(x.count[1], scalar(x.count[0], 1, 32, true), 32, true);
    } else scalar(x.count, 1, 32, true);
  }
  if ("decks" in x) scalar(x.decks, 1, 8, true);
  if ("storey" in x) scalar(x.storey, 3, 16);
  for (const k of ["curvature", "roundness", "branching"]) if (k in x) scalar(x[k], 0, 1);
  const seen = new Set<string>();
  if ("rooms" in x) {
    if (!Array.isArray(x.rooms) || x.rooms.length > 32)
      throw new TypeError("Expected at most 32 rooms");
    for (const o of x.rooms) {
      object(o, roomKeys);
      common(o, true);
      const id = key(o.id);
      if (seen.has(id)) throw new TypeError("Duplicate room");
      seen.add(id);
      if ("shape" in o && o.shape !== "round" && o.shape !== "box")
        throw new TypeError("Unknown volume");
      if ("at" in o) {
        if (!Array.isArray(o.at) || o.at.length !== 3) throw new TypeError("Expected XYZ");
        for (const y of o.at) scalar(y, -500, 500);
      }
      if ("depth" in o) scalar(o.depth, 4, 52);
      if (
        o.shape === "round" &&
        o.depth !== undefined &&
        o.width !== undefined &&
        o.depth !== o.width
      )
        throw new RangeError("Round room needs one diameter");
    }
  }
  if ("links" in x) {
    if (!Array.isArray(x.links) || x.links.length > 48)
      throw new TypeError("Expected at most 48 passages");
    const ids = new Set<string>();
    for (const o of x.links) {
      object(o, passKeys);
      common(o);
      const id = key(o.id);
      if (ids.has(id)) throw new TypeError("Duplicate passage");
      ids.add(id);
      if (!seen.has(key(o.from)) || !seen.has(key(o.to)) || o.from === o.to)
        throw new TypeError("Unknown or identical passage endpoints");
      if ("bearing" in o) scalar(o.bearing, -360, 360);
      if ("turn" in o) scalar(o.turn, -150, 150);
      if ("run" in o) scalar(o.run, 1, 120);
      if ("rise" in o) scalar(o.rise, -24, 24);
      for (const k of ["stairs", "open"])
        if (k in o && typeof o[k] !== "boolean") throw new TypeError("Expected boolean " + k);
      if ("door" in o && !doors.some((d) => d === o.door)) throw new TypeError("Unknown door");
      if ("open" in o && (!o.door || o.door === "none"))
        throw new TypeError("Door state without door");
    }
  }
}
/** @param text - Untrusted Director or Gallery JSON. @returns Immutable sparse
 * intent, with omitted choices distinguished from zeros and false. */
export function decodeLevel(text: string): LevelIntent {
  const x = decodeStrictJson(text, limits);
  check(x);
  return freezeData(x);
}
