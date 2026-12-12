import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import { choice, colour, flag, range } from "../fabrication/fields";

/** @param local - Edition-local token. @returns A checked catalog symbol. */
export const key = (local: string) => parseSymbol("motorcycles:" + local, "/motorcycles");
export const operation = key("modularMotorcycle"),
  design = key("road-and-trail-v1");

/** All linear dimensions below precede uniform scale. Wheel widths, fork
 * diameters and sheet thicknesses use mm: a 1 mm tick should not round away
 * in the inspector. Heights and pitches are minimums wherever the indicated
 * clearance can push them outwards. These are component controls, not named
 * silhouettes: changing the engine never silently swaps the body or wheels. */
const groups = {
  "Frame & stance": {
    scale: range("Vehicle scale", 1, 0.5, 2, 0.05, "×"),
    wheelbase: range(
      "Wheelbase",
      1.43,
      1.02,
      2.35,
      0.01,
      "m",
      "Expands for tyre envelopes, the drive bay and steering head.",
    ),
    clearance: range("Sump clearance", 0.16, 0.09, 0.34, 0.01, "m"),
    frame: choice("Frame structure", "trellis", "cradle", "twinSpar", "stepThrough", "spine"),
    railSize: range("Frame tube diameter", 32, 20, 55, 1, "mm"),
    rake: range("Fork angle from vertical", 25, 8, 48, 1, "°"),
    neckHeight: range(
      "Steering head height",
      0.96,
      0.68,
      1.28,
      0.01,
      "m",
      "Raised above the front wheel and mudguard.",
    ),
    fork: choice("Front suspension", "inverted", "telescopic", "springer", "girder"),
    legSize: range("Stanchion diameter", 44, 26, 76, 1, "mm"),
    forkGaiters: flag("Accordion gaiters", false),
    swing: choice("Swingarm", "twin", "single", "triangular"),
    shock: choice("Rear suspension", "monoshock", "twin", "rigid"),
    coilCount: range("Spring turns", 9, 4, 15, 1, ""),
    crashBars: flag("Engine protection bars", false),
    skid: flag("Sump armour", true),
    footrest: choice("Foot controls", "mid", "rearSet", "forward", "boards"),
    stand: choice("Parking stand", "side", "centre", "none"),
  },
  "Tyres & rims": {
    frontRadius: range("Front outer radius", 0.31, 0.2, 0.43, 0.005, "m"),
    rearRadius: range("Rear outer radius", 0.32, 0.2, 0.43, 0.005, "m"),
    frontWidth: range("Front section width", 120, 70, 230, 5, "mm"),
    rearWidth: range("Rear section width", 175, 80, 350, 5, "mm"),
    frontRim: range("Front rim / tyre radius", 70, 52, 81),
    rearRim: range("Rear rim / tyre radius", 68, 52, 81),
    tread: choice("Tread pattern", "road", "slick", "blocks", "trail"),
    blockCount: range("Tread courses", 32, 16, 56, 2, ""),
    whitewall: range("Whitewall width", 0, 0, 90),
    wheel: choice("Wheel construction", "cast", "wire", "split", "disc", "turbine"),
    spokes: range("Cast spoke count", 5, 3, 14, 1, ""),
    wirePairs: range("Crossed wire pairs", 18, 8, 32, 1, ""),
    spokeSweep: range("Spoke sweep", 16, -45, 45, 1, "°"),
    rimStripe: flag("Rim pinstripe", true),
    frontBrake: choice("Front brake", "twinDisc", "disc", "drum"),
    rearBrake: choice("Rear brake", "disc", "drum"),
    rotorSize: range("Rotor / rim radius", 68, 45, 82),
    drilled: flag("Drilled rotor pattern", true),
  },
  "Engine & transmission": {
    engine: choice("Power unit", "parallel", "single", "vee", "boxer", "electric"),
    cylinders: range("Inline cylinders", 2, 2, 6, 1, ""),
    bankAngle: range("Included V angle", 55, 32, 100, 1, "°"),
    engineWidth: range("Crankcase width", 0.35, 0.21, 0.52, 0.01, "m"),
    cylinderFins: range("Cooling fins", 7, 0, 12, 1, ""),
    airFilter: choice("Intake cover", "round", "box", "none"),
    radiator: flag("Radiator core", true),
    batteryRibs: range("Battery cooling channels", 6, 2, 12, 1, ""),
    drive: choice("Final drive", "chain", "belt", "shaft"),
    exhaust: choice("Silencer routing", "single", "twin", "high", "staggered", "belly", "none"),
    canLength: range("Muffler length", 0.44, 0.2, 0.74, 0.01, "m"),
    canDiameter: range("Muffler diameter", 104, 60, 158, 2, "mm"),
    heatShield: flag("Slotted heat guard", true),
  },
  "Tank & armour": {
    sideCovers: choice("Underseat panels", "sculpted", "open", "swept", "enclosed"),
    coverDepth: range("Underseat panel depth", 0.18, 0.08, 0.36, 0.01, "m"),
    tank: choice("Tank profile", "sculpted", "teardrop", "flat", "faceted", "none"),
    tankWidth: range("Fuel or cover width", 0.39, 0.21, 0.64, 0.01, "m"),
    tankRise: range("Tank crown height", 0.19, 0.06, 0.33, 0.01, "m"),
    cap: flag("Filler cap", true),
    pad: flag("Knee grip inserts", false),
    fairing: choice("Body coverage", "open", "cheeks", "half", "full", "apron", "canopy"),
    fairingWidth: range("Cowl width", 0.51, 0.32, 0.76, 0.01, "m"),
    noseReach: range("Nose extension", 0.14, 0.03, 0.42, 0.01, "m"),
    noseDrop: range("Nose droop", 0.04, -0.06, 0.19, 0.01, "m"),
    vents: range("Cooling slits per side", 3, 0, 7, 1, ""),
    wings: flag("Aero winglets", false),
    graphics: choice("Graphics", "slash", "solid", "coachline", "split"),
    frontGuard: choice("Front mudguard", "hugger", "deep", "high", "blade", "shroud", "none"),
    rearGuard: choice("Rear mudguard", "hugger", "deep", "blade", "none"),
    guardGap: range("Mudguard clearance", 24, 12, 60, 2, "mm"),
    guardTrim: flag("Mudguard edge bead", false),
  },
  "Seating & tail": {
    seatHeight: range(
      "Rider saddle height",
      0.8,
      0.56,
      1.08,
      0.01,
      "m",
      "Lower bound above the axle, rear mudguard and drive unit.",
    ),
    seatWidth: range("Saddle width", 0.31, 0.2, 0.49, 0.01, "m"),
    saddle: choice("Saddle form", "step", "flat", "bucket", "sprung"),
    seatLength: range("Rider cushion length", 0.38, 0.26, 0.54, 0.01, "m"),
    quilting: range("Saddle ribs", 6, 0, 16, 1, ""),
    tail: choice("Rear body", "raised", "tracker", "fastback", "bobbed", "pod"),
    tailRise: range("Tail kick", 0.12, 0, 0.28, 0.01, "m"),
    tailLength: range("Tail overhang", 0.08, -0.14, 0.35, 0.01, "m"),
    passenger: flag("Pillion seat and pegs", true),
    backrest: flag("High backrest", false),
    grabRail: flag("Passenger handrails", false),
    numberPlate: flag("Registration plate", true),
  },
  Cockpit: {
    bar: choice("Handlebars", "riser", "clipOn", "ape", "drag", "enclosed"),
    barWidth: range("Grip span", 0.76, 0.52, 1.18, 0.01, "m"),
    barRise: range("Rise above clamp", 0.12, 0, 0.45, 0.01, "m"),
    pullback: range("Grip pullback", 0.13, 0.02, 0.34, 0.01, "m"),
    guards: flag("Hand protectors", false),
    mirrors: choice("Rear view mirrors", "oval", "angular", "barEnd", "none"),
    mirrorReach: range("Mirror stalk length", 0.16, 0.08, 0.28, 0.01, "m"),
    instruments: choice("Instrument cluster", "digital", "twin", "dial", "none"),
    screen: choice("Wind protection", "none", "fly", "touring", "bubble"),
    screenHeight: range("Screen height", 0.34, 0.12, 0.65, 0.01, "m"),
    screenSlope: range("Screen angle from vertical", 28, 5, 56, 1, "°"),
    tint: range("Screen tint", 38, 10, 88),
  },
  Lighting: {
    headlamp: choice("Headlight shape", "round", "paired", "strip", "projectors", "shield", "none"),
    lampSize: range("Headlight diameter", 172, 98, 242, 2, "mm"),
    runningLights: flag("Daylight surround", true),
    spots: flag("Auxiliary spotlights", false),
    blinkers: flag("Turn signals", true),
    tailLight: choice("Rear lighting", "bar", "round", "pair", "none"),
    powered: flag("Lamps powered", true),
    lightColour: colour("Headlight colour", 0xeff7ff),
    glow: range("Emission strength", 125, 30, 240, 5, "%"),
  },
  "Touring & sidecar": {
    luggage: choice("Side luggage", "none", "saddlebags", "hardCases", "integrated"),
    caseWidth: range("Case width", 0.21, 0.13, 0.35, 0.01, "m"),
    caseHeight: range("Case height", 0.32, 0.21, 0.48, 0.01, "m"),
    rack: flag("Rear carrier", false),
    topBox: flag("Top trunk", false),
    trunkWidth: range("Trunk width", 0.49, 0.34, 0.75, 0.01, "m"),
    sidecar: choice("Outrigger", "none", "left", "right"),
    pod: choice("Outrigger shell", "passenger", "cargo", "streamlined"),
    podWidth: range("Outrigger width", 0.58, 0.44, 0.72, 0.01, "m"),
    podLength: range("Outrigger length", 1.45, 1.14, 1.8, 0.01, "m"),
    podScreen: flag("Outrigger windshield", true),
    spare: flag("Outrigger spare wheel", false),
  },
  "Paint & trim": {
    paint: colour("Body lacquer", 0xb72825),
    accent: colour("Graphic paint", 0xefe9d7),
    framePaint: colour("Frame paint", 0x80201b),
    rimPaint: colour("Wheel finish", 0x363b41),
    coilPaint: colour("Spring colour", 0xe7a229),
    brakePaint: colour("Caliper paint", 0xbd3022),
    seatPaint: colour("Upholstery", 0x393432),
    enginePaint: colour("Engine alloy", 0x5a5c60),
    trimPaint: colour("Metal trim", 0xd5dce1),
    forkPaint: colour("Fork anodising", 0xc29142),
    glassPaint: colour("Windshield colour", 0x405868),
    finish: choice("Top coat", "gloss", "matte", "metallic", "satin"),
    patina: range("Paint wear", 3),
  },
} as const;

