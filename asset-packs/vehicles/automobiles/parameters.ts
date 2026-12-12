import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";

/** @param name - Pack-local vocabulary key. @returns Its checked qualified identity. */
export const key = (name: string) => parseSymbol("automobiles:" + name, "");
export const design = key("road-car-v1");
export const operation = key("modernCar");

/** The catalogue, provider codec and editor all read the same numeric domains.
 * @param label - Inspector text. @param initial - Sparse-request default.
 * @param min - Inclusive lower endpoint. @param max - Inclusive upper endpoint.
 * @param step - Editor and recipe quantum. @param unit - Display unit, omitted for counts.
 * @param help - Explanation for controls whose meaning depends on the surrounding layout.
 * @returns A bounded, typed number descriptor.
 */
function range(
  label: string,
  initial: number,
  min = 0,
  max = 100,
  step = 1,
  unit = "%",
  help = "",
) {
  return { kind: "range" as const, label, initial, min, max, step, unit, help };
}
/** @param label - Printable name. @param initial - Packed 8-bit sRGB.
 * @returns A colour that round-trips as a plain integer through generic recipe storage.
 */
const colour = (label: string, initial: number) => ({
  ...range(label, initial, 0, 0xffffff, 1, "", "24-bit sRGB paint"),
  display: "color" as const,
});
/** @param label - Inspector text. @param initial - Initial switch position. @returns A strict switch. */
const flag = (label: string, initial: boolean) => ({ kind: "toggle" as const, label, initial });
/** @param label - Chooser label. @param choices - Ordered wire IDs, default first.
 * @returns A descriptor whose value type remains the exact union of its options.
 */
function choice<const T extends readonly [string, ...string[]]>(label: string, ...choices: T) {
  return {
    kind: "select" as const,
    label,
    initial: choices[0] as T[number],
    options: choices.map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1).replace(/([A-Z])/gu, " $1"),
    })),
  };
}

