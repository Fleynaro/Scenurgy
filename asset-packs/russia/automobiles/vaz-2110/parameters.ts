import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, count, colour, range } from "../../fields";

const toggle = (label: string, initial: boolean) => ({ kind: "toggle" as const, label, initial });
const sheet = {
  bodyStyle: choice("Rear body", "sedan", "wagon", "hatchback"),
  sideDoors: choice("Side doors", "four", "two"),
  paint: colour("Enamel", 0xb3bfc7),
  secondary: colour("Contrast enamel", 0x26272e),
  finish: choice("Finish", "metallic", "gloss", "satin", "matte"),
  weathering: range("Paint wear", 0.06),
  livery: choice(
    "Colour division",
    "solid",
    "roof",
    "lower",
    "stripes",
    "centre",
    "track",
    "rally",
    "spear",
    "blackout",
  ),
  stripeWidth: count("Stripe width (%)", 36, 0, 100),
  contrastBonnet: toggle("Contrast bonnet", false),
  tint: count("Window tint (%)", 22, 10, 85),
  windowTrim: choice("Glass surround", "body", "black", "chrome"),
  trim: choice("Brightwork", "black", "chrome", "smoke", "contrast"),
  roof: choice("Roof panel", "solid", "sunroof", "panorama"),
  roofGear: choice("Roof load", "none", "rails", "rack", "box", "lightbar"),
  mirrors: choice("Mirrors", "normal", "sport", "retro"),
  handles: choice("Door handles", "flush", "pull", "chrome", "hidden"),
  waistStrip: choice("Belt protector", "rubber", "painted", "none"),
  sideSkirts: choice("Rocker extensions", "standard", "painted", "carbon", "contrast"),
  shoulderCrease: range("Shoulder crease", 0.58),
  rearArchDrop: range("Rear arch drop", 102, 0, 138, 2, "mm"),
  rockerDepth: range("Rocker drop", 0, 0, 50, 2, "mm"),
  flares: choice("Wheel lip", "plain", "painted", "rugged", "bolted"),
  mudFlaps: toggle("Mud guards", false),
};
const ends = {
  headlamps: choice("Front optics", "block", "projector", "twinRound"),
  indicators: choice("Front corners", "clear", "amber"),
  bonnetGrille: choice("Upper grille", "letterbox", "mesh", "fins"),
  grilleBars: count("Upper grille bars", 13, 3, 21),
  bonnetBadge: toggle("Oval emblem", true),
  hoodDetail: choice("Bonnet stamping", "plain", "vents", "scoop", "powerBulge"),
  bumperTrim: choice("Bumper finish", "painted", "black", "contrast"),
  apron: choice("Lower valance", "matching", "painted", "contrast", "carbon"),
  apronDrop: range("Valance drop", 0, 0, 50, 2, "mm"),
  plateCove: range("Plate pocket rounding", 0.78),
  intakeDividers: count("Lower grille dividers", 1, 0, 6),
  splitter: toggle("Chin spoiler", false),
  fogLights: toggle("Fog lamps", false),
  powered: toggle("Headlights at start", false),
  temperature: choice("Headlamp colour", "daylight", "halogen", "ice", "amber"),
  valveBadge: toggle("Sedan · 16V script", false),
  towLoop: toggle("Sedan · front recovery eye", false),
  bootBadges: toggle("Rear metal script", true),
  tailStrip: choice("Rear reflector finish", "ruby", "smoked", "painted"),
  spoiler: choice("Rear wing", "none", "lip", "wing", "track"),
  spoilerHeight: count("Wing height (%)", 41, 0, 100),
  rearWiper: toggle("Backlight wiper", false),
  exhaust: choice("Silencer outlets", "single", "dual", "centre", "quad", "none"),
  plate: toggle("Number plates", true),
};
const running = {
  ride: range("Suspension offset", 0, -45, 35, 5, "mm"),
  offset: range("Track change per side", 0, -15, 15, 1, "mm"),
  tyreWidth: range("Section width", 175, 155, 205, 5, "mm"),
  diameter: range("Overall tyre diameter", 580, 560, 605, 5, "mm"),
  tread: choice("Tread", "street", "slick", "trail"),
  rimStyle: choice("Wheel design", "steel", "star", "split", "turbine", "aero", "mesh"),
  rimInches: range("Rim size", 14, 13, 17, 1, "in"),
  spokes: count("Vent / spoke count", 7, 4, 9),
  ventSize: range("Stamped rim vent size", 0.82),
  rimFinish: choice("Rim finish", "alloy", "graphite", "black", "bronze", "white", "contrast"),
  brakes: choice("Brake discs", "standard", "sport", "ceramic"),
  caliperColor: colour("Calipers", 0x656561),
};
const cockpit = {
  upholstery: colour("Seat fabric", 0x747984),
  cloth: toggle("Textile weave", true),
  seatPattern: choice("Seat pattern", "plain", "check"),
  bolsters: count("Seat bolsters (%)", 43, 0, 100),
  pleats: count("Upholstery pleats", 7, 3, 13),
  headrests: toggle("Front head restraints", true),
  doorCards: choice("Door panel", "ribbed", "plain"),
  handbrake: toggle("Handbrake lever", true),
  floorMats: toggle("Floor mats", true),
  steeringSpokes: choice("Steering wheel", "bar", "sport", "four"),
  dashInlay: choice("Instrument panel", "black", "silver", "contrast"),
  gaugeLayout: choice("Gauge faces", "dark", "white"),
  hvac: choice("Centre stack", "rotary", "digital"),
  centreClock: toggle("Analogue clock", true),
  radio: toggle("Single DIN radio", true),
};
const service = {
  intake: choice("Air cleaner", "box", "sport", "round"),
  engineCover: choice("Valve cover", "alloy", "black", "painted"),
  ignitionLeads: choice("Ignition leads", "rubber", "grey", "contrast"),
  batteryColour: colour("Battery cap", 0x38558b),
  strutBrace: toggle("Upper strut brace", false),
  bootLining: choice("Boot lining", "carpet", "bare"),
  bootMat: toggle("Rubber cargo mat", false),
  spareWheel: toggle("Carry spare", false),
  toolkit: toggle("Tool roll", false),
  parcelShelf: toggle("Luggage screen", true),
};
const physics = {
  massKg: range("Running mass", 1040, 900, 1550, 5, "kg"),
  acceleration: range("Drive acceleration", 3.4, 1.5, 9, 0.1, "m/s²"),
  braking: range("Brake deceleration", 7.6, 4, 12, 0.1, "m/s²"),
  maxSpeed: range("Top speed", 46, 26, 66, 1, "m/s"),
  reverseSpeed: range("Reverse limit", 10, 4, 17, 1, "m/s"),
  grip: range("Road grip", 0.94, 0.55, 1.6, 0.01),
};
const schema = { ...sheet, ...ends, ...running, ...cockpit, ...service, ...physics };
export type TenParameters = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export const tenFields: readonly GalleryField[] = Object.entries({
  "Body and glass": sheet,
  "Fascia and aero": ends,
  "Wheels and stance": running,
  "Driving compartment": cockpit,
  "Under bonnet and cargo": service,
  "Test drive": physics,
}).flatMap(([group, items]) =>
  Object.entries<(typeof schema)[keyof TenParameters]>(items).map(([key, { initial, ...f }]) => ({
    ...f,
    key,
    group,
    help:
      "Default: " +
      ("display" in f ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const base = Object.fromEntries(Object.entries(schema).map(([k, f]) => [k, f.initial]));
/** @param source - Sparse public configuration. @returns A fully checked assignment; no edition switches. */
export function decodeVaz2110(source: unknown): TenParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/vaz2110", "Expected car controls");
  return Object.freeze(
    checkedGalleryValues({ fields: tenFields }, { ...base, ...source }),
  ) as TenParameters;
}
