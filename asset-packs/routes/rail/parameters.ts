import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryField, GalleryPreset } from "@scenurgy/asset-sdk";

/** All dimensional fields use metres or degrees. This single table supplies
 * [min, max, inspector increment, default, label, group]. A preset changes
 * individual values; it never changes the field list or the geometry path. */
export const railDomains = {
  length: [4, 64, 0.1, 24, "Plan length (m)", "Alignment"],
  bend: [-150, 150, 0.5, 0, "Signed total turn (°)", "Alignment"],
  rise: [-8, 8, 0.01, 0, "Signed climb (m)", "Alignment"],
  easing: [0, 1, 0.01, 0, "Ease grade to level landings", "Alignment"],
  bank: [-12, 12, 0.1, 0, "Cant, right edge up (°)", "Alignment"],
  angle: [-90, 90, 0.5, 27, "Branch / crossing angle (°)", "Junction"],
  spacing: [-16, 16, 0.01, 5, "Signed second centre offset (m)", "Junction"],
  flangeway: [0.018, 0.09, 0.001, 0.04, "Flange clearance (m)", "Junction"],
  infill: [0, 14, 0.1, 0, "Level crossing span (m, 0 off)", "Junction"],
  plank: [0.12, 1, 0.01, 0.32, "Infill board pitch (m)", "Junction"],
  gauge: [0.45, 2.5, 0.001, 1.435, "Inside rail faces (m)", "Section"],
  railHeight: [0.07, 0.28, 0.001, 0.16, "Rail height (m)", "Section"],
  headWidth: [0.035, 0.12, 0.001, 0.07, "Running head width (m)", "Section"],
  webRatio: [0.15, 0.9, 0.01, 0.29, "Web / head width", "Section"],
  footRatio: [1, 2.65, 0.01, 2.05, "Foot / head width", "Section"],
  wear: [0, 1, 0.01, 0.2, "Tread polishing", "Section"],
  pitch: [0.32, 1.5, 0.01, 0.62, "Nominal sleeper pitch (m)", "Sleepers"],
  sleeperWidth: [0.08, 0.55, 0.005, 0.24, "Sleeper along track (m)", "Sleepers"],
  sleeperHeight: [0.06, 0.35, 0.005, 0.15, "Exposed sleeper height (m)", "Sleepers"],
  overhang: [0.12, 0.9, 0.005, 0.42, "Extension beyond head (m)", "Sleepers"],
  chamfer: [0, 0.04, 0.001, 0.018, "Top end bevel (m)", "Sleepers"],
  fasteners: [0, 1, 0.01, 1, "Fastener retention", "Sleepers"],
  shoulder: [0.06, 1.2, 0.01, 0.34, "Formation margin each side (m)", "Formation"],
  bedDepth: [0.05, 1.5, 0.01, 0.3, "Ballast / base depth (m)", "Formation"],
  batter: [0, 1.5, 0.01, 0.43, "Toe projection each side (m)", "Formation"],
  grit: [0, 1, 0.01, 0.74, "Exposed aggregate density", "Formation"],
  grain: [0.012, 0.075, 0.001, 0.045, "Nominal loose grain radius (m)", "Formation"],
  rust: [0, 1, 0.01, 0.38, "Steel oxidation", "Condition"],
  weathering: [0, 1, 0.01, 0.34, "Surface wear", "Condition"],
  damage: [0, 1, 0.01, 0, "Frayed sleeper ends", "Condition"],
  variance: [0, 1, 0.01, 0.5, "Tie colour variation", "Condition"],
  vegetation: [0, 1, 0.01, 0.08, "Shoulder weed density", "Condition"],
  bladeHeight: [0.04, 0.64, 0.01, 0.22, "Weed height (m)", "Condition"],
  lighting: [0, 3, 0.05, 0, "Edge marker emission (0 off)", "Accents"],
  markerPitch: [1, 8, 1, 2, "Marker spacing (sleepers)", "Accents"],
  ballastColor: [0, 0xffffff, 1, 0x786d64, "Bed / aggregate", "Finishes"],
  tieColor: [0, 0xffffff, 1, 0x795640, "Bearers", "Finishes"],
  headColor: [0, 0xffffff, 1, 0xc8c6bd, "Running surface", "Finishes"],
  bodyColor: [0, 0xffffff, 1, 0x666871, "Rail web & feet", "Finishes"],
  clipColor: [0, 0xffffff, 1, 0x4d5358, "Fasteners", "Finishes"],
  boardColor: [0, 0xffffff, 1, 0xa0866b, "Crossing boards", "Finishes"],
  markerColor: [0, 0xffffff, 1, 0x7adfff, "Edge lights", "Finishes"],
  weedColor: [0, 0xffffff, 1, 0x6b773d, "Weeds", "Finishes"],
  trestle: [0, 32, 0.25, 0, "Pier foot below origin (m, 0 off)", "Bridge"],
  piers: [0, 9, 1, 2, "Pier stations", "Bridge"],
  pierWidth: [0.35, 2.5, 0.05, 1, "Shaft width (m)", "Bridge"],
  truss: [0, 5, 0.1, 2, "Truss height (m)", "Bridge"],
  trussBay: [1, 8, 0.25, 3, "Truss panel pitch (m)", "Bridge"],
  girderDepth: [0.1, 1.8, 0.05, 0.6, "Stringer height (m)", "Bridge"],
  frameColor: [0, 0xffffff, 1, 0x864530, "Structural steel", "Bridge"],
  seed: [0, 65535, 1, 358, "Variation seed", "Inspection"],
  lod: [0, 2, 1, 0, "Detail: 0 near, 2 far", "Inspection"],
} as const;
const layouts = ["line", "turnout", "crossover", "diamond"] as const;
const stock = ["timber", "concrete", "steel"] as const;
/** Intrinsic choices describe connectivity and one component's material, not eras. */
export type RailParameters = { readonly [K in keyof typeof railDomains]: number } & {
  readonly layout: (typeof layouts)[number];
  readonly sleeper: (typeof stock)[number];
};
export const railFields: readonly GalleryField[] = [
  {
    key: "layout",
    label: "Track connectivity",
    group: "Alignment",
    kind: "select",
    options: layouts.map((value) => ({ value, label: value })),
  },
  {
    key: "sleeper",
    label: "Sleeper material",
    group: "Sleepers",
    kind: "select",
    options: stock.map((value) => ({ value, label: value })),
  },
  ...Object.entries(railDomains).map(([key, [min, max, step, , label, group]]) => ({
    key,
    label,
    min,
    max,
    step,
    group,
    kind: "range" as const,
    ...(max === 0xffffff ? { display: "color" as const } : {}),
  })),
];
const scalarDefaults = Object.fromEntries(
  Object.entries(railDomains).map(([k, row]) => [k, row[3]]),
);
/** @param edits - A sparse assignment. Unknown keys, off-grid numbers and
 * invalid selectors are rejected by the very same decoder as the Gallery.
 * @returns Fully resolved controls; no silent dimension changes. */
