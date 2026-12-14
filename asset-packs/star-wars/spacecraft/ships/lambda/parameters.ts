import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { lambdaDesign } from "./identity";

const gear = "Hull fittings",
  plan = "Hull and fins",
  cockpit = "Flight deck",
  paint = "Paint and finish";
/** @param group - Inspector group. @param label - Caption.
 * @param value - Studio value. @param min - Inclusive lower bound. @param max - Inclusive upper bound.
 * @param step - Editing resolution. @param unit - Display only. @returns Admitted field definition. */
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
const hold = "Cabin and fittings",
  e = "Entry and deployment",
  fields = {
    gear: option("Lower landing supports", false),
    interior: option("Fit passenger bay and flight deck"),
    fold: number(e, "Fold both wings", 0, 0, 100),
    ramp: number(e, "Extend boarding stair", 0, 0, 100),
    wingLength: number(plan, "Outer wing length", 13.1, 11, 15, 0.1, "m"),
    kink: number(plan, "Elbow bend", 22, 17, 27, 1, "°"),
    spread: number(plan, "Flight splay from vertical", 38, 33, 49, 1, "°"),
    cant: number(plan, "Parked tip splay", 1, -4, 9, 1, "°"),
    tip: number(plan, "Wingtip chord", 5.15, 4.1, 6.9, 0.05, "m"),
    sweep: number(plan, "Wingtip setback", 3.15, 2.5, 4.15, 0.05, "m"),
    finHeight: number(plan, "Dorsal fin height", 15.8, 13.4, 18.8, 0.1, "m"),
    finSweep: number(plan, "Dorsal setback", 5.95, 4.1, 6.8, 0.05, "m"),
    finChord: number(plan, "Dorsal tip chord", 4.5, 3.2, 6.25, 0.05, "m"),
    nose: number(plan, "Prow extension", 2.6, 1.85, 3.85, 0.05, "m"),
    beak: number(plan, "Nose width", 3.73, 3.15, 4.4, 0.01, "m"),
    ribs: number(gear, "Hinge ribs per collar", 8, 4, 12, 1, ""),
    panels: option("Inset skin panels"),
    seams: number(gear, "Sail panel rows", 4, 3, 7, 1, ""),
    vents: number(gear, "Aft cooling slots", 12, 6, 20, 1, ""),
    exhaust: number(gear, "Engine emission", 75, 0, 100),
    beacons: option("Tip beacons"),
    treadWidth: number(e, "Boarding width", 1.5, 1.3, 1.62, 0.01, "m"),
    run: number(e, "Deployed run", 5.25, 5.1, 5.45, 0.01, "m"),
    treads: number(e, "Stair treads", 15, 13, 18, 1, ""),
    rails: option("Entry marker lights"),
    auxiliary: number(cockpit, "Auxiliary pairs", 2, 0, 2, 1, ""),
    opacity: number(cockpit, "Windshield opacity", 69, 10, 96),
    seatSlide: number(cockpit, "Front seat slide", 0, -0.12, 0.09, 0.01, "m"),
    instruments: number(cockpit, "Instrument emission", 73, 0, 100),
    screens: number(cockpit, "Displays per station", 3, 2, 5, 1, ""),
    backrest: number(cockpit, "Seat recline", 8, 1, 12, 1, "°"),
    passengers: number(hold, "Seats per side", 6, 0, 7, 1, ""),
    spacing: number(hold, "Passenger aisle width", 2.1, 1.5, 2.36, 0.02, "m"),
    racks: number(hold, "Cargo lids per side", 4, 2, 5, 1, ""),
    lockers: number(hold, "Neck cabinets per side", 3, 1, 5, 1, ""),
    lights: number(hold, "Service lighting", 68, 0, 100),
    wear: number(paint, "Paint wear", 44, 0, 100),
    polish: number(paint, "Lacquer gloss", 31, 0, 100),
    ivory: tint("Hull enamel", 0xd6d5cf),
    grey: tint("Panel enamel", 0xb0afa9),
    primer: tint("Inset primer", 0x818387),
    sand: tint("Interior panelling", 0x77818b),
    gold: tint("Safety markings", 0xebb84a),
    seatColor: tint("Upholstery", 0x3c424b),
    glassColor: tint("Glazing", 0x111826),
    glowColor: tint("Engine glow", 0x82dfff),
  };
export type LambdaControls = { readonly [K in keyof typeof fields]: (typeof fields)[K]["value"] };
export type LambdaParameters = LambdaControls & { readonly design: typeof lambdaDesign };
const keys = Object.keys(fields) as (keyof LambdaControls)[];
export const lambdaFields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...field } = fields[key];
  void value;
  return { key, ...field };
});
export const lambdaDefaults: LambdaControls = Object.fromEntries(
  keys.map((k) => [k, fields[k].value]),
) as LambdaControls;
/** @param key - Failing field. @returns Never. An invalid pose cannot silently become a closed one. */
function reject(key: string): never {
  throw new ContractFault("InvalidRequirement", "/lambda/" + key, "Invalid Lambda T-4a assignment");
}
/** @param input - Sparse director patch or complete stored recipe. @returns Bounded v1 parameters. */
export function decodeLambdaParameters(input: unknown): LambdaParameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  const raw = input as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== lambdaDesign : !Object.hasOwn(fields, k)) reject(k);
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
    // The first riser has less than 1.45 micrometres of relief below
    // 0.001% travel. Treat that as shut: Float32 at deck height cannot
    // encode every tread within this range without collapsing triangles.
    out[k] = k === "ramp" && typeof v === "number" && v < 0.001 ? 0 : v;
  }
  return { ...(out as LambdaControls), design: lambdaDesign };
}
