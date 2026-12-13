import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { acclamatorDesign } from "./identity";
const plan = "Hull lines",
  superstructure = "Command island",
  drives = "Drive bank",
  markings = "Livery regions",
  plating = "Plates and belt",
  shades = "Surface stocks",
  lamps = "Lighting";
/** @param group - Inspector tab. @param label - Human-readable control.
 * @param value - Omitted-assignment default. @param min - First permitted integer.
 * @param max - Last permitted integer. @param unit - Display unit, not a multiplier.
 * @returns One schema row used for both admission and user-facing sliders. */
const range = (
  group: string,
  label: string,
  value: number,
  min: number,
  max: number,
  unit = "%",
) => ({
  group,
  label,
  value,
  min,
  max,
  unit,
  step: 1,
  kind: "range" as const,
});
/** @param label - Paint circuit. @param value - Packed sRGB. @returns Colour picker row. */
const tint = (label: string, value: number) => ({
  ...range(shades, label, value, 0, 0xffffff, ""),
  display: "color" as const,
});
/** @param group - Control family. @param label - Feature. @param value - Present by default. @returns Boolean editor. */
const option = (group: string, label: string, value = true) => ({
  group,
  label,
  value,
  kind: "toggle" as const,
});
/** Plan lengths are scaled as a whole. Section inputs use the 752 m drawing
 * BEFORE that scale, so a half-size ship retains its working proportions. */
const schema = {
  length: range(plan, "Overall length", 752, 376, 1128, "m"),
  beam: range(plan, "Reference beam", 460, 374, 530, "m"),
  bow: range(plan, "Bow half-width", 11, 8, 19, "m"),
  shoulder: range(plan, "Shoulder station", -86, -126, -58, "m"),
  shoulderSpan: range(plan, "Shoulder breadth", 91, 81, 98),
  camber: range(plan, "Dorsal crown", 100, 72, 130),
  keelDepth: range(plan, "Keel depth", 100, 79, 120),
  keelWidth: range(plan, "Keel flat", 100, 76, 130),
  beltHeight: range(plating, "Service trench height", 14, 10, 19, "m"),
  recess: range(plating, "Trench setback", 5, 3, 7, "m"),
  cassettes: range(plating, "Service bays per flank", 32, 15, 46, ""),
  windowRows: range(plating, "Light rows per bay", 2, 1, 3, ""),
  signalDensity: range(plating, "Illuminated service bays", 55, 0, 100),
  pipes: option(plating, "External conduits"),
  detailSeed: range(plating, "Repair pattern", 203, 0, 65535, ""),
  plateDensity: range(plating, "Repair coverage", 70, 0, 100),
  islandWidth: range(superstructure, "Shoulder of island", 100, 82, 118),
  neckHeight: range(superstructure, "Neck rise", 41, 26, 58, "m"),
  neckRake: range(superstructure, "Forward neck projection", 81, 47, 102, "m"),
  capsuleLength: range(superstructure, "Command pod length", 154, 115, 182, "m"),
  capsuleWidth: range(superstructure, "Command pod beam", 35, 27, 46, "m"),
  panes: range(superstructure, "Panoramic panes", 7, 3, 11, ""),
  engineScale: range(drives, "Main outlet diameter", 100, 74, 109),
  engineSpace: range(drives, "Main half-spacing", 61, 57, 69, "m"),
  shroudBands: range(drives, "Main engine ribs", 4, 2, 7, ""),
  vanes: range(drives, "Fan partitions", 8, 5, 12, ""),
  auxiliaries: option(drives, "Fit small outer engines"),
  dorsalPaint: range(markings, "Dorsal paint coverage", 100, 0, 100),
  ventralPaint: range(markings, "Keel stripe coverage", 100, 0, 100),
  shoulderPaint: range(markings, "Wing bars coverage", 100, 0, 100),
  barCount: range(markings, "Stripes per wing", 4, 3, 9, ""),
  stripeWidth: range(markings, "Length of wing bars", 100, 65, 116),
  roundels: option(markings, "Roundels"),
  radius: range(markings, "Roundel radius", 26, 16, 31, "m"),
  enamel: tint("Hull enamel", 0xb0b1af),
  repair: tint("Service panels", 0x909497),
  trim: tint("Edge plate", 0x717478),
  accent: tint("Fleet paint", 0x9e332d),
  centre: tint("Roundel field", 0xd7a059),
  throat: tint("Drive emission", 0x64daff),
  glazing: tint("Command windows", 0x47cee5),
  signals: tint("Running lights", 0x46ceed),
  wear: range(shades, "Weathering", 55, 0, 100),
  polish: range(shades, "Lacquer gloss", 38, 0, 100),
  glassLight: range(lamps, "Command lighting", 72, 0, 100),
  beltLight: range(lamps, "Trench lighting", 63, 0, 100),
  driveLight: range(lamps, "Drive output", 95, 0, 100),
};
export type AcclamatorControls = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["value"];
};
export type AcclamatorParameters = AcclamatorControls & {
  readonly design: typeof acclamatorDesign;
};
const keys = Object.keys(schema) as (keyof AcclamatorControls)[];
export const acclamatorFields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...rest } = schema[key];
  void value;
  return { key, ...rest };
});
export const acclamatorDefaults = Object.fromEntries(
  keys.map((key) => [key, schema[key].value]),
) as AcclamatorControls;
/** @param field - Invalid control. @returns Never; no clamping of director pins. */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/acclamator/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid transport control",
  );
}
/** @param value - Sparse input or complete serialized assignment.
 * @returns Exact integer/boolean controls. Explicit zero is not omission. */
export function decodeAcclamatorParameters(value: unknown): AcclamatorParameters {
  if (!value || typeof value !== "object" || Array.isArray(value)) reject("");
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) reject("");
  const raw = value as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== acclamatorDesign : !Object.hasOwn(schema, k)) reject(k);
  const params: Record<string, number | boolean> = {};
  for (const k of keys) {
    const entry = schema[k],
      v = Object.hasOwn(raw, k) ? raw[k] : entry.value;
    if (entry.kind === "toggle") {
      if (typeof v !== "boolean") reject(k);
    } else if (typeof v !== "number" || !Number.isSafeInteger(v) || v < entry.min || v > entry.max)
      reject(k);
    params[k] = v;
  }
  return { ...(params as AcclamatorControls), design: acclamatorDesign };
}
