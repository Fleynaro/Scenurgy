import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { choice, range, flag, colour } from "./fields";
import { powerGroups, powerVisible } from "./power/controls";
import { passengerGroups, passengerVisible } from "./passenger/controls";
import { freightGroups, freightVisible } from "./freight/controls";

/** @param name - Pack-local vocabulary. @returns Qualified catalog symbol. */
export const key = (name: string) => parseSymbol("trains:" + name, "/trains");
export const operation = key("rollingStock"),
  design = key("consist-v1");
export const engines = ["electric", "steam", "tender", "shunter", "diesel", "american"] as const;
export const motor = [
  "commuter",
  "emu",
  "express",
  "metro",
  "tram",
  "monorail",
  "maglev",
  "concept",
] as const;
export const coaches = [
  "coach",
  "sleeper",
  "diner",
  "baggage",
  "doubleDeck",
  "retro",
  ...motor,
] as const;
export const freightKinds = [
  "boxcar",
  "gondola",
  "flatbed",
  "tank",
  "hopper",
  "container",
  "log",
  "autorack",
  "reefer",
] as const;
export const kinds = [...engines, ...coaches, ...freightKinds] as const;
export type Kind = (typeof kinds)[number];
/** A repeated block can itself contain several different vehicle functions.
 * The API also accepts ordered heterogenous groups without the editor's three slots. */
const consist = {
  Formation: {
    kind: choice("Leading stock", ...kinds),
    heads: range("Leading units", 1, 1, 4, 1, ""),
    tender: flag("Tender behind each steam engine", false),
    groupA: choice("Block • first stock", "none", ...kinds),
    countA: range("First stock count", 1, 1, 16, 1, ""),
    groupB: choice("Block • second stock", "none", ...kinds),
    countB: range("Second stock count", 1, 1, 16, 1, ""),
    groupC: choice("Block • third stock", "none", ...kinds),
    countC: range("Third stock count", 1, 1, 16, 1, ""),
    repeats: range(
      "Block repetitions",
      1,
      1,
      16,
      1,
      "×",
      "Maximum 64 units including head and tail",
    ),
    tail: choice("Trailing stock", "none", ...kinds),
    reverseTail: flag("Outward facing tail", true),
    gap: range("Minimum end gap", 0.7, 0.3, 2, 0.05, "m"),
    alignment: choice("Alignment", "straight", "left", "right", "serpentine"),
    curveRadius: range(
      "Minimum radius",
      160,
      60,
      800,
      5,
      "m",
      "Grows to fit a long train without wrapping back onto itself",
    ),
  },
  "Individual car": {
    customCar: flag("Refit one position", false),
    position: range("Car from front", 1, 1, 64, 1, ""),
    customPaint: colour("Car colour", 0x127593),
    customLength: range("Car length", 18, 10, 30, 0.1, "m"),
    turnCar: flag("Turn car around", false),
    customLevel: choice("Independent detail", "inherit", "near", "mid", "far"),
  },
  Dimensions: {
    length: range("Leading unit length", 19, 10, 30, 0.1, "m"),
    carLength: range("Following unit length", 21, 10, 30, 0.1, "m"),
    tenderLength: range("Tender length", 10, 10, 16, 0.1, "m"),
    width: range("Body width", 3, 2.3, 3.5, 0.05, "m"),
    height: range("Body above floor", 2.95, 2.4, 3.7, 0.05, "m"),
    deck: range(
      "Floor above rail",
      1.25,
      1.05,
      1.65,
      0.05,
      "m",
      "Raised if needed for tyre clearance",
    ),
    doubleHeight: range("Two-storey roof height", 4.25, 3.9, 4.8, 0.05, "m"),
    sillDepth: range("Solebar depth", 0.24, 0.16, 0.32, 0.01, "m"),
    crossBeams: range("Floor cross-members", 8, 0, 18, 1, ""),
    equipmentBoxes: range("Underfloor cases", 3, 0, 6, 1, ""),
    brakeReservoir: flag("Air tank", true),
  },
  "Running gear": {
    gauge: range("Track gauge", 1.435, 1, 1.75, 0.001, "m"),
    bogies: range("Bogies", 2, 2, 4, 1, ""),
    axles: range("Axles per bogie", 2, 1, 4, 1, ""),
    axlePitch: range("Axle spacing", 2.3, 1, 3.2, 0.05, "m", "Fits free span and wheel clearance"),
    pivotSpread: range("Bogie spacing", 84, 50, 100),
    wheelDiameter: range("Wheel diameter", 0.88, 0.5, 1.25, 0.01, "m"),
    treadWidth: range("Wheel tread", 0.14, 0.1, 0.2, 0.01, "m"),
    flange: flag("Inner flanges", true),
    brakes: choice("Brakes", "disc", "shoe", "none"),
    sideFrame: choice("Truck frame", "cast", "truss", "plate"),
    axleCap: choice("Axle boxes", "round", "square", "flush"),
    springs: range("Spring coils", 5, 0, 9, 1, ""),
    dampers: flag("Diagonal dampers", true),
    skirts: choice("Wheel screens", "none", "partial", "full"),
    skirtColour: choice("Screen finish", "frame", "body", "secondary"),
    guideWidth: range("Guide beam width", 0.9, 0.65, 1.45, 0.05, "m"),
    liftPods: range("Magnetic pads per side", 6, 3, 12, 1, ""),
  },
  Connections: {
    coupler: choice("Coupler", "knuckle", "automatic", "screw", "bar"),
    buffers: flag("Side buffers", true),
    bufferRadius: range("Buffer head", 0.18, 0.12, 0.28, 0.01, "m"),
    hoses: flag("Brake hoses", true),
    gangway: choice("Gangway", "auto", "open", "bellows", "articulated", "none"),
    gangwayWidth: range("Gangway width", 1.25, 1, 2.1, 0.05, "m"),
    folds: range("Rubber folds", 7, 3, 14, 1, ""),
    gangwaySeal: range("Weather shield", 78, 10, 100),
  },
  "Paint & lettering": {
    era: choice("Design period", "modern", "classic", "future"),
    livery: choice("Livery", "twoTone", "band", "belt", "solid", "swoop", "racing"),
    stripeWidth: range("Stripe thickness", 0.19, 0.04, 0.7, 0.01, "m"),
    stripeHeight: range("Stripe elevation", 38, 12, 78),
    bodyPaint: colour("Enamel", 0xc13432),
    secondaryPaint: colour("Second tone", 0xc6cbd0),
    accentPaint: colour("Stripe", 0xf0c96e),
    roofPaint: colour("Roof", 0x70787e),
    framePaint: colour("Underframe", 0x333840),
    gearPaint: colour("Trucks", 0x474c50),
    seatPaint: colour("Upholstery", 0x345376),
    cargoPaint: colour("Freight", 0x305577),
    glassPaint: colour("Window glass", 0x29465a),
    tint: range("Glass opacity", 49, 15, 90),
    finish: choice("Coating", "gloss", "satin", "metallic", "matte"),
    powered: flag("Lighting", true),
    temperature: choice("Lamp spectrum", "neutral", "warm", "ice"),
    numbering: flag("Fleet numbers", true),
    serial: range("First number", 302, 0, 9999, 1, ""),
    route: range("Route", 28, 0, 999, 1, ""),
    wear: range("Paint wear", 9),
    dirt: range("Brake dust", 12),
    rust: range("Sill corrosion", 6),
  },
} as const;
const groups = { ...consist, ...powerGroups, ...passengerGroups, ...freightGroups };
/** Preserve option literals across each module's independent group map. */
type Merge<U> = (U extends unknown ? (group: U) => void : never) extends (group: infer R) => void
  ? R
  : never;
