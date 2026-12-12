import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { range, colour, flag, choice } from "./fields";
import { groups as cabin, conditions as cabinWhen } from "./fuselage/controls";
import { groups as foils, conditions as foilWhen } from "./foils/controls";
import { groups as power, conditions as powerWhen } from "./power/controls";

/** @param name - A local design token. @returns Its checked catalog spelling. */
export const key = (name: string) => parseSymbol("aircraft:" + name, "/aircraft");
export const operation = key("civilAircraft"),
  design = key("airframe-v1");

/** Dimensions describe the unadorned shell. The span includes the hidden
 * carry-through at the centreline and excludes folded tip devices. */
const groups = [
  {
    id: "layout",
    label: "Airframe",
    fields: {
      family: choice(
        "Aircraft family",
        "airplane",
        "rotorcraft",
        "multirotor",
        "tiltrotor",
        "glider",
        "flyingWing",
        "airship",
      ),
      era: choice("Production era", "modern", "pioneer", "classic", "future"),
      length: range("Body length", 38, 0.2, 95, 0.01, "m"),
      width: range("Maximum beam", 3.8, 0.1, 24, 0.01, "m"),
      height: range("Body depth", 4, 0.1, 25, 0.01, "m"),
      span: range("Span before tip devices", 36, 0.2, 120, 0.01, "m"),
      futurism: range("Pearlescent sheen", 8),
    },
  },
  ...cabin,
  ...foils,
  ...power,
  {
    id: "undercarriage",
    label: "Landing gear",
    fields: {
      gear: choice("Undercarriage", "wheels", "fixed", "floats", "skids", "amphibious", "none"),
      extension: range("Gear extension", 100),
      ride: range(
        "Belly clearance",
        39,
        10,
        140,
        1,
        "% height",
        "The propeller and nacelle envelopes may require longer legs.",
      ),
      stance: choice("Truck arrangement", "tricycle", "taildragger", "bicycle", "quad"),
      mainPairs: range("Main legs per side", 1, 1, 3, 1, ""),
      bogie: range("Axles per main leg", 1, 1, 4, 1, ""),
      twin: flag("Dual main tyres", true),
      noseTwin: flag("Dual steering tyres", true),
      wheelSize: range("Main tyre diameter", 27, 9, 64, 1, "% height"),
      tyreAspect: range("Tread width", 32, 14, 48, 1, "% diameter"),
      noseSize: range("Steering wheel diameter", 69, 38, 100, 1, "% main"),
      track: range("Main track", 164, 55, 390, 1, "% width"),
      mainStation: range("Main gear from nose", 55, 18, 81),
      noseStation: range("Steering gear from nose", 12, 5, 40),
      rake: range("Strut rake", 8, -15, 25, 1, "°"),
      legGauge: range("Oleo diameter", 16, 9, 36, 1, "% tyre"),
      gearDoors: flag("Bay doors", true),
      wheelSpats: flag("Wheel fairings", false),
      landingLights: flag("Taxi lamps", true),
      brakeHoles: range("Wheel hub holes", 6, 0, 12, 1, ""),
      floatLength: range("Float length", 77, 44, 108, 1, "% length"),
      floatBeam: range("Float beam", 38, 19, 65, 1, "% width"),
      floatTrack: range("Float centres", 158, 90, 260, 1, "% width"),
      floatBow: range("Bow rise", 31, 10, 65, 1, "% beam"),
      skidLength: range("Runner length", 54, 24, 93, 1, "% length"),
      skidTrack: range("Runner track", 128, 65, 240, 1, "% width"),
      skidGauge: range("Runner diameter", 4, 2, 10, 1, "% height"),
    },
  },
  {
    id: "finishes",
    label: "Coatings and optics",
    fields: {
      skinPaint: colour("Airframe paint", 0xf2f3f5),
      bellyPaint: colour("Belly paint", 0xb3c1cd),
      accentPaint: colour("Insignia colour", 0x16478d),
      stripePaint: colour("Band colour", 0x40bad6),
      tailPaint: colour("Fin colour", 0x16478d),
      wingPaint: colour("Wing paint", 0xd3d9df),
      enginePaint: colour("Cowling paint", 0xe3e7ee),
      propPaint: colour("Blade coating", 0x22282e),
      seatPaint: colour("Upholstery", 0x385678),
      linerPaint: colour("Interior trim", 0xe1ddd2),
      cargoPaint: colour("Freight finish", 0xbb8a54),
      glassPaint: colour("Windshield tint", 0x102c46),
      finish: choice("Surface finish", "enamel", "polished", "composite", "canvas", "satin"),
      tint: range("Glazing opacity", 77, 8, 96),
      powered: flag("Illuminate lamps", true),
      lumens: range("Lamp intensity", 80),
      wear: range("Coating wear", 5),
      dirt: range("Dirt deposits", 3),
      grain: range("Weathering scale", 100, 10, 400),
    },
  },
] as const;
const ground = [{ gear: ["wheels", "fixed", "skids", "floats", "amphibious"] }],
  wheels = [{ gear: ["wheels", "fixed", "amphibious"] }],
  retract = [{ gear: ["wheels", "amphibious"] }],
  floats = [{ gear: ["floats", "amphibious"] }],
  skids = [{ gear: ["skids"] }];
