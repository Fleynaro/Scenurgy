import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { symbol, type Finish } from "../identity";

/** Scalar rows are default, min, max, step, label. Actual dimensional parameters
 * are metres, not scale multipliers: the opening remains human sized when
 * the exterior rim or panel count changes. */
const dimensions = {
  throat: [1.08, 1.02, 1.22, 0.01, "Clear entry (m)"],
  radius: [1.1, 1.01, 1.35, 0.01, "Rim radius (m)"],
  sweep: [218, 160, 228, 1, "Wrap (degrees)"],
  panels: [6, 4, 10, 1, "Panel count"],
  height: [1.245, 1.11, 1.48, 0.005, "Outer edge height (m)"],
  kick: [0.385, 0.285, 0.47, 0.005, "Knee ledge height (m)"],
  shoe: [0.055, 0.035, 0.081, 0.001, "Foot thickness (m)"],
  ledge: [0.083, 0.05, 0.106, 0.001, "Knee setback (m)"],
  rake: [0.035, 0, 0.055, 0.001, "Leg outward rake (m)"],
  bevel: [0.029, 0.01, 0.046, 0.001, "Face chamfer"],
  drop: [0.265, 0.125, 0.345, 0.005, "Panel incline rise (m)"],
  lip: [0.081, 0.058, 0.119, 0.001, "Panel thickness (m)"],
  separation: [0.049, 0.01, 0.12, 0.001, "Vertical slot fraction"],
  reveal: [0.034, 0.018, 0.069, 0.001, "Display border fraction"],
  keys: [6, 3, 9, 1, "Switches per row"],
  traces: [4, 1, 6, 1, "Dial divisions"],
  alternation: [3, 1, 6, 1, "Indicator pattern period"],
} as const;
const paint = {
  shell: 0x3e4a51,
  trim: 0x879194,
  shadow: 0x171d28,
  lamp: 0xc93930,
  blue: 0x2966c2,
  mark: 0x8bacfb,
  warm: 0xffd7a5,
} as const satisfies Partial<Record<Finish, number>>;
const finish = {
  intensity: [0.49, 0, 1, 0.01, "Lens emission"],
  polish: [0.28, 0, 1, 0.01, "Alloy polish"],
  wear: [0.14, 0, 1, 0.01, "Weathering"],
} as const;
export type WalkInParams = Readonly<
  Record<keyof typeof dimensions | keyof typeof paint | keyof typeof finish, number> & {
    lamps: boolean;
  }
>;
const ranges = { ...dimensions, ...finish };
export const fields: GalleryField[] = [
  ...Object.entries(ranges).map(
    ([key, [, min, max, step, label]]): GalleryField => ({
      key,
      kind: "range",
      min,
      max,
      step,
      label,
      group: key in finish ? "Coatings" : "Construction",
    }),
  ),
  { key: "lamps", kind: "toggle", label: "Outer strip lighting", group: "Construction" },
  ...Object.keys(paint).map(
    (key): GalleryField => ({
      key,
      kind: "range",
      min: 0,
      max: 0xffffff,
      step: 1,
      label: key + " colour",
      group: "Coatings",
      display: "color",
    }),
  ),
];
export const defaults = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[0]])),
  lamps: true,
  ...paint,
} as WalkInParams;
/** Sparse editing may fill defaults. Restored assignments must be complete. */
export function settings(raw: unknown, fresh = false): WalkInParams {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw TypeError("Invalid walk-in console settings");
  return checkedGalleryValues({ fields }, fresh ? { ...defaults, ...raw } : raw) as WalkInParams;
}
/** The lamps and instrument face emit colour; no light or simulation state
 * needs to be created when a room places this static prop. */
export function finishes(p: WalkInParams): Record<string, GalleryFinish> {
  const palette: Record<string, GalleryFinish> = {};
  for (const key of Object.keys(paint) as (keyof typeof paint)[]) {
    const metal = key === "shell" || key === "trim",
      lit = !metal && key !== "shadow";
    palette[symbol("finish." + key)] = {
      rgb: p[key],
      metallic: metal ? 0.33 : 0,
      roughness: metal ? 0.74 - 0.41 * p.polish : 0.59,
      clearFinish: metal ? p.polish : 0,
      weathering: lit ? 0 : p.wear,
      ...(lit ? { emission: p.intensity } : {}),
    };
  }
  return palette;
}
export const presets = [
  ["Open station", "Six inclined panels around a clear standing area.", {}],
  [
    "Wide watch",
    "Pale eight-panel station with a wider entrance and amber displays.",
    {
      panels: 8,
      throat: 1.21,
      sweep: 225,
      height: 1.335,
      radius: 1.29,
      drop: 0.235,
      keys: 8,
      traces: 5,
      shell: 0x858b89,
      lamp: 0xff992d,
      blue: 0x2f638a,
    },
  ],
  [
    "Short bank",
    "Four low faces and cool indicators, no edge lamps.",
    {
      panels: 4,
      sweep: 162,
      throat: 1.06,
      radius: 1.03,
      height: 1.155,
      rake: 0.002,
      drop: 0.155,
      lamps: false,
      intensity: 0.43,
      keys: 4,
      traces: 3,
      lamp: 0x3c8372,
      mark: 0x85e6de,
    },
  ],
] as const satisfies readonly (readonly [string, string, Partial<WalkInParams>])[];
