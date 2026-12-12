import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryField } from "@scenurgy/asset-sdk";

/**
 * One source of truth for the inspector and direct recipes. Columns are
 * [minimum, maximum, quantum, default, read-out, section]. Distances are
 * metres except when mm is shown: "3" then means three millimetres, not
 * the height of an entire pedestrian. No recipe or code path is an era.
 */
export const controls = {
  length: [1, 60, 0.01, 11, "Horizontal arc (m)", "Alignment"],
  bend: [-210, 210, 0.1, 32, "Signed turn (°)", "Alignment"],
  rise: [-12, 12, 0.01, 0, "Vertical change (m)", "Alignment"],
  easing: [0, 1, 0.01, 1, "Ease slope into sockets", "Alignment"],
  bank: [-12, 12, 0.1, 0, "Entry crossfall (°)", "Alignment"],
  endBank: [-12, 12, 0.1, 0, "Exit crossfall (°)", "Alignment"],
  width: [0.5, 10, 0.01, 2.4, "Clear entry (m)", "Alignment"],
  endWidth: [0.5, 10, 0.01, 2.4, "Clear exit (m)", "Alignment"],
  wander: [0, 0.24, 0.01, 0, "Irregular edges / width", "Alignment"],
  depth: [0.04, 1.2, 0.01, 0.19, "Foundation (m)", "Alignment"],

  steps: [0, 96, 1, 0, "Risers · 0 for continuous grade", "Flights"],
  flight: [2, 32, 1, 9, "Maximum risers per flight", "Flights"],
  landing: [0.4, 5, 0.01, 1.4, "Intermediate landing (m)", "Flights"],
  apron: [0.12, 5, 0.01, 0.8, "Level run at each end (m)", "Flights"],
  minGoing: [0.15, 1, 0.01, 0.22, "Minimum inner tread (m)", "Flights"],
  nose: [0, 90, 1, 0, "Contrasting nosing (mm)", "Flights"],

  crown: [-80, 100, 1, 0, "Centre camber (mm)", "Topography"],
  rut: [0, 90, 1, 0, "Twin depressions (mm)", "Topography"],
  relief: [0, 30, 1, 0, "Surface irregularity (mm)", "Topography"],
  leftCurb: [0, 0.65, 0.01, 0.17, "Left edge strip (m)", "Edges"],
  rightCurb: [0, 0.65, 0.01, 0.17, "Right edge strip (m)", "Edges"],
  curbHeight: [0, 0.4, 0.01, 0.12, "Curb reveal (m)", "Edges"],
  leftShoulder: [0, 3, 0.01, 0, "Left earth shoulder (m)", "Edges"],
  rightShoulder: [0, 3, 0.01, 0, "Right earth shoulder (m)", "Edges"],
  leftTie: [-1.5, 1.5, 0.01, -0.08, "Left ground relative to edge (m)", "Edges"],
  rightTie: [-1.5, 1.5, 0.01, -0.08, "Right ground relative to edge (m)", "Edges"],

  course: [0.14, 1.2, 0.01, 0.35, "Longitudinal pitch (m)", "Masonry"],
  block: [0.12, 4, 0.01, 0.54, "Target unit width (m)", "Masonry"],
  bond: [0, 0.95, 0.01, 0.5, "Alternate-row shift / block", "Masonry"],
  joint: [2, 45, 1, 9, "Mortar joint (mm)", "Masonry"],
  chamfer: [0, 0.4, 0.01, 0.13, "Corner cut / short edge", "Masonry"],
  irregularity: [0, 1, 0.01, 0.1, "Joint wander & corner scatter", "Masonry"],
  lift: [2, 18, 1, 7, "Unit relief (mm)", "Masonry"],
  missing: [0, 1, 0.01, 0, "Lost units / exposed bed", "Masonry"],
  band: [0, 12, 1, 0, "Decorative course every N rows", "Masonry"],
  check: [0, 1, 0.01, 0, "Alternate unit contrast", "Masonry"],
  guide: [0, 1, 0.01, 0, "Inlay width / curb", "Trim"],
  duty: [0.1, 1, 0.01, 1, "Lit length per course", "Trim"],
  glow: [0, 5, 0.05, 0, "Inlay / nosing emission", "Trim"],
  aggregate: [0, 20, 1, 0, "Loose gravel / m", "Texture"],
  grain: [6, 85, 1, 28, "Largest pebble radius (mm)", "Texture"],
  wear: [0, 1, 0.01, 0.18, "Weathering", "Texture"],
  scatter: [0, 1, 0.01, 0.38, "Pigment variation", "Texture"],
  roughness: [0.1, 1, 0.01, 0.74, "Surface roughness", "Texture"],
  metal: [0, 1, 0.01, 0, "Metal finish", "Texture"],

  surface: [0, 0xffffff, 1, 0xb69574, "Walking surface", "Palette"],
  accent: [0, 0xffffff, 1, 0x664739, "Accent course", "Palette"],
  bed: [0, 0xffffff, 1, 0x51463c, "Foundation / joints", "Palette"],
  rim: [0, 0xffffff, 1, 0x908577, "Curbs", "Palette"],
  earth: [0, 0xffffff, 1, 0x7a694d, "Shoulder fill", "Palette"],
  stripe: [0, 0xffffff, 1, 0xffbb50, "Safety / light strip", "Palette"],
  gravel: [0, 0xffffff, 1, 0x8d8579, "Gravel", "Palette"],

  seed: [0, 65535, 1, 47, "Variation", "Inspection"],
  lod: [0, 2, 1, 0, "0 near · 1 middle · 2 far", "Inspection"],
} as const;

/** Stock, not styling: identical masonry geometry also describes a wood boardwalk. */
const materials = ["stone", "earth", "ceramic", "timber", "concrete", "metal", "polymer"] as const;
type Material = (typeof materials)[number];
/** Fully resolved inputs including ignored controls, so toggling a layer
 * off and on in the inspector does not discard previous adjustments. */
export type PedestrianValues = {
  readonly [K in keyof typeof controls]: number;
} & {
  /** Physical material of a paver or the uninterrupted walking surface. */
  readonly stock: Material;
  /** Physically separate blocks and joints, instead of one continuous surface. */
  readonly tiled: boolean;
};

/** Displayed choices and admission grid; no setter has to guess a unit. */
export const pedestrianFields: readonly GalleryField[] = [
  ...Object.entries(controls).map(
    ([key, [min, max, step, , label, group]]): GalleryField => ({
      kind: "range",
      key,
      min,
      max,
      step,
      label,
      group,
      ...(max === 0xffffff ? { display: "color" } : {}),
    }),
  ),
  { kind: "toggle", key: "tiled", label: "Lay individual units", group: "Masonry" },
  {
    kind: "select",
    key: "stock",
    label: "Top substance",
    group: "Texture",
    options: materials.map((value) => ({ value, label: value })),
  },
];
const initial = {
  ...Object.fromEntries(Object.entries(controls).map(([key, domain]) => [key, domain[3]])),
  stock: "stone",
  tiled: true,
};
/**
 * @param requested - Partial direct recipe; the Gallery checks completeness first.
 * @returns A fresh record. The cast is justified by generating the numeric keys
 * from the same literal table as the mapped type and checking every grid domain.
 */
export function pedestrianValues(requested: Partial<PedestrianValues> = {}): PedestrianValues {
  return checkedGalleryValues(
    { fields: pedestrianFields },
    { ...initial, ...requested },
  ) as PedestrianValues;
}