type Controls = Merge<(typeof groups)[keyof typeof groups]>;
export type TrainParameters = { readonly [K in keyof Controls]: Controls[K]["initial"] };
const controls = Object.assign({}, ...Object.values(groups)) as Controls;
export const defaults = Object.fromEntries(
  Object.entries(controls).map(([name, f]) => [name, f.initial]),
) as TrainParameters;

type When = NonNullable<GalleryField["visibleWhen"]>;
const block = [{ groupA: kinds }, { groupB: kinds }, { groupC: kinds }];
const following = [...block, { tail: kinds }];
const ordinary = kinds.filter((k) => !["steam", "maglev", "monorail"].includes(k));
const wheels = [{ kind: ordinary }];
const painted = [...coaches, ...engines];
const cabOrSaloon = painted.filter((k) => k !== "tender");
const nonSteam = [{ kind: kinds.filter((k) => k !== "steam") }];
const multiple = [...following, { heads: [2, 3, 4] }, { kind: ["steam"], tender: [true] }];
// These predicates already refer to specific positions. In particular,
// two passenger cars separated by a tank do not share a vestibule.
// Empty slots are skipped just as they are when expanding the formation.
const slots = ["kind", "groupA", "groupB", "groupC", "tail"] as const;
const repeated = Array.from({ length: 15 }, (_, i) => i + 2);
/** @returns An OR of adjacent, nonempty passenger pairs in the editor.
 * The repeated block can join its last occupied slot back to its first.
 * A single role can also occupy both sides when its own count exceeds one. */
