import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { xWingDesign } from "./identity";

const plan = "Planform",
  cockpit = "Flight deck",
  gear = "Hardware",
  paint = "Paint and finish";
/** @param group - Inspector group. @param label - Field caption.
 * @param value - Studio value. @param min - Inclusive lower limit. @param max - Inclusive upper limit.
 * @param step - Slider precision. @param unit - Display only. @returns Admitted field definition. */
const number = (
  group: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 1,
  unit = "%",
) => ({ group, label, value, min, max, step, unit, kind: "range" as const });
/** @param label - Material channel. @param value - sRGB8. @returns Packed colour control. */
const tint = (label: string, value: number) => ({
  ...number(paint, label, value, 0, 0xffffff, 1, ""),
  display: "color" as const,
});
/** @param label - Hardware description. @param value - Installed at rest. @returns Editor switch. */
const option = (label: string, value = true) => ({
  group: gear,
  label,
  value,
  kind: "toggle" as const,
});
const fields = {
  length: number(plan, "Overall length", 12.5, 10, 15, 0.01, "m"),
  span: number(plan, "Wing span at rest", 11.7, 10, 13.5, 0.01, "m"),
  opening: number(plan, "S-foils · deployment", 100, 0, 100, 0.1),
  spread: number(plan, "S-foils · maximum angle per bank", 13, 8, 18, 0.1, "°"),
  tipChord: number(plan, "Outer chord", 1.56, 1.23, 1.9, 0.01, "m"),
  sweep: number(plan, "Wingtip rake", 0.18, -0.23, 0.55, 0.01, "m"),
  noseWidth: number(plan, "Forward beam", 100, 78, 118),
  noseDrop: number(plan, "Nose droop", 0.14, 0, 0.34, 0.01, "m"),
  engineRadius: number(plan, "Intake radius", 0.55, 0.46, 0.62, 0.01, "m"),
  spires: option("Long wingtip fixtures"),
  engineRibs: number(gear, "Exhaust rings", 5, 2, 9, 1, ""),
  gear: option("Landing gear", false),
  stance: number(gear, "Parked height", 1.78, 1.64, 2.2, 0.01, "m"),
  exhaust: number(gear, "Drive emission", 78, 0, 100),
  collar: option("Dorsal socket surround"),
  canopy: number(cockpit, "Canopy opening", 0, 0, 90, 0.1, "°"),
  frame: number(cockpit, "Canopy strut gauge", 100, 76, 132),
  opacity: number(cockpit, "Glazing opacity", 32, 5, 94),
  interior: option("Fitted pilot station"),
  detailedCockpit: { ...option("Detailed cockpit", false), group: cockpit },
  seatSlide: number(cockpit, "Seat travel", 0, -0.05, 0.1, 0.01, "m"),
  backrest: number(cockpit, "Recline", 11, 5, 16, 1, "°"),
  instruments: number(cockpit, "Instrument lighting", 71, 0, 100),
  bands: number(paint, "Squadron bars", 5, 0, 8, 1, ""),
  stripe: number(paint, "Cheek stripe width", 92, 0, 120),
  markings: option("Wing markings"),
  seams: option("Access panels and piping"),
  bodyColor: tint("Hull enamel", 0xc9c7bb),
  patchColor: tint("Replacement panels", 0x9f9f97),
  paintColor: tint("Squadron markings", 0x972923),
  trimColor: tint("Service stripe", 0xe3b555),
  frameColor: tint("Window frames", 0x4d5258),
  glassColor: tint("Canopy glass", 0x2c3f52),
  seatColor: tint("Seat cushions", 0x4b3e34),
  glowColor: tint("Exhaust tint", 0xff637e),
  wear: number(paint, "Surface wear", 74, 0, 100),
  polish: number(paint, "Lacquer gloss", 33, 0, 100),
};
export type XWingControls = { readonly [K in keyof typeof fields]: (typeof fields)[K]["value"] };
export type XWingParameters = XWingControls & { readonly design: typeof xWingDesign };
const keys = Object.keys(fields) as (keyof XWingControls)[];
export const xWingFields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...field } = fields[key];
  void value;
  return { key, ...field };
});
export const xWingDefaults: XWingControls = Object.fromEntries(
  keys.map((k) => [k, fields[k].value]),
) as XWingControls;
/** @param key - Failing field. @returns Never. An invalid pose cannot silently become a closed one. */
function reject(key: string): never {
  throw new ContractFault("InvalidRequirement", "/xWing/" + key, "Invalid T-65 assignment");
}
/** @param input - Sparse director patch or complete stored recipe. @returns Bounded v1 parameters. */
export function decodeXWingParameters(input: unknown): XWingParameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  const raw = input as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== xWingDesign : !Object.hasOwn(fields, k)) reject(k);
  const out: Record<string, number | boolean> = {};
  for (const k of keys) {
    const s = fields[k],
      v = Object.hasOwn(raw, k) ? raw[k] : s.value;
    if (s.kind === "toggle") {
      if (typeof v !== "boolean") reject(k);
    } else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < s.min ||
      v > s.max ||
      (("display" in s || k === "engineRibs" || k === "bands") && !Number.isInteger(v))
    )
      reject(k);
    out[k] = v;
  }
  return { ...(out as XWingControls), design: xWingDesign };
}