// Dimensions are nominal sheet metal dimensions. Envelopes add protruding
// hardware separately. A 10 mm length step and a 5 mm ride step retain the
// proportions of a compact or a tall four-wheel drive at the same precision.
const groups = {
  "Body & proportions": {
    body: choice(
      "Body style",
      "sedan",
      "hatchback",
      "wagon",
      "coupe",
      "suv",
      "offroad",
      "pickup",
      "supercar",
      "van",
    ),
    length: range("Body length", 4.66, 3.5, 5.8, 0.01, "m"),
    width: range("Body width", 1.88, 1.58, 2.18, 0.01, "m"),
    height: range("Roof height", 1.43, 1.17, 2.24, 0.01, "m"),
    doors: choice("Side doors", "four", "two"),
    era: range(
      "Design era",
      76,
      0,
      100,
      1,
      "%",
      "From upright older sheet metal to a forward, swept cabin",
    ),
    aggression: range("Aggression", 65),
    boxiness: range("Square corners", 35),
    beltLine: range("Belt line", 49),
    hoodLength: range("Bonnet length", 50),
    windscreen: range("Windscreen rake", 54),
    rearSlope: range("Rear glass rake", 47),
    roofNarrowing: range("Roof taper", 48),
    haunch: range("Fender muscle", 56),
  },
  "Chassis & stance": {
    clearance: range(
      "Ground clearance",
      145,
      70,
      350,
      5,
      "mm",
      "Road to the main underfloor. Lower aero parts can project below it.",
    ),
    wheelbase: range("Wheelbase", 60, 52, 68, 1, "%", "Share of overall body length"),
    bias: range("Axle bias", 50, 0, 100, 1, "%", "Shift the axles together towards the nose"),
    wheelSize: range(
      "Wheel size",
      47,
      0,
      100,
      1,
      "%",
      "Within the space available under the shoulders",
    ),
    tyreWidth: range("Tyre width", 235, 155, 345, 5, "mm"),
    track: range("Track width", 80, 0, 100, 1, "%", "Move the tyres from inset to flush"),
    flares: choice("Arch trim", "painted", "plain", "rugged", "bolted"),
  },
  "Front end": {
    grille: choice("Grille design", "mesh", "slats", "vertical", "split", "sealed", "utility"),
    grilleWidth: range("Grille width", 57),
    grilleHeight: range("Grille height", 55),
    intake: choice("Bumper intakes", "sport", "smooth", "rally", "classic"),
    plate: flag("Licence plates", true),
  },
  Lighting: {
    lights: choice(
      "Headlamp type",
      "blade",
      "round",
      "twin",
      "matrix",
      "rectangular",
      "boomerang",
      "split",
    ),
    lightSize: range("Headlamp size", 56),
    lampTilt: range("Lamp angle", 62),
    lightBar: flag("Front light strip", false),
    fogLights: flag("Fog lamps", true),
    tailLights: choice("Tail lamp type", "blade", "bar", "rings", "vertical", "block"),
    powered: flag("Lights on", true),
    temperature: choice("Light colour", "daylight", "ice", "halogen", "amber"),
  },
  "Roof & cabin": {
    roof: choice("Roof glazing", "solid", "sunroof", "panorama"),
    roofGear: choice("Roof equipment", "none", "rails", "rack", "lightbar", "box"),
    mirrors: choice("Mirror housings", "normal", "sport", "retro", "camera"),
    interior: choice("Upholstery", "charcoal", "tan", "ivory", "red"),
    windowTrim: choice("Window surround", "black", "chrome", "body"),
    tint: range("Window tint", 47, 10, 90),
    handles: choice("Door handles", "pull", "flush", "chrome", "hidden"),
  },
  "Wheels & brakes": {
    rimStyle: choice("Wheel design", "split", "star", "mesh", "aero", "steel", "turbine"),
    spokes: range("Spoke count", 5, 4, 10, 1, ""),
    rimSize: range("Rim to tyre ratio", 71, 53, 83),
    rimFinish: choice("Wheel finish", "alloy", "graphite", "black", "bronze", "white", "contrast"),
    tread: choice("Tyre tread", "street", "slick", "trail"),
    brakes: choice("Brakes", "sport", "standard", "ceramic"),
    caliperColor: colour("Brake calipers", 0xc73225),
  },
  "Aero & tuning": {
    splitter: flag("Front splitter", false),
    bullBar: flag("Brush guard", false),
    sideSkirts: choice("Sills", "standard", "carbon", "painted", "steps"),
    hoodDetail: choice("Bonnet detail", "plain", "vents", "scoop", "powerBulge"),
    sideVents: flag("Side intakes", false),
    spoiler: choice("Rear aero", "none", "lip", "wing", "track"),
    spoilerHeight: range("Wing height", 45),
    diffuser: flag("Rear diffuser", false),
    exhaust: choice("Tailpipes", "dual", "none", "single", "quad", "centre"),
  },
  "Paint & graphics": {
    paint: colour("Body paint", 0x296293),
    secondary: colour("Contrast paint", 0xeaf0f3),
    finish: choice("Paint finish", "metallic", "gloss", "satin", "matte"),
    livery: choice(
      "Paint layout",
      "solid",
      "roof",
      "lower",
      "stripes",
      "centre",
      "spear",
      "rally",
      "track",
      "blackout",
    ),
    stripeWidth: range("Graphic width", 52),
    trim: choice("Hardware finish", "chrome", "smoke", "black", "contrast"),
  },
} as const;

// The intersection preserves each literal option union while flattening
// display groups. Keys stay unique even when a group is renamed in the UI.
const controls = {
  ...groups["Body & proportions"],
  ...groups["Chassis & stance"],
  ...groups["Front end"],
  ...groups.Lighting,
  ...groups["Roof & cabin"],
  ...groups["Wheels & brakes"],
  ...groups["Aero & tuning"],
  ...groups["Paint & graphics"],
};
export type CarParameters = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["initial"];
};
export const fields: readonly GalleryField[] = Object.entries(groups).flatMap(([group, items]) =>
  Object.keys(items).map((key) => ({ ...controls[key as keyof CarParameters], group, key })),
);
export const defaults = Object.fromEntries(
  Object.entries(controls).map(([k, v]) => [k, v.initial]),
) as CarParameters;

/** @param field - Untrusted key, escaped as one pointer segment.
 * @returns Never. Reject a contradictory pin or value before computing any meshes.
 */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/automobiles/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid road car parameter",
  );
}
/** @param input - Sparse recipe fields, with an optional exact design pin.
 * @returns Complete assignment in canonical order. No truthiness coercion or implicit clamp.
 */
export function parameters(input: unknown): CarParameters {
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
