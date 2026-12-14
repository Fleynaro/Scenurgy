import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";

/** Numeric recipes only. Profile coordinates are fractions of the *whole*
 * reserved volume including outriggers, cap and needles. Percentages use
 * integers to avoid ambiguous step rounding when a recipe is re-opened.
 * Tuple: editor group, visible name, minimum, maximum, default, optional step. */
const dimensions = "Envelope · metres",
  body = "Podium & tower · %",
  top = "Crown & antennae · %",
  fins = "Outriggers · %",
  skin = "Cladding & glazing";
export type Control = readonly [string, string, number, number, number, number?];
export const sectionControls = {
  width: [dimensions, "Overall width", 24, 1450, 144],
  depth: [dimensions, "Overall depth", 24, 1450, 122],
  height: [dimensions, "Height to last tip", 40, 1750, 565],
  radius: [body, "Corner roundness", 0, 100, 86],
  podium: [body, "Podium rise", 3, 28, 12],
  apron: [body, "Outer footing radius", 34, 100, 100],
  pilasters: [body, "Structural piers", 0, 64, 0],
  rails: [body, "Service ledges", 0, 7, 0],
  stairs: [body, "Causeway treads", 0, 24, 0],
  baseTop: [body, "Podium upper radius", 48, 100, 95],
  waist: [body, "Shaft radius", 30, 96, 61],
  taper: [body, "Continuous narrowing", 0, 68, 14],
  setback: [body, "Combined setbacks", 0, 60, 23],
  tiers: [body, "Shaft tiers", 1, 8, 3],
  jog: [body, "Lateral shift", -90, 90, 0],
  belt: [body, "Mechanical belt depth", 0, 17, 5],
  band: [body, "Mechanical belt height", 2, 16, 6],
  fins: [fins, "Satellite towers", 0, 10, 4],
  reach: [fins, "Satellite height", 20, 100, 71],
  breadth: [fins, "Satellite radius", 7, 33, 19],
  alternate: [fins, "Alternate height loss", 0, 70, 32],
  ribs: [fins, "Vertical flutes", 0, 16, 9],
  ribRadius: [fins, "Flute radius", 1, 9, 4],
  channels: [fins, "Arch channels", 0, 6, 0],
  boss: [fins, "Roundel width", 0, 88, 0],
  arch: [fins, "Arch return", 0, 100, 55],
  lug: [fins, "Service spurs", 0, 8, 2],
  parapet: [body, "Opaque storey share", 0, 91, 23],
  posts: [top, "Rim pylons", 0, 16, 0],
  postHeight: [top, "Rim pylon height", 0, 100, 53],
  lock: [top, "Projection depth", 0, 100, 37],
  crown: [top, "Crown height", 4, 86, 12],
  knuckle: [top, "Brace return", 0, 100, 0],
  apronBay: [top, "Cantilever fairing span", 0, 99, 0],
  setbackRoof: [top, "Terrace return", 0, 90, 0],
  fascia: [top, "Recess height", 0, 44, 0],
  clips: [top, "Vault splines", 0, 80, 0],
  lanternRise: [top, "Upper cap rise", 0, 32, 0],
  lip: [top, "Upper gallery projection", 0, 100, 0],
  curve: [top, "Roof convexity", 0, 100, 88],
  truncation: [top, "Top platform radius", 5, 98, 27],
  courses: [top, "Recessed seams", 0, 7, 1],
  mast: [top, "Spire rise", 0, 36, 8],
  needles: [top, "Needle cluster", 1, 7, 3],
  nub: [top, "Roof fin rise", 0, 80, 23],
  pitch: [skin, "Storey pitch · cm", 265, 1140, 470],
  module: [skin, "Window pitch · cm", 115, 880, 308],
  stripe: [skin, "Vertical sash emphasis", 0, 100, 24],
  phaseOffset: [skin, "Bay stagger", 0, 100, 37],
  face: [skin, "Alloy tint variation", 0, 100, 43],
  patina: [skin, "Seam wear", 0, 100, 31],
} as const satisfies Record<string, Control>;
export const circuitControls = {
  occupancy: [skin, "Lit office fraction", 0, 100, 28],
  windowWidth: [skin, "Glazing width", 16, 95, 69],
  windowHeight: [skin, "Glazing height", 15, 88, 46],
  circuits: [skin, "Circuit seed", 0, 65535, 1883],
  network: [skin, "Power limit", 0, 100, 91],
  trim: [skin, "Brushed trim", 0, 100, 58],
} as const satisfies Record<string, Control>;

export type Section = { readonly [K in keyof typeof sectionControls]: number };
export type Circuit = { readonly [K in keyof typeof circuitControls]: number };
export type Lod = 0 | 1 | 2;

/** @param controls - Independent measured knobs, never a style switch.
 * @returns SDK controls in the same order as the recipe table. */
export function fields(controls: Readonly<Record<string, Control>>): GalleryField[] {
  return Object.entries(controls).map(([key, [group, label, min, max, , step = 1]]) => ({
    key,
    group,
    label,
    kind: "range",
    min,
    max,
    step,
  }));
}
/** @param controls - Numeric schema. @returns A fresh editable full recipe. */
export function defaults<K extends string>(
  controls: Readonly<Record<K, Control>>,
): Record<K, number> {
  return Object.fromEntries(
    Object.entries<Control>(controls).map(([key, spec]) => [key, spec[4]]),
  ) as Record<K, number>;
}
export const nominal = defaults(sectionControls),
  wiring = defaults(circuitControls);
const sectionFields = fields(sectionControls),
  circuitFields = fields(circuitControls);
export const skyFields = [
  {
    key: "lod",
    group: "Inspection",
    label: "Geometry LOD",
    kind: "range",
    min: 0,
    max: 2,
    step: 1,
  },
  {
    key: "phase",
    group: "Inspection",
    label: "Day → sunset → night",
    kind: "range",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "visibility",
    group: "Inspection",
    label: "Haze distance · m",
    kind: "range",
    min: 1750,
    max: 18000,
    step: 10,
  },
] satisfies GalleryField[];
/** @param data - Explicit complete profile, from a new layout or editor. */
export function admitSection(data: Section): void {
  checkedGalleryValues({ fields: sectionFields }, data);
}
/** @param data - Lighting and glazing are deterministic per group of buildings. */
export function admitCircuit(data: Circuit): void {
  checkedGalleryValues({ fields: circuitFields }, data);
}
/** @param phase - Normalised sky phase, independent from occupied offices.
 * @param network - Independent breaker at the station, in percent.
 * @returns Fraction of rated luminous power. */
export function switchedPower(phase: number, network: number): number {
  if (!Number.isFinite(phase) || phase < 0 || phase > 1)
    throw new RangeError("Invalid lighting phase");
  return (network / 100) * (0.006 + 0.994 * Math.min(1, phase * 1.48) ** 2);
}
