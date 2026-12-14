import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { range, flag, choice, colour } from "./fields";
import { bodyGroups } from "./bodies/controls";
import { cabGroups } from "./cab/controls";
import { chassisGroups } from "./chassis/controls";
import { bodyWhen } from "./bodies/visibility";
import { cabWhen } from "./cab/visibility";
import { chassisWhen } from "./chassis/visibility";

/** @param name - Local catalog token. @returns Fully qualified, checked identifier. */
export const key = (name: string) => parseSymbol("trucks:" + name, "/trucks");
export const operation = key("modularTruck"),
  design = key("freight-v1");
const bodies = [
  "flatbed",
  "dropside",
  "tarp",
  "van",
  "reefer",
  "dump",
  "tanker",
  "logging",
  "carrier",
  "tow",
  "mixer",
  "refuse",
  "fire",
  "expedition",
  "container",
  "crane",
] as const;
const loads = [
  "empty",
  "crates",
  "cartons",
  "logs",
  "pipes",
  "lumber",
  "bulk",
  "rubble",
  "drums",
  "coils",
  "cars",
  "blocks",
] as const;
export type BodyKind = "none" | (typeof bodies)[number];
export type CargoKind = (typeof loads)[number];

/** All lengths are pre-scale metres. Dependent dimensions are nominal requests,
 * the layout solver reserves axle, steering and hitch envelopes first. */
const groups = {
  Platform: {
    width: range("Chassis width", 2.48, 1.6, 4, 0.01, "m"),
    scale: range(
      "Vehicle scale",
      1,
      0.65,
      2.5,
      0.05,
      "×",
      "Uniform scale including attachments, wheels and all trailers",
    ),
    cabStyle: choice(
      "Cab architecture",
      "cabover",
      "conventional",
      "snub",
      "streamlined",
      "vintage",
      "forward",
    ),
    cabLength: range(
      "Cab including bonnet",
      2.35,
      1.7,
      5.2,
      0.05,
      "m",
      "Grows to fit the selected seating and berth",
    ),
    cabWidth: range("Cab width", 98, 70, 105),
    cabHeight: range("Cab above frame", 2.1, 1.35, 3.1, 0.05, "m"),
    hoodLength: range("Bonnet length", 1.5, 0.25, 2.4, 0.05, "m"),
    cabGap: range("Cab to body gap", 0.28, 0.22, 1, 0.01, "m"),
    bodyKind: choice("Truck body", "none", ...bodies),
    bodyLength: range(
      "Load platform length",
      5.4,
      1.8,
      10,
      0.05,
      "m",
      "Minimum length, expanded if the axle envelope requires it",
    ),
    bodyWidth: range("Body width", 102, 90, 107),
    bodyHeight: range("Body height", 2.25, 0.9, 3.8, 0.05, "m"),
    cargo: choice("Truck cargo", ...loads),
  },
  "Axle plan": {
    axles: range("Truck axles", 3, 2, 5, 1, ""),
    steerAxles: range("Steering axles", 1, 1, 2, 1, ""),
    drivenAxles: range(
      "Driven axles",
      2,
      1,
      5,
      1,
      "",
      "Counts from the rear and stops at the number of grounded axles",
    ),
    dual: flag("Twin rear tyres", true),
    liftAxle: flag("Raise a non-driven pusher", false),
    liftHeight: range("Pusher lift", 0.12, 0.05, 0.24, 0.01, "m"),
    radius: range("Tyre radius", 0.51, 0.32, 0.76, 0.01, "m"),
    tyreWidth: range(
      "Single tyre width",
      0.29,
      0.19,
      0.46,
      0.01,
      "m",
      "Capped to retain the centre tunnel with twin tyres",
    ),
    wheelbase: range(
      "Axle spread",
      81,
      20,
      100,
      1,
      "%",
      "Share of free frame between front and rear bogies",
    ),
    axleSpacing: range("Bogie pitch", 1.36, 0.85, 2.3, 0.01, "m", "Wheel clearance takes priority"),
    frontOverhang: range("Front axle setback", 1.25, 0.5, 2, 0.05, "m"),
    clearance: range("Frame ground clearance", 0.35, 0.16, 0.85, 0.01, "m"),
    tractorTail: range("Bare frame behind cab", 3.6, 2.3, 6, 0.05, "m"),
  },
  "Coupling & trailer": {
    trailerCount: range("Trailer count", 0, 0, 2, 1, ""),
    trailerKind: choice("First coupling", "semi", "drawbar"),
    trailerBody: choice("Trailer body", ...bodies),
    trailerCargo: choice("Trailer cargo", ...loads),
    trailerLength: range("Trailer length", 12, 3, 14, 0.05, "m"),
    trailerHeight: range("Trailer height", 2.55, 0.9, 3.8, 0.05, "m"),
    trailerWidth: range("Trailer width", 102, 90, 107),
    trailerAxles: range("Trailer axles", 3, 1, 4, 1, ""),
    trailerDual: flag("Twin trailer tyres", true),
    trailerRadius: range("Trailer tyre radius", 0.46, 0.32, 0.76, 0.01, "m"),
    trailerAngle: range("Joint angle", 0, -32, 32, 1, "°"),
    hitchGap: range("Drawbar reach", 1.35, 0.65, 3.5, 0.05, "m"),
    kingpin: range("Kingpin setback", 1.15, 0.7, 1.7, 0.05, "m"),
    landingLegs: flag("Retracted landing gear", true),
    safetyChains: flag("Drawbar chains", true),
  },
  "Second trailer": {
    secondBody: choice("Second body", ...bodies),
    secondCargo: choice("Second cargo", ...loads),
    secondLength: range("Second length", 7, 3, 14, 0.05, "m"),
    secondHeight: range("Second height", 2.15, 0.9, 3.8, 0.05, "m"),
    secondAxles: range("Second axles", 2, 1, 4, 1, ""),
    secondAngle: range("Second joint angle", 0, -32, 32, 1, "°"),
  },
  ...cabGroups,
  ...chassisGroups,
  ...bodyGroups,
  "Finishes & lighting": {
    cabPaint: colour("Cab paint", 0x9a2733),
    bodyPaint: colour("Body paint", 0xdbdcdf),
    framePaint: colour("Frame paint", 0x393c43),
    trailerPaint: colour("Trailer paint", 0x345376),
    secondPaint: colour("Second trailer paint", 0x636978),
    accentPaint: colour("Livery colour", 0xf0dfbb),
    gearPaint: colour("Equipment paint", 0x676f78),
    rimPaint: colour("Wheel paint", 0xbec6c8),
    freightPaint: colour("Cargo paint", 0xd28a31),
    seatPaint: colour("Seat fabric", 0x474850),
    canvasPaint: colour("Curtain colour", 0x42566a),
    glassPaint: colour("Glass colour", 0x294759),
    finish: choice("Top coat", "gloss", "metallic", "satin", "matte"),
    tint: range("Glass tint", 42, 10, 90),
    powered: flag("Lamps on", true),
    lightTemperature: choice("Lamp colour", "neutral", "warm", "ice"),
    wear: range("Surface wear", 10),
    dirt: range("Road dust", 7),
  },
} as const;
const mounted = [{ bodyKind: bodies }],
  first = [{ trailerCount: [1, 2] }],
  second = [{ trailerCount: [2] }];