export function railParameters(edits: Partial<RailParameters> = {}): RailParameters {
  return checkedGalleryValues(
    { fields: railFields },
    { ...scalarDefaults, layout: "line", sleeper: "timber", ...edits },
  ) as RailParameters;
}
/** @param name - Browser label. @param description - Inspectable differences.
 * @param edits - Independent bricks, never dispatched by the builder.
 * @returns An ordinary, complete draft. */
function example(name: string, description: string, edits: Partial<RailParameters>): GalleryPreset {
  return { name, description, values: railParameters(edits) };
}
export const railPresets = [
  example("River valley", "Standard gauge with canted timber sleepers and polished heads.", {
    length: 15,
    bend: 29,
    bank: -3.5,
    rise: 0.48,
    wear: 0.89,
  }),
  example("Colliery cutting", "Light, closely spaced ironwork on a winding climb.", {
    gauge: 0.61,
    headWidth: 0.043,
    railHeight: 0.09,
    pitch: 0.51,
    sleeperWidth: 0.15,
    overhang: 0.23,
    bedDepth: 0.16,
    batter: 0.22,
    shoulder: 0.18,
    length: 12,
    bend: -57,
    rise: 0.98,
    rust: 0.8,
  }),
  example("Disused tramway", "Weathered bearers, loose stone and green shoulders.", {
    gauge: 1,
    length: 12,
    vegetation: 0.96,
    damage: 0.84,
    rust: 0.97,
    variance: 0.96,
    weathering: 1,
    fasteners: 0.67,
    pitch: 0.86,
    grain: 0.062,
    grit: 1,
    bladeHeight: 0.45,
  }),
  example("Express formation", "Broad gauge on pale chamfered concrete ties.", {
    gauge: 1.52,
    bend: -19,
    bank: 3.2,
    rise: -0.64,
    length: 28,
    sleeper: "concrete",
    tieColor: 0xb2aca0,
    clipColor: 0xb36940,
    wear: 0.96,
    weathering: 0.08,
    rust: 0.11,
    chamfer: 0.036,
    vegetation: 0,
  }),
  example("Pier siding", "An asymmetric switch; stock rails pass through the frog.", {
    layout: "turnout",
    angle: 29,
    length: 20,
    grit: 0.55,
  }),
  example("Mill yard", "A mirrored turnout with short sleepers and a shallow formation.", {
    layout: "turnout",
    angle: -32,
    gauge: 0.76,
    overhang: 0.28,
    length: 14,
    batter: 0.23,
    railHeight: 0.11,
    headWidth: 0.053,
    rust: 0.72,
  }),
  example("Transfer road", "Two parallel tracks connected by opposing curves.", {
    layout: "crossover",
    length: 26,
    spacing: 5,
    sleeper: "concrete",
    tieColor: 0xa7a196,
    clipColor: 0xdf853d,
    weathering: 0.13,
    vegetation: 0,
  }),
  example("Diamond crossing", "A skew crossing with cut flangeways.", {
    layout: "diamond",
    length: 16,
    angle: 53,
    wear: 0.85,
  }),
  example("Timber crossing", "Boards let a footpath cross between the rails.", {
    infill: 3.2,
    plank: 0.24,
    length: 11,
    weathering: 0.54,
    grit: 0.52,
  }),
  example("Gorge crossing", "Riveted panels under a rising, curved formation.", {
    length: 28,
    bend: 20,
    rise: 1.32,
    bank: -2,
    trestle: 7.5,
    piers: 2,
    truss: 3.2,
    batter: 0.12,
    grit: 0.36,
    vegetation: 0,
    wear: 0.83,
  }),
  example("Orbital guideway", "Luminous markers, steel ties and an unbattered slab.", {
    sleeper: "steel",
    tieColor: 0x6191a3,
    bodyColor: 0xb1c5d2,
    clipColor: 0xffcc6e,
    ballastColor: 0x303d4b,
    rust: 0,
    weathering: 0.05,
    variance: 0.12,
    grit: 0,
    batter: 0,
    bedDepth: 0.18,
    vegetation: 0,
    lighting: 2.55,
    markerPitch: 1,
    bend: 41,
    rise: 1.4,
    easing: 1,
    length: 18,
  }),
] satisfies GalleryPreset[];
