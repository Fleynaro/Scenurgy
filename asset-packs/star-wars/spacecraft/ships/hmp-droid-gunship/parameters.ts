import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { hmpDesign } from "./identity";
const shape = "Droid outline", armour = "Hull and fittings", shades = "Coatings", life = "Illumination";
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
/** Integer centimetres survive JSON and slider round-trips. Plate placement
 * is seeded independently of which fittings are present or visible at a LOD. */
const schema = {
  length: range(shape, "Overall length", 1246, 1000, 1820, "cm"),
  beam: range(shape, "Transverse stretch", 100, 90, 112),
  dome: range(shape, "Disc rise", 100, 84, 116),
  cheek: range(shape, "Cheek fullness", 100, 90, 108),
  crest: range(shape, "Central ridge width", 100, 73, 125),
  eyes: range(shape, "Eye opening", 100, 65, 140),
  deflection: range(shape, "Outrigger spread", 12, 0, 74, "°"),
  pods: range(armour, "Pods per side", 7, 0, 7, ""),
  marks: option(armour, "Fleet insignia"),
  comb: range(armour, "Forward grille fins", 9, 6, 14, ""),
  fins: range(armour, "Hub vanes", 20, 12, 32, ""),
  inset: range(armour, "Grille inset", 100, 70, 125),
  bands: option(armour, "Swept disc bands"),
  trim: tint("Rolled metal", 0x8c949a),
  paint: tint("Weathered hull", 0xa5adb3),
  cover: tint("Service plates", 0xc3cbcf),
  accent: tint("Navy armour", 0x344d65),
  stripe: tint("Inlaid stripes", 0x537393),
  emblem: tint("Insignia pigment", 0xe6cf47),
  core: tint("Engine apertures", 0xff9651),
  iris: tint("Eye slits", 0xff3e30),
  wear: range(shades, "Chipping and weathering", 71, 0, 100),
  gloss: range(shades, "Lacquer gloss", 32, 0, 100),
  detailSeed: range(shades, "Plate pattern", 349, 0, 65535, ""),
  complexity: range(shades, "Repair coverage", 61, 0, 100),
  driveLight: range(life, "Drive light", 68, 0, 100),
  beacon: range(life, "Eye light", 95, 0, 100),
};
export type HmpControls = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["value"];
};
export type HmpParameters = HmpControls & {
  readonly design: typeof hmpDesign;
};
const keys = Object.keys(schema) as (keyof HmpControls)[];
export const hmpFields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...rest } = schema[key];
  void value;
  return { key, ...rest };
});
export const hmpDefaults = Object.fromEntries(
  keys.map((key) => [key, schema[key].value]),
) as HmpControls;
/** @param field - Invalid control. @returns Never; no clamping of director pins. */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/hmp/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid HMP control",
  );
}
/** @param value - Sparse input or complete serialized assignment.
 * @returns Exact integer/boolean controls. Explicit zero is not omission. */
export function decodeHmpParameters(value: unknown): HmpParameters {
  if (!value || typeof value !== "object" || Array.isArray(value)) reject("");
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) reject("");
  const raw = value as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== hmpDesign : !Object.hasOwn(schema, k)) reject(k);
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
  return { ...(params as HmpControls), design: hmpDesign };
}