const open = ["flatbed", "dropside", "logging", "dump", "carrier", "tow"];
const fifth = [{ trailerCount: [1, 2], bodyKind: ["none"], trailerKind: ["semi"] }];
const bar = [
  { trailerCount: [2] },
  { trailerCount: [1], trailerKind: ["drawbar"] },
  { trailerCount: [1], bodyKind: bodies },
];
const conditions: Partial<Record<keyof TruckParameters, GalleryField["visibleWhen"]>> = {
  ...cabWhen,
  ...chassisWhen,
  ...bodyWhen,
  hoodLength: cabWhen.hoodSlope,
  cabGap: mounted,
  bodyWidth: mounted,
  bodyLength: mounted,
  bodyHeight: mounted,
  cargo: [{ bodyKind: open }],
  tractorTail: [{ bodyKind: ["none"] }],
  liftHeight: [{ liftAxle: [true] }],
  trailerKind: [{ trailerCount: [1, 2], bodyKind: ["none"] }],
  trailerCargo: [{ trailerCount: [1, 2], trailerBody: open }],
  trailerBody: first,
  trailerLength: first,
  trailerHeight: first,
  trailerWidth: first,
  trailerAxles: first,
  trailerDual: first,
  trailerRadius: first,
  trailerAngle: first,
  hitchGap: bar,
  safetyChains: bar,
  kingpin: fifth,
  landingLegs: fifth,
  secondBody: second,
  secondCargo: [{ trailerCount: [2], secondBody: open }],
  secondLength: second,
  secondHeight: second,
  secondAxles: second,
  secondAngle: second,
  rimPaint: [{ rimFinish: ["painted"] }],
  trailerPaint: first,
  secondPaint: second,
  lightTemperature: [{ powered: [true] }],
};
/** Convert the union of named control sections to a single flat record,
 * preserving literal option unions across the independently owned modules. */
type Merge<U> = (U extends unknown ? (group: U) => void : never) extends (group: infer R) => void
  ? R
  : never;
type Controls = Merge<(typeof groups)[keyof typeof groups]>;
export type TruckParameters = { readonly [K in keyof Controls]: Controls[K]["initial"] };
const controls = Object.assign({}, ...Object.values(groups)) as Controls;
export const fields: readonly GalleryField[] = Object.entries(groups).flatMap(([group, entries]) =>
  Object.keys(entries).map((name) => {
    const key = name as keyof TruckParameters,
      visibleWhen = conditions[key];
    return { ...controls[key], key, group, ...(visibleWhen ? { visibleWhen } : {}) };
  }),
);
export const defaults = Object.fromEntries(
  Object.entries(controls).map(([name, field]) => [name, field.initial]),
) as TruckParameters;
/** @param field - Untrusted key, escaped as one pointer segment.
 * @returns Never. Reject a contradictory pin or value before computing any meshes.
 */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/trucks/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid truck parameter",
  );
}
/** @param input - Sparse recipe fields, with an optional exact design pin.
 * @returns Complete assignment in canonical order. No truthiness coercion or implicit clamp.
 */
export function parameters(input: unknown): TruckParameters {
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