/** Intersect the distinct field names without widening literal option unions.
 * The inferred wire type and the inspector always use the same defaults. */
type Merge<U> = (U extends unknown ? (group: U) => void : never) extends (group: infer R) => void
  ? R
  : never;
type Controls = Merge<(typeof groups)[keyof typeof groups]>;
export type MotorcycleParameters = { readonly [K in keyof Controls]: Controls[K]["initial"] };
const controls = Object.assign({}, ...Object.values(groups)) as Controls;
const combustion = ["parallel", "single", "vee", "boxer"];
const cans = [{ engine: combustion, exhaust: ["single", "twin", "high", "staggered", "belly"] }];
const body = [{ fairing: ["cheeks", "half", "full", "apron", "canopy"] }];
const cowl = [{ fairing: ["half", "full", "apron", "canopy"] }];
const screen = [{ screen: ["fly", "touring", "bubble"] }];
const glass = [...screen, { sidecar: ["left", "right"], podScreen: [true] }];
const cases = [{ luggage: ["saddlebags", "hardCases", "integrated"] }];
const pod = [{ sidecar: ["left", "right"] }];
const brake = [{ frontBrake: ["twinDisc", "disc"] }, { rearBrake: ["disc"] }];
const cast = [{ wheel: ["cast", "split", "turbine"] }];
const spring = [{ shock: ["monoshock", "twin"] }, { fork: ["springer"] }];
// Hidden values remain checked and round-trip in saves, but only installed
// components emit geometry. Switching to a motor does not delete the
// silencer preference, or leave a fictitious tailpipe in semantic vision.
const when: Partial<Record<keyof MotorcycleParameters, GalleryField["visibleWhen"]>> = {
  spokes: cast,
  wirePairs: [{ wheel: ["wire"] }],
  spokeSweep: cast,
  blockCount: [{ tread: ["road", "blocks", "trail"] }],
  rotorSize: brake,
  drilled: brake,
  brakePaint: brake,
  coilCount: spring,
  coilPaint: spring,
  cylinders: [{ engine: ["parallel"] }],
  bankAngle: [{ engine: ["vee"] }],
  cylinderFins: [{ engine: combustion }],
  batteryRibs: [{ engine: ["electric"] }],
  airFilter: [{ engine: combustion }],
  exhaust: [{ engine: combustion }],
  canLength: cans,
  canDiameter: cans,
  heatShield: cans,
  coverDepth: [{ sideCovers: ["sculpted", "swept", "enclosed"] }],
  tankWidth: [{ tank: ["sculpted", "teardrop", "flat", "faceted"] }],
  tankRise: [{ tank: ["sculpted", "teardrop", "flat", "faceted"] }],
  cap: [{ tank: ["sculpted", "teardrop", "flat", "faceted"], engine: combustion }],
  pad: [{ tank: ["sculpted", "teardrop", "flat", "faceted"] }],
  fairingWidth: body,
  noseReach: cowl,
  noseDrop: cowl,
  vents: body,
  wings: body,
  grabRail: [{ passenger: [true] }],
  guardTrim: [
    { frontGuard: ["deep", "blade", "hugger", "high", "shroud"] },
    { rearGuard: ["deep", "blade", "hugger"] },
    ...pod,
  ],
  mirrorReach: [{ mirrors: ["oval", "angular", "barEnd"] }],
  screenHeight: screen,
  screenSlope: screen,
  tint: glass,
  glassPaint: glass,
  lampSize: [{ headlamp: ["round", "paired", "strip", "projectors", "shield"] }],
  runningLights: [{ headlamp: ["round", "paired", "projectors", "shield"] }, { spots: [true] }],
  lightColour: [
    { headlamp: ["round", "paired", "strip", "projectors", "shield"] },
    { spots: [true] },
  ],
  glow: [{ powered: [true] }],
  caseWidth: cases,
  caseHeight: cases,
  trunkWidth: [{ topBox: [true] }],
  pod,
  podWidth: pod,
  podLength: pod,
  podScreen: pod,
  spare: pod,
};
export const fields: readonly GalleryField[] = Object.entries(groups).flatMap(([group, section]) =>
  Object.keys(section).map((name) => {
    const k = name as keyof Controls,
      visibleWhen = when[k];
    return { ...controls[k], key: name, group, ...(visibleWhen ? { visibleWhen } : {}) };
  }),
);
export const defaults = Object.fromEntries(
  Object.entries(controls).map(([k, v]) => [k, v.initial]),
) as MotorcycleParameters;