function enclosedPairs(): When {
  const pairs: Record<string, readonly (string | number)[]>[] = [];
  for (const [i, left] of slots.entries()) {
    const count = ["heads", "countA", "countB", "countC"][i];
    if (count) pairs.push({ [left]: coaches, [count]: i ? repeated : [2, 3, 4] });
    for (const [j, right] of slots.entries()) {
      // Ascending pairs are within one block. Descending and equal
      // positions straddle the repeat seam, never the head or tail.
      const wrap = i >= j;
      if (wrap && (i === 0 || j === 0 || i === 4 || j === 4)) continue;
      const pair: Record<string, readonly (string | number)[]> = {
        [left]: coaches,
        [right]: coaches,
      };
      if (wrap) pair.repeats = repeated;
      for (const [k, slot] of slots.entries()) {
        if (wrap ? k > 0 && k < 4 && (k > i || k < j) : k > i && k < j) pair[slot] = ["none"];
      }
      pairs.push(pair);
    }
  }
  return pairs;
}
const automaticJoins = enclosedPairs().map((q) => ({ ...q, gangway: ["auto"] }));
const bellows = [
  ...automaticJoins,
  ...multiple.map((q) => ({ ...q, gangway: ["bellows", "articulated"] })),
];
const conditions: Partial<Record<keyof TrainParameters, When>> = {
  ...powerVisible,
  ...passengerVisible,
  ...freightVisible,
  tender: [{ kind: ["steam"] }],
  countA: [block[0] ?? {}],
  countB: [block[1] ?? {}],
  countC: [block[2] ?? {}],
  repeats: block,
  reverseTail: [{ tail: kinds }],
  carLength: following,
  tenderLength: [{ kind: ["tender"] }, { kind: ["steam"], tender: [true] }],
  doubleHeight: [{ kind: ["doubleDeck"] }],
  height: [{ kind: kinds.filter((k) => k !== "doubleDeck") }],
  curveRadius: [{ alignment: ["left", "right", "serpentine"] }],
  ...Object.fromEntries(
    Object.keys(consist["Individual car"])
      .filter((k) => k !== "customCar")
      .map((k) => [k, [{ customCar: [true] }]]),
  ),
  ...Object.fromEntries(Object.keys(consist["Running gear"]).map((k) => [k, wheels])),
  gauge: [{ kind: [...ordinary, "steam"] }],
  axlePitch: [{ kind: ordinary, axles: [2, 3, 4] }],
  skirtColour: [{ kind: ordinary, skirts: ["partial", "full"] }],
  guideWidth: [{ kind: ["monorail"] }],
  liftPods: [{ kind: ["maglev"] }],
  bufferRadius: [{ buffers: [true] }],
  gangway: multiple,
  folds: bellows,
  gangwaySeal: bellows,
  gangwayWidth: [
    ...automaticJoins,
    ...multiple.map((q) => ({ ...q, gangway: ["bellows", "open"] })),
  ],
  route: [{ kind: motor }],
  serial: [{ numbering: [true] }],
  temperature: [{ powered: [true] }],
  seatPaint: [{ kind: cabOrSaloon }],
  sillDepth: nonSteam,
  crossBeams: nonSteam,
  equipmentBoxes: wheels,
  brakeReservoir: wheels,
  rust: nonSteam,
  gap: multiple,
  era: [{ kind: painted }],
  glassPaint: [{ kind: [...cabOrSaloon, "autorack"] }],
  tint: [{ kind: [...cabOrSaloon, "autorack"] }],
  cargoPaint: [{ kind: [...freightKinds, "tender"] }],
  livery: [{ kind: painted }],
  stripeWidth: [{ kind: painted, livery: ["belt", "swoop", "racing", "band", "twoTone"] }],
  stripeHeight: [{ kind: painted, livery: ["belt", "swoop", "racing", "band", "twoTone"] }],
};
/** @param name - Section key. @param group - Owning module. @returns OR
 * of applicable roles at all positions. A trailing restaurant behind a
 * steam locomotive must retain its dining controls. Never let a disabled
 * slot leave a stale role in the inspector. */
function visible(name: keyof TrainParameters, group: string): When | undefined {
  const fallback = Object.hasOwn(passengerGroups, group)
    ? coaches
    : Object.hasOwn(freightGroups, group)
      ? freightKinds
      : Object.hasOwn(powerGroups, group)
        ? engines
        : undefined;
  const clauses = conditions[name] ?? (fallback ? [{ kind: fallback }] : undefined);
  // Expanding a predicate that already names positions would allow a
  // dormant tender switch to act on a steam car inside a repeating block.
  if (["tender", "gap", "gangway", "folds", "gangwaySeal", "gangwayWidth"].includes(name))
    return clauses;
  return clauses?.flatMap((clause): When => {
    const { kind, ...rest } = clause;
    if (!kind) return [clause];
    const alternatives: When = slots.map((slot) => ({
      ...rest,
      [slot]: kind,
    }));
    return kind.includes("tender")
      ? [...alternatives, { ...rest, kind: ["steam"], tender: [true] }]
      : alternatives;
  });
}
export const fields: readonly GalleryField[] = Object.entries(groups).flatMap(([group, entries]) =>
  Object.keys(entries).map((name) => {
    const key = name as keyof TrainParameters,
      visibleWhen = visible(key, group);
    return { ...controls[key], key, group, ...(visibleWhen ? { visibleWhen } : {}) };
  }),
);
/** @param field - Untrusted key, escaped as one pointer segment.
 * @returns Never. Reject a contradictory pin or value before computing any meshes.
 */
export function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/trains/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid train parameter",
  );
}
/** @param input - Sparse recipe fields, with an optional exact design pin.
 * @returns Complete assignment in canonical order. No truthiness coercion or implicit clamp.
 */
export function parameters(input: unknown): TrainParameters {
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
