import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { royalDesign } from "./identity";

/** Schema, defaults and editor ranges have a single source. Percentages are
 * relative to the 76 m drawing, not absolute lengths in the inspection scene. */
const airframe = "Silhouette",
  glazing = "Flight deck",
  fittings = "Fittings",
  finish = "Finish";
/** @param group - Inspector fold. @param label - Control name. @param value - Reference assignment.
 * @param min - Inclusive lower bound. @param max - Inclusive upper bound.
 * @param step - Editor precision. @param unit - Display units. @returns Slider and default. */
function range(
  group: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 1,
  unit = "%",
) {
  return { group, label, value, kind: "range" as const, min, max, step, unit };
}
/** @param label - Pigment role. @param value - Packed sRGB8. @returns Integer hue editor. */
const colour = (label: string, value: number) => ({
  ...range(finish, label, value, 0, 0xffffff, 1, ""),
  display: "color" as const,
});
/** @param label - Independent hardware toggle. @param value - Installed state. @returns Switch descriptor. */
const toggle = (label: string, value: boolean) => ({
  group: fittings,
  label,
  value,
  kind: "toggle" as const,
});
const controls = {
  length: range(airframe, "Overall length", 76, 48, 100, 0.1, "m"),
  beam: range(airframe, "Overall beam", 100, 80, 125),
  depth: range(airframe, "Hull depth", 100, 78, 118),
  fullness: range(airframe, "Prow fullness", 100, 75, 120),
  bowLift: range(airframe, "Bow lift", 0, -1.5, 1.5, 0.05, "m"),
  spread: range(airframe, "Nacelle spread", 100, 90, 108),
  diameter: range(airframe, "Nacelle diameter", 100, 75, 120),
  finial: range(airframe, "Finial root flare", 100, 65, 130),
  sweep: range(airframe, "Fairing sweep", 0, -2, 2, 0.1, "m"),
  bridgeHeight: range(glazing, "Bridge rise", 100, 75, 125),
  bridgeWidth: range(glazing, "Bridge width", 100, 78, 114),
  visor: range(glazing, "Windscreen arc", 112, 76, 144, 1, "°"),
  panes: range(glazing, "Window count", 7, 3, 12, 1, ""),
  mullion: range(glazing, "Mullion width", 27, 9, 32),
  landingGear: toggle("Landing gear", true),
  boarding: toggle("Boarding hatch and sill", true),
  stance: range(fittings, "Landing stance", 100, 75, 125),
  runningLights: toggle("Position lights", false),
  panelSeams: toggle("Flush panel joints", true),
  hullColor: colour("Hull tint", 0xf2f1f0),
  trimColor: colour("Collar tint", 0x8d959f),
  windowColor: colour("Pane tint", 0x84898f),
  lightColor: colour("Beacon tint", 0x88d9ff),
  polish: range(finish, "Polish", 92, 0, 100),
  wear: range(finish, "Surface wear", 0, 0, 100),
};
export type RoyalControls = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["value"];
};
export type RoyalParameters = RoyalControls & { readonly design: typeof royalDesign };
const names = Object.keys(controls) as (keyof RoyalControls)[];
/** Complete editor fields; omit internal default values when passing metadata to the host. */
export const royalFields: readonly GalleryField[] = names.map((key) => {
  const { value: initial, ...field } = controls[key];
  void initial;
  return { key, ...field };
});
/** @param field - Invalid field path. @returns Never, including for unknown or explicitly undefined controls. */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/nubian/" + field,
    "Invalid J-type 327 assignment",
  );
}
/** @param input - Sparse editor or complete replay assignment. @returns Finite admitted values.
 * Continuous parameters remain continuous between the gallery's slider stops. */
export function decodeRoyalParameters(input: unknown): RoyalParameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  const source = input as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(source)) {
    if (k === "design" ? source[k] !== royalDesign : !Object.hasOwn(controls, k)) reject(k);
  }
  const result: Record<string, number | boolean> = {};
  for (const key of names) {
    const spec = controls[key],
      v = Object.hasOwn(source, key) ? source[key] : spec.value;
    if (spec.kind === "toggle") {
      if (typeof v !== "boolean") reject(key);
    } else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < spec.min ||
      v > spec.max ||
      ((key === "panes" || "display" in spec) && !Number.isInteger(v))
    )
      reject(key);
    result[key] = v;
  }
  // Every mapped key was visited and checked against its own field kind.
  return { ...(result as RoyalControls), design: royalDesign };
}
/** Public defaults do not include the catalog identity: that is not an editable geometry knob. */
export const royalDefaults: RoyalControls = Object.fromEntries(
  names.map((k) => [k, controls[k].value]),
) as RoyalControls;
