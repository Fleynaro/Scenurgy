import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { cr90Design } from "./identity";
const shape = "Corvette dimensions",
  nose = "Hammerhead",
  midship = "Service shoulders",
  drives = "Reactor bank",
  shades = "Coatings",
  comms = "Aerials",
  life = "Illumination";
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
/** All linear lengths below belong to a 126.68 m drawing; beam affects
 * the overall stretch while cheek span and engine diameter are local.
 * Length in centimetres preserves the official length without a float
 * slider detent changing precision on roundtrip. */
const schema = {
  length: range(shape, "Length", 12668, 8800, 17600, "cm"),
  beam: range(shape, "Overall beam", 100, 88, 115),
  neck: range(shape, "Neck girth", 100, 86, 112),
  spine: range(shape, "Hull girth", 100, 92, 107),
  bridge: range(nose, "Bridge span", 100, 87, 116),
  taper: range(nose, "End radius", 68, 60, 78),
  fascia: range(nose, "Visor width", 100, 80, 115),
  cheek: range(nose, "Red cheek length", 100, 54, 163),
  sides: range(midship, "Shoulder span", 100, 95, 113),
  domes: range(midship, "Dome height", 100, 66, 128),
  pods: range(midship, "Escape pods per side", 4, 2, 5, ""),
  collar: range(midship, "Dock extension", 100, 95, 112),
  hatch: range(midship, "Dock hatch diameter", 100, 80, 106),
  receiver: option(comms, "Dorsal receiver"),
  dish: range(comms, "Receiver width", 100, 67, 122),
  mast: range(comms, "Mast extension", 100, 80, 130),
  diameter: range(drives, "Sleeve diameter", 100, 90, 105),
  aperture: range(drives, "Throat width", 100, 76, 116),
  ribs: range(drives, "Cowl flutes", 16, 10, 21, ""),
  fan: range(drives, "Radial partitions", 28, 17, 34, ""),
  lines: option(drives, "External pipe harness"),
  stripe: option(drives, "Outer nacelle stripe"),
  paint: tint("Shell enamel", 0xd0cdc3),
  ivory: tint("Service covers", 0xdeddd4),
  trim: tint("Repair panels", 0xa1a2a0),
  accent: tint("Fleet paint", 0x98463d),
  core: tint("Drive cores", 0xff6643),
  glass: tint("Bridge glass", 0x151e28),
  wear: range(shades, "Chipping and weathering", 63, 0, 100),
  gloss: range(shades, "Lacquer gloss", 30, 0, 100),
  complexity: range(shades, "Plate coverage", 70, 0, 100),
  detailSeed: range(shades, "Plate pattern", 1977, 0, 65535, ""),
  driveLight: range(life, "Engine light", 85, 0, 100),
  beacon: range(life, "Service lights", 55, 0, 100),
};
export type Cr90Controls = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["value"];
};
export type Cr90Parameters = Cr90Controls & {
  readonly design: typeof cr90Design;
};
const keys = Object.keys(schema) as (keyof Cr90Controls)[];
export const cr90Fields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...rest } = schema[key];
  void value;
  return { key, ...rest };
});
export const cr90Defaults = Object.fromEntries(
  keys.map((key) => [key, schema[key].value]),
) as Cr90Controls;
/** @param field - Invalid control. @returns Never; no clamping of director pins. */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/cr90/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid corvette control",
  );
}
/** @param value - Sparse input or complete serialized assignment.
 * @returns Exact integer/boolean controls. Explicit zero is not omission. */
export function decodeCr90Parameters(value: unknown): Cr90Parameters {
  if (!value || typeof value !== "object" || Array.isArray(value)) reject("");
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) reject("");
  const raw = value as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== cr90Design : !Object.hasOwn(schema, k)) reject(k);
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
  return { ...(params as Cr90Controls), design: cr90Design };
}
