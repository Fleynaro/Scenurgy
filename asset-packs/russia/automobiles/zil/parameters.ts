import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, colour, count, m, range } from "../../fields";

const toggle = (label: string, initial: boolean) => ({ kind: "toggle" as const, label, initial });
const frame = {
  axles: count("Axles", 2, 2, 3),
  drive: choice("Powered axles", "rear", "all", "last"),
  dual: toggle("Twin rear tyres", true),
  width: m("Chassis outer width", 2.38, 2.2, 2.54),
  radius: m("Rolling radius", 0.49, 0.45, 0.61),
  tyreWidth: m("Tyre width", 0.26, 0.22, 0.44),
  tread: choice("Tyre tread", "highway", "mixed", "quarry"),
  trackInset: count("Wheel inset (mm)", 53, 12, 74),
  frontOverhang: m("Front axle setback", 1.02, 0.89, 1.16),
  axleBase: m("Front to first rear axle", 3.8, 3.15, 4.75),
  axleSpacing: m("Bogie pitch", 1.25, 1.16, 1.56),
  tail: m("Rear overhang", 1.76, 0.99, 2.12),
  lift: m("Frame lift", 0, 0, 0.12),
  rimStyle: choice("Wheel centres", "vented", "dish", "spoke"),
  rimSize: count("Wheel flange (%)", 53, 48, 62),
  rimVents: count("Vent holes", 6, 5, 12),
  lugCount: count("Wheel studs", 8, 6, 10),
  hubStyle: choice("Hub cover", "cap", "planetary", "flush"),
  fuelTanks: choice("Fuel reservoirs", "square", "both", "round", "none"),
  fuelFinish: choice("Tank finish", "painted", "alloy", "black"),
  toolBox: toggle("Frame toolbox", true),
  mudflaps: toggle("Splash flaps", true),
  rearBar: toggle("Rear guard", false),
};
const cab = {
  shell: choice("Cab stampings", "rounded", "early", "square", "sloping"),
  screen: choice("Windscreen", "panoramic", "split", "flat", "panoramic-seam"),
  cabBreadth: m("Cab width", 2.02, 1.84, 2.17),
  crown: m("Roof height above deck", 1.44, 1.26, 1.66),
  crew: toggle("Second row + crew doors", false),
  wipers: count("Wipers", 2, 1, 3),
  mirror: choice("Mirror glass", "vertical", "round", "wide"),
  visor: toggle("External sun visor", false),
  beacons: count("Blue beacons", 0, 0, 2),
  clearanceLights: toggle("Roof marker trio", false),
  stripe: toggle("White emergency flashes", false),
};
const nose = {
  grille: choice("Grille punchings", "paired", "early", "vertical", "ladder", "shield", "wide"),
  wings: choice("Front wings", "blended", "separate", "flat", "swept"),
  hoodForm: choice("Bonnet pressing", "straight", "rolled"),
  hoodLength: m("Hood projection", 1.49, 1.36, 1.8),
  bonnetWidth: m("Hood nose width", 1.34, 1.02, 1.73),
  flare: range("Hood flare", 0.28, 0, 0.9),
  vents: count("Bonnet louvres", 4, 0, 18),
  lampMount: choice("Lamp location", "mask", "wing", "bumper"),
  guards: toggle("Headlamp cages", false),
  tint: count("Window tint (%)", 19, 10, 65),
  fogLights: toggle("Fog lamps", false),
  plate: toggle("Fleet plate", true),
  engine: choice("Engine bay", "V8", "I6", "diesel"),
};
const service = {
  bodyKind: choice(
    "Body module",
    "dropside",
    "tarp",
    "dump",
    "fire",
    "tanker",
    "van",
    "reefer",
    "logging",
    "container",
    "flatbed",
    "none",
  ),
  height: m("Open body sides", 0.63, 0.5, 1.22),
  boxHeight: m("Covered body height", 1.72, 1.4, 2.1),
  bodyWidth: count("Deck width (%)", 100, 91, 102),
  boards: count("Planks per side", 5, 3, 8),
  steel: toggle("Pressed steel sideboards", false),
  ribs: count("Uprights per side", 4, 3, 9),
  ladder: toggle("Roof extension ladder", true),
  lockers: count("Equipment bays per side", 3, 2, 5),
  hoses: count("Roof hose tubes", 2, 0, 4),
  spare: toggle("Spare behind cab", false),
  cargo: choice("Flat / timber load", "empty", "logs", "crates", "pipes", "lumber", "drums"),
  tankBands: count("Tank straps", 4, 2, 7),
  tankProfile: choice("Tank cross section", "oval", "circle", "low"),
  wallStyle: choice("Van sides", "ribbed", "plain", "corrugated", "plank"),
};
const inside = {
  cluster: choice("Instruments", "oval", "distributed", "binnacle"),
  steering: m("Wheel radius", 0.21, 0.185, 0.225, 0.005),
  spokes: count("Wheel spokes", 3, 2, 4),
  dash: choice("Fascia", "painted", "padded"),
  grab: toggle("Passenger grab rail", true),
  dials: toggle("Instrument graduations", true),
  floorMats: toggle("Grooved rubber mats", true),
  shifters: count("Floor levers", 1, 1, 3),
  headrests: toggle("Head restraints", false),
  pleats: count("Vinyl pleats", 7, 0, 11),
  radio: toggle("Radio", false),
};
const finishes = {
  cabPaint: colour("Cab enamel", 0x529dc0),
  accentPaint: colour("Radiator mask", 0xebe5d2),
  bodyPaint: colour("Body colour", 0x53735b),
  canvasPaint: colour("Canvas", 0x686745),
  framePaint: colour("Ladder frame", 0x25282a),
  gearPaint: colour("Tank, bumper and running boards", 0x303439),
  rimPaint: colour("Rims", 0x303437),
  seatPaint: colour("Seat vinyl", 0x523e34),
  glassPaint: colour("Window glass", 0x5e7880),
  finish: choice("Cab paint finish", "gloss", "satin", "matte", "metallic"),
  wear: count("Paint wear (%)", 14, 0, 100),
  dirt: count("Road grime (%)", 9, 0, 100),
  powered: toggle("Lamps lit", false),
  lightTemperature: choice("Headlight colour", "warm", "neutral", "ice"),
};
const drive = {
  massKg: range("Running mass", 4400, 3400, 11000, 50, "kg"),
  acceleration: range("Acceleration", 2.4, 1.1, 3.4, 0.1, "m/s²"),
  braking: range("Brake force", 6.8, 4, 8, 0.1, "m/s²"),
  maxSpeed: range("Top speed", 24, 16, 31, 1, "m/s"),
  grip: range("Grip", 0.89, 0.65, 1.2, 0.01),
  maxSteer: range("Wheel lock", 33, 26, 37, 1, "°"),
  stroke: m("Suspension travel", 0.075, 0.04, 0.09, 0.005),
};
const schema = { ...frame, ...cab, ...nose, ...service, ...inside, ...finishes, ...drive };
export type ZilParameters = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
const visibility: Partial<Record<keyof ZilParameters, GalleryField["visibleWhen"]>> = {
  axleSpacing: [{ axles: [3] }],
  ladder: [{ bodyKind: ["fire"] }],
  lockers: [{ bodyKind: ["fire"] }],
  hoses: [{ bodyKind: ["fire"] }],
  tankBands: [{ bodyKind: ["tanker"] }],
  tankProfile: [{ bodyKind: ["tanker"] }],
  wallStyle: [{ bodyKind: ["van", "reefer"] }],
  cargo: [{ bodyKind: ["logging", "flatbed"] }],
  height: [{ bodyKind: ["dropside", "tarp", "dump"] }],
  boards: [{ bodyKind: ["dropside", "tarp"] }],
  steel: [{ bodyKind: ["dropside", "tarp"] }],
  ribs: [{ bodyKind: ["dropside", "tarp", "dump"] }],
};
export const zilFields: readonly GalleryField[] = Object.entries({
  "Chassis & bogies": frame,
  "Cab pressings": cab,
  "Bonnet & lighting": nose,
  "Body & equipment": service,
  "Driving compartment": inside,
  "Enamel & weathering": finishes,
  "Road behaviour": drive,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof ZilParameters]>(pins).map(([key, { initial, ...field }]) => {
    const visibleWhen = visibility[key as keyof ZilParameters];
    return {
      ...field,
      key,
      group,
      ...(visibleWhen && { visibleWhen }),
      help:
        "Default: " +
        ("display" in field
          ? "#" + Number(initial).toString(16).padStart(6, "0")
          : String(initial)),
    };
  }),
);
const base = Object.fromEntries(Object.entries(schema).map(([key, f]) => [key, f.initial]));
/** Keep the SDK assignment free of seed, user labels and presentation state.
 * @param source - Sparse or complete regional controls. @returns Validated settings. */
export function decodeZil(source: unknown): ZilParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/zil", "Expected truck settings");
  return Object.freeze(
    checkedGalleryValues({ fields: zilFields }, { ...base, ...source }),
  ) as ZilParameters;
}
