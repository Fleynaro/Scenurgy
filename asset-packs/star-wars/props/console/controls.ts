import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { key, type Paint } from "./identity";

/** Tuples specify initial value, admissible limits, quantization, label and panel.
 * Distances are in metres. Angles stay in degrees until bank construction. */
const ranges = {
  spine: [0.64, 0.52, 1.1, 0.01, "Centre width (m)", "Chassis"],
  wing: [0.93, 0.52, 1.34, 0.01, "Wing span (m)", "Chassis"],
  sweep: [28, 0, 42, 1, "Wrap angle (°)", "Chassis"],
  tilt: [34, 15, 58, 1, "Recline from vertical (°)", "Chassis"],
  fascia: [0.58, 0.4, 0.8, 0.01, "Panel height (m)", "Chassis"],
  height: [1.01, 0.82, 1.38, 0.01, "Panel centre above deck (m)", "Chassis"],
  depth: [0.14, 0.09, 0.22, 0.01, "Housing depth (m)", "Chassis"],
  ledge: [0.17, 0.09, 0.28, 0.01, "Key ledge reach (m)", "Chassis"],
  foot: [0.36, 0.2, 0.52, 0.01, "Shoe length (m)", "Chassis"],
  bezel: [0.075, 0.04, 0.12, 0.005, "Panel margin / side", "Instruments"],
  keyScale: [0.76, 0.55, 1, 0.01, "Keycap scale", "Instruments"],
  columns: [5, 2, 7, 1, "Keys per row", "Instruments"],
  rows: [2, 1, 4, 1, "Rows per pad", "Instruments"],
  dials: [3, 0, 4, 1, "Round controls per wing", "Instruments"],
  readouts: [4, 0, 5, 1, "Vertical readout bars", "Instruments"],
  toggles: [8, 0, 10, 1, "Sill keys per wing", "Instruments"],
  slots: [5, 0, 8, 1, "Rear vents per bank", "Instruments"],
  radius: [0.12, 0.08, 0.16, 0.005, "Rear drum radius (m)", "Instruments"],
  seed: [162, 1, 65535, 1, "Indicator pattern", "Instruments"],
  emission: [0.27, 0, 2.5, 0.01, "Indicator self-light", "Materials"],
  wear: [0.31, 0, 1, 0.01, "Enamel wear", "Materials"],
  gloss: [0.37, 0, 1, 0.01, "Lacquer polish", "Materials"],
} as const;
const colors = {
  shell: [0x53627d, "Enamel"],
  frame: [0x292f3f, "Legs & casing"],
  well: [0x313a50, "Switch plates"],
  chrome: [0x98a4b9, "Brushed rims"],
  red: [0xaf271f, "Warm keys"],
  blue: [0x335b9b, "Cool keys"],
  white: [0xb6c9d8, "Legend lamps"],
  glass: [0x121d31, "Screen glass"],
} as const;
const flags = {
  trim: "Face inlays",
  left: "Left wing",
  right: "Right wing",
  drum: "Rear drum",
  rivets: "Rim bolts",
  panels: "Readout glass",
} as const;

/** All geometric state is low level; no preset ID reaches the solver. */
export type ConsoleControls = Readonly<
  Record<keyof typeof ranges | Paint, number> & Record<keyof typeof flags, boolean>
>;
/** Exact metadata used by both Models and the provider admission path. */
export const controls: GalleryField[] = [
  ...Object.entries(ranges).map(
    ([key, [, min, max, step, label, group]]): GalleryField => ({
      key,
      label,
      group,
      kind: "range",
      min,
      max,
      step,
    }),
  ),
  ...Object.entries(flags).map(
    ([key, label]): GalleryField => ({ key, label, group: "Assembly", kind: "toggle" }),
  ),
  ...Object.entries(colors).map(
    ([key, [, label]]): GalleryField => ({
      key,
      label,
      group: "Palette",
      kind: "range",
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
    }),
  ),
];
const initial = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, [n]]) => [k, n])),
  ...Object.fromEntries(Object.entries(colors).map(([k, [n]]) => [k, n])),
  ...Object.fromEntries(Object.keys(flags).map((k) => [k, true])),
};
/** @param raw - Untrusted assignment or complete restored recipe.
 * @param fresh - Only new assignments may inherit unspecified controls.
 * @returns Exactly the finite, quantized construction parameters named above. */
export function settings(raw: unknown, fresh = false): ConsoleControls {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw TypeError("Expected console settings");
  // checkedGalleryValues validates key count, presence, types and the full numeric lattice.
  return checkedGalleryValues(
    { fields: controls },
    fresh ? { ...initial, ...raw } : raw,
  ) as ConsoleControls;
}
/** @param p - Checked sRGB controls. @returns Keyed physically separate coatings and lamp lenses. */
export function finishes(p: ConsoleControls): Record<string, GalleryFinish> {
  const swatches: Record<Paint, GalleryFinish> = {
    shell: {
      rgb: p.shell,
      metallic: 0.27,
      roughness: 0.65 - 0.4 * p.gloss,
      clearFinish: p.gloss,
      weathering: p.wear,
    },
    frame: { rgb: p.frame, metallic: 0.29, roughness: 0.57, weathering: p.wear },
    well: { rgb: p.well, metallic: 0.19, roughness: 0.68, weathering: p.wear * 0.48 },
    chrome: { rgb: p.chrome, metallic: 0.72, roughness: 0.42 - 0.15 * p.gloss },
    glass: { rgb: p.glass, roughness: 0.17, clearFinish: 0.6 },
    red: { rgb: p.red, roughness: 0.29, emission: p.emission },
    blue: { rgb: p.blue, roughness: 0.24, emission: p.emission },
    white: { rgb: p.white, roughness: 0.29, emission: p.emission },
  };
  return Object.fromEntries(
    Object.entries(swatches).map(([name, f]) => [key("console.finish." + name), f]),
  );
}
