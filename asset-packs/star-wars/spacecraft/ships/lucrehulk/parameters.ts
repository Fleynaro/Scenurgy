import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { lucrehulkDesign } from "./identity";
const frame = "Assembly",
  saucer = "Ring armour",
  bays = "Hangars",
  bridge = "Core ship",
  gear = "Landing carriage",
  drives = "Afterbody",
  shades = "Surface stocks",
  lamps = "Practical lighting";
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
/** Physical poses use fractions for sub-percent control. The gallery snaps to
 * 0.01 steps, but callers may pass any finite real in the closed interval. */
const pose = (label: string, group: string) => ({
  ...range(group, label, 0, 0, 1, ""),
  step: 0.01,
});
/** Reference lengths below are thousandths of overall beam. This keeps
 * clearances proportional when matching a particular fleet or scenario. */
const schema = {
  diameter: range(frame, "Ring diameter", 1137, 620, 3500, "m"),
  ring: option(frame, "Show carrier ring"),
  core: option(frame, "Show Core Ship"),
  release: pose("Core separation", frame),
  gear: pose("Landing gear deployment", gear),
  legs: range(gear, "Radial stations", 8, 6, 12, ""),
  padReach: range(gear, "Foot circle", 99, 91, 107),
  clearance: range(gear, "Belly clearance", 18, 12, 27),
  shoe: range(gear, "Landing shoe breadth", 100, 75, 126),
  fairingSwing: range(gear, "Fairing travel", 38, 36, 43, "°"),
  radius: range(bridge, "Core radius", 127, 108, 146, "‰"),
  mast: range(bridge, "Command tower rise", 100, 70, 124),
  crossbar: range(bridge, "Aerial spread", 100, 64, 130),
  reflectors: option(bridge, "Core receiver dishes"),
  corePaint: range(bridge, "Core chevron pigment", 0, 0, 100),
  gap: range(saucer, "Angle between arms", 36, 28, 54, "°"),
  inner: range(saucer, "Inner wall radius", 263, 243, 291, "‰"),
  height: range(saucer, "Crown height", 62, 54, 75, "‰"),
  dishes: range(saucer, "Dishes on each shoulder", 4, 0, 6, ""),
  galleryCount: range(saucer, "Inner sectors per arm", 26, 16, 36, ""),
  detailSeed: range(saucer, "Plate layout seed", 739, 0, 65535, ""),
  repairs: range(saucer, "Replacement plates", 54, 0, 100),
  beltPaint: range(saucer, "Fleet arc pigment", 0, 0, 100),
  rays: range(saucer, "Radial bars per arm", 4, 2, 8, ""),
  insignia: option(saucer, "Hexagonal badges", false),
  bayWidth: range(bays, "Mouth width", 54, 40, 61),
  bayHeight: range(bays, "Clear height", 32, 23, 39, "‰"),
  depth: range(bays, "Tunnel length at centre", 130, 84, 171, "‰"),
  claws: range(bays, "Inner docking forks", 3, 1, 4, ""),
  reach: range(bays, "Docking fork reach", 100, 64, 119),
  stripes: range(bays, "Landing markers per side", 8, 3, 12, ""),
  towers: option(drives, "Antenna banks"),
  driveSize: range(drives, "Main drive diameter", 100, 80, 110),
  sockets: range(drives, "Docking collar diameter", 100, 85, 121),
  enamel: tint("Hull enamel", 0xb0afaa),
  repair: tint("Replacement paint", 0x909295),
  trim: tint("Raised flanges", 0x7a8088),
  accent: tint("Fleet livery", 0x244383),
  lens: tint("Bay and gallery beacons", 0x20d2c0),
  signals: tint("Cabin lights", 0xf59535),
  throat: tint("Drive glow", 0x4ecfff),
  wear: range(shades, "Weathering", 59, 0, 100),
  polish: range(shades, "Lacquer gloss", 36, 0, 100),
  beaconLight: range(lamps, "Bay and gallery beacons", 77, 0, 100),
  windowLight: range(lamps, "Portholes", 70, 0, 100),
  driveLight: range(lamps, "Drive output", 88, 0, 100),
};
export type LucrehulkControls = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["value"];
};
export type LucrehulkParameters = LucrehulkControls & {
  readonly design: typeof lucrehulkDesign;
};
const keys = Object.keys(schema) as (keyof LucrehulkControls)[];
export const lucrehulkFields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...rest } = schema[key];
  void value;
  return { key, ...rest };
});
export const lucrehulkDefaults = Object.fromEntries(
  keys.map((key) => [key, schema[key].value]),
) as LucrehulkControls;
/** @param field - Invalid control. @returns Never; no clamping of director pins. */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/lucrehulk/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid Lucrehulk control",
  );
}
/** @param value - Sparse input or complete serialized assignment.
 * @returns Exact numeric/boolean controls. Explicit zero is not omission. */
export function decodeLucrehulkParameters(value: unknown): LucrehulkParameters {
  if (!value || typeof value !== "object" || Array.isArray(value)) reject("");
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) reject("");
  const raw = value as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== lucrehulkDesign : !Object.hasOwn(schema, k)) reject(k);
  const params: Record<string, number | boolean> = {};
  for (const k of keys) {
    const entry = schema[k],
      v = Object.hasOwn(raw, k) ? raw[k] : entry.value;
    if (entry.kind === "toggle") {
      if (typeof v !== "boolean") reject(k);
    } else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      (entry.step === 1 && !Number.isSafeInteger(v)) ||
      v < entry.min ||
      v > entry.max
    )
      reject(k);
    params[k] = v;
  }
  if (!params.ring && !params.core) reject("core");
  return { ...(params as LucrehulkControls), design: lucrehulkDesign };
}
