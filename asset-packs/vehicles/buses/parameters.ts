import { infoGroups, infoWhen } from "./information-controls";
import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { range, flag, choice, colour } from "./fields";
import { sideGroups, sideWhen } from "./sides/controls";
import { interiorGroups, interiorWhen } from "./interior/controls";
import { endGroups, endWhen } from "./ends/controls";
import { platformGroups } from "./platform";
/** @param name - Stable local token. @returns Checked family symbol. */
export const key = (name: string) => parseSymbol("buses:" + name, "/buses");
export const operation = key("passengerBus"),
  design = key("passenger-v1");
/** The editor and the sparse decoder are views of one declaration. */
const groups = {
  ...platformGroups,
  ...endGroups,
  ...sideGroups,
  ...infoGroups,
  ...interiorGroups,
  "Road equipment": {
    rimStyle: choice("Wheel centre", "vented", "dish", "spoke", "aero"),
    rimSize: range("Rim diameter", 58, 48, 66),
    rimVents: range("Wheel ports", 10, 5, 12, 1, ""),
    lugCount: range("Wheel studs", 10, 6, 10, 1, ""),
    hubStyle: choice("Hub finish", "cap", "planetary", "flush"),
    tread: choice("Tread pattern", "highway", "mixed", "quarry"),
    brakes: choice("Brake hardware", "disc", "drum"),
    suspension: choice("Suspension", "air", "leaf", "coil"),
    mudflaps: flag("Mudflaps", true),
    exhaust: choice("Tailpipe", "none", "left", "right", "pair"),
  },
  "Roof modules": {
    hvac: range("Air conditioning units", 1, 0, 3, 1, ""),
    fanCount: range("Fans per unit", 2, 1, 4, 1, ""),
    hatches: range("Escape hatches", 1, 0, 3, 1, ""),
    roofGear: choice("Roof equipment", "none", "battery", "collectors", "rack", "solar", "dome"),
    moduleHeight: range("Module height", 0.24, 0.14, 0.42, 0.01, "m"),
    equipmentWidth: range("Roof plant width", 68, 40, 86),
    batteryPacks: range("Battery cassettes", 4, 1, 8, 1, ""),
    poleAngle: range("Collector elevation", 19, 3, 42, 1, "°"),
    poleLength: range("Collector reach", 5.4, 3, 6.2, 0.1, "m"),
    rackBars: range("Luggage crossbars", 7, 3, 12, 1, ""),
    roofFairing: flag("Side fairings", false),
    antenna: choice("Roof aerial", "none", "whip", "fin", "beacon", "lidar"),
  },
  "Paint and glass": {
    bodyPaint: colour("Panel paint", 0x2083c6),
    accentPaint: colour("Contrast paint", 0x133a62),
    stripePaint: colour("Belt colour", 0xb7f1ff),
    roofPaint: colour("Roof coating", 0xe1e6eb),
    rimPaint: colour("Rim paint", 0xb3bdc6),
    glassPaint: colour("Glazing colour", 0x193348),
    finish: choice("Top coat", "gloss", "metallic", "satin", "matte"),
    tint: range("Glazing opacity", 29, 8, 86),
    powered: flag("Lamps on", true),
    lightTemperature: choice("Light colour", "neutral", "warm", "ice"),
    wear: range("Paint wear", 4),
    dirt: range("Road dust", 6),
  },
  "Passenger colours": {
    seatPaint: colour("Upholstery colour", 0x175694),
    fabricPaint: colour("Seat inserts", 0x58a6b8),
    trimPaint: colour("Interior finish", 0xd7d5c5),
    railPaint: colour("Grab rails colour", 0xffba12),
    floorPaint: colour("Floor colour", 0x515967),
    curtainPaint: colour("Curtain colour", 0x8b3349),
    ceilingPaint: colour("Headlining", 0xeeeae0),
  },
} as const;
const articulated = [{ sections: [2, 3] }],
  last = [{ sections: [3] }];
// Build decimal choices from integer ticks. Repeatedly adding 0.05
// accumulates enough error to break strict inspector equality.
const bonnet = [{ hoodLength: Array.from({ length: 52 }, (_, i) => (i + 1) / 20) }];
const poles = [{ roofGear: ["collectors"] }];
const conditions: Partial<Record<keyof BusParameters, GalleryField["visibleWhen"]>> = {
  ...sideWhen,
  ...infoWhen,
  ...interiorWhen,
  ...endWhen,
  secondLength: articulated,
  thirdLength: last,
  trailerAxles: articulated,
  firstAngle: articulated,
  secondAngle: last,
  jointLength: articulated,
  folds: articulated,
  foldDepth: articulated,
  jointStyle: articulated,
  jointRibs: articulated,
  hoodWidth: bonnet,
  hoodSlope: bonnet,
  hoodCrown: bonnet,
  hoodVents: bonnet,
  fanCount: [{ hvac: [1, 2, 3] }],
  batteryPacks: [{ roofGear: ["battery"] }],
  poleAngle: poles,
  poleLength: poles,
  rackBars: [{ roofGear: ["rack"] }],
  lightTemperature: [{ powered: [true] }],
};
/** Convert the union of named control sections to a single flat record,
 * preserving literal option unions across the independently owned modules. */
type Merge<U> = (U extends unknown ? (group: U) => void : never) extends (group: infer R) => void
  ? R
  : never;
type Controls = Merge<(typeof groups)[keyof typeof groups]>;
export type BusParameters = { readonly [K in keyof Controls]: Controls[K]["initial"] };
const controls = Object.assign({}, ...Object.values(groups)) as Controls;
export const fields: readonly GalleryField[] = Object.entries(groups).flatMap(([group, entries]) =>
  Object.keys(entries).map((name) => {
    const key = name as keyof BusParameters,
      visibleWhen = conditions[key];
    return { ...controls[key], key, group, ...(visibleWhen ? { visibleWhen } : {}) };
  }),
);
export const defaults = Object.fromEntries(
  Object.entries(controls).map(([name, field]) => [name, field.initial]),
) as BusParameters;
/** @param field - Untrusted key, escaped as one pointer segment.
 * @returns Never. Reject a contradictory pin or value before computing any meshes.
 */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/buses/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid bus parameter",
  );
}
/** @param input - Sparse recipe fields, with an optional exact design pin.
 * @returns Complete assignment in canonical order. No truthiness coercion or implicit clamp.
 */
export function parameters(input: unknown): BusParameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  const result = { ...defaults };
  for (const k of Object.keys(input)) {
    const v: unknown = Reflect.get(input, k);
    if (k === "design" && v === design) continue;
    if (!Object.hasOwn(controls, k)) reject(k);
    const f = controls[k as keyof typeof controls];
    if (f.kind === "toggle") {
      if (typeof v !== "boolean") reject(k);
    } else if (f.kind === "select") {
      if (!f.options.some((o) => o.value === v)) reject(k);
    } else {
      if (typeof v !== "number" || !Number.isFinite(v) || v < f.min || v > f.max) reject(k);
      // Decimal metres acquire binary rounding error on subtraction. This tolerance
      // is one millionth of the editor tick, far below a physical drawing interval.
      const n = (v - f.min) / f.step;
      if (Math.abs(n - Math.round(n)) > 1e-6) reject(k);
    }
    Reflect.set(result, k, v);
  }
  return result;
}