const conditions: Partial<Record<keyof AircraftParameters, GalleryField["visibleWhen"]>> = {
  ...cabinWhen,
  ...foilWhen,
  ...powerWhen,
  ride: ground,
  extension: retract,
  gearDoors: retract,
  stance: wheels,
  mainPairs: wheels,
  bogie: wheels,
  twin: wheels,
  noseTwin: wheels,
  wheelSize: wheels,
  tyreAspect: wheels,
  noseSize: wheels,
  track: wheels,
  mainStation: wheels,
  noseStation: wheels,
  rake: wheels,
  legGauge: wheels,
  wheelSpats: wheels,
  landingLights: wheels,
  brakeHoles: wheels,
  floatLength: floats,
  floatBeam: floats,
  floatTrack: floats,
  floatBow: floats,
  skidLength: skids,
  skidTrack: skids,
  skidGauge: skids,
  lumens: [{ powered: [true] }],
};
/** The editors share a flat recipe. Intersecting each section preserves
 * literal choice unions and catches incompatible repeated field names. */
type Merge<U> = (U extends unknown ? (group: U) => void : never) extends (group: infer R) => void
  ? R
  : never;
type Controls = Merge<(typeof groups)[number]["fields"]>;
export type AircraftParameters = { readonly [K in keyof Controls]: Controls[K]["initial"] };
const controls = Object.assign({}, ...groups.map((g) => g.fields)) as Controls;
export const fields: readonly GalleryField[] = groups.flatMap((group) =>
  Object.keys(group.fields).map((name) => {
    const key = name as keyof Controls,
      visibleWhen = conditions[key];
    return { ...controls[key], key, group: group.label, ...(visibleWhen ? { visibleWhen } : {}) };
  }),
);
export const defaults = Object.fromEntries(
  Object.entries(controls).map(([name, field]) => [name, field.initial]),
) as AircraftParameters;
/** @param field - Untrusted key, escaped as one pointer segment.
 * @returns Never. Reject a contradictory pin or value before computing any meshes.
 */
function reject(field: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/aircrafts/" + field.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid aircraft parameter",
  );
}
/** @param input - Sparse recipe fields, with an optional exact design pin.
 * @returns Complete assignment in canonical order. No truthiness coercion or implicit clamp.
 */
export function parameters(input: unknown): AircraftParameters {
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
  // A twin-boom tail has no centre mount. The inboard wing bays supply both spars.
  if (result.tailType === "twinBoom" && result.wingLayout === "none") reject("tailType");
  return result;
}