/** @param k - Untrusted property name. @returns Never; quote a single pointer segment. */
function reject(k: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/motorcycles/" + k.replaceAll("~", "~0").replaceAll("/", "~1"),
    "Invalid motorcycle parameter",
  );
}
/** @param source - Sparse encoded controls with optional exact design pin.
 * @returns Canonical complete values. No implicit string coercion, clamping or
 * interpretation of an inherited property as a supplied instruction. */
export function parameters(source: unknown): MotorcycleParameters {
  if (!source || typeof source !== "object" || Array.isArray(source)) reject("");
  const result = { ...defaults };
  for (const k of Object.keys(source)) {
    const value: unknown = Reflect.get(source, k);
    if (k === "design" && value === design) continue;
    if (!Object.hasOwn(controls, k)) reject(k);
    const field = controls[k as keyof Controls];
    if (field.kind === "toggle") {
      if (typeof value !== "boolean") reject(k);
    } else if (field.kind === "select") {
      if (!field.options.some((option) => option.value === value)) reject(k);
    } else {
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < field.min ||
        value > field.max
      )
        reject(k);
      // Fractional decimal steps introduce a small representation error. Allow
      // one millionth of a tick, not one millionth of a metre (different units).
      const ticks = (value - field.min) / field.step;
      if (Math.abs(ticks - Math.round(ticks)) > 1e-6) reject(k);
    }
    Reflect.set(result, k, value);
  }
  return result;
}
