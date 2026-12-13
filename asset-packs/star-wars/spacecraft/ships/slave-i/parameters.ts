import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { firesprayDesign } from "./identity";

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
const hold = "Hold and ramp",
  fields = {
    gear: option("Landed on base", false),
    interior: option("Generate hold and cockpit"),
    door: number(hold, "Boarding hatch opening", 0, 0, 100, 1),
    stem: number(plan, "Nose length beyond sill", 8.15, 7, 9.9, 0.01, "m"),
    noseWidth: number(plan, "Tip width", 1.3, 1.05, 1.76, 0.01, "m"),
    beam: number(plan, "Skirt beam", 10.2, 9.8, 11.6, 0.01, "m"),
    rimHeight: number(plan, "Keel lip", 0.24, 0.15, 0.3, 0.01, "m"),
    shoulder: number(plan, "Bearing cowl radius", 2.59, 2.45, 2.7, 0.01, "m"),
    span: number(plan, "Stabilizer span", 20.4, 19.5, 22.6, 0.01, "m"),
    wingDrop: number(plan, "Parked tip height", 0.93, 0.86, 1.37, 0.01, "m"),
    wingChord: number(plan, "Outer panel chord", 100, 85, 107),
    louvers: number(gear, "Ribs per foil", 6, 2, 9, 1, ""),
    ribs: number(gear, "Bearing vents", 10, 4, 14, 1, ""),
    nozzle: number(gear, "Twin outlet radius", 0.88, 0.78, 0.97, 0.01, "m"),
    exhaust: number(gear, "Drive emission", 83, 0, 100),
    panels: option("Exterior service panels"),
    tips: option("Nose fixtures"),
    width: number(hold, "Clear boarding width", 2.2, 1.92, 2.44, 0.01, "m"),
    run: number(hold, "Apron run", 5.8, 5.45, 6.75, 0.01, "m"),
    treads: number(hold, "Ramp grip strips", 23, 10, 35, 1, ""),
    lockers: number(hold, "Service cabinets", 4, 2, 6, 1, ""),
    cargo: number(hold, "Tie-down pallets", 2, 0, 3, 1, ""),
    rails: option("Boarding guide lights"),
    ladderWidth: number(hold, "Ladder span", 0.84, 0.68, 0.92, 0.01, "m"),
    lights: number(hold, "Utility lighting", 72, 0, 100),
    hoodWidth: number(cockpit, "Canopy arc", 100, 82, 118),
    opacity: number(cockpit, "Glass opacity", 64, 10, 93),
    seatSlide: number(cockpit, "Pilot seat travel", 0, -0.12, 0.09, 0.01, "m"),
    instruments: number(cockpit, "Instrument lighting", 85, 0, 100),
    screens: number(cockpit, "Indicators per side", 3, 2, 5, 1, ""),
    backrest: number(cockpit, "Seat recline", 9, 1, 13, 1, "°"),
    wear: number(paint, "Paint wear", 85, 0, 100),
    polish: number(paint, "Lacquer gloss", 26, 0, 100),
    sage: tint("Upper enamel", 0xa5a781),
    scarlet: tint("Lower enamel", 0x974438),
    ivory: tint("Primer", 0xe0d7b8),
    sand: tint("Cowl finish", 0x848071),
    gold: tint("Safety bands", 0xe7ad31),
    seatColor: tint("Upholstery", 0x463e3a),
    glassColor: tint("Canopy tint", 0x192534),
    glowColor: tint("Drive colour", 0xffb329),
  };
export type FiresprayControls = {
  readonly [K in keyof typeof fields]: (typeof fields)[K]["value"];
};
export type FiresprayParameters = FiresprayControls & { readonly design: typeof firesprayDesign };
const keys = Object.keys(fields) as (keyof FiresprayControls)[];
export const firesprayFields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...field } = fields[key];
  void value;
  return { key, ...field };
});
export const firesprayDefaults: FiresprayControls = Object.fromEntries(
  keys.map((k) => [k, fields[k].value]),
) as FiresprayControls;
/** @param key - Failing field. @returns Never. An invalid pose cannot silently become a closed one. */
function reject(key: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/firespray/" + key,
    "Invalid Firespray-31 assignment",
  );
}
/** @param input - Sparse director patch or complete stored recipe. @returns Bounded v1 parameters. */
export function decodeFiresprayParameters(input: unknown): FiresprayParameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  const raw = input as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== firesprayDesign : !Object.hasOwn(fields, k)) reject(k);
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
      (("display" in s || s.unit === "") && !Number.isInteger(v))
    )
      reject(k);
    out[k] = v;
  }
  return { ...(out as FiresprayControls), design: firesprayDesign };
}
