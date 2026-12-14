import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, count, colour, range } from "../../fields";

/** Equipment switches are independent of paint, edition, seed and LOD. */
const toggle = (label: string, initial: boolean) => ({ kind: "toggle" as const, label, initial });
const metal = {
  paint: colour("Body paint", 0xb82118),
  secondary: colour("Contrast paint", 0xe77724),
  finish: choice("Paint finish", "gloss", "satin", "metallic", "matte"),
  livery: choice(
    "Roof and stripes",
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
  stripeWidth: count("Stripe width (%)", 44, 0, 100),
  contrastBonnet: toggle("Contrasting bonnet", false),
  trim: choice("Brightwork", "chrome", "black", "smoke", "contrast"),
  weathering: range("Enamel wear", 0.09),
  tint: count("Glass tint (%)", 21, 10, 85),
  windowTrim: choice("Window surround", "chrome", "black", "body"),
  doorBrightwork: toggle("Chrome pull handles", false),
  waistStrip: choice("Waist moulding", "pressed", "polished", "black"),
  quarterBars: toggle("Front and rear vent-light bars", false),
  mirrorPair: toggle("Passenger mirror", true),
  mirrors: choice("Mirror housing", "factory", "sport", "retro"),
};
const trim = {
  bodyStyle: choice("Body style", "sedan", "wagon"),
  roofGear: choice("Roof equipment", "none", "rails", "rack", "box", "lightbar"),
  sideSkirts: choice("Sills", "standard", "painted", "carbon"),
  flares: choice("Arch mouldings", "painted", "plain", "bolted", "rugged"),
  hoodDetail: choice("Bonnet pressing", "plain", "vents", "scoop", "powerBulge"),
  spoiler: choice("Boot spoiler", "none", "lip", "wing", "track"),
  spoilerHeight: count("Spoiler rise (%)", 35, 0, 100),
  headlamps: choice("Optical unit", "rectangle", "twinRound"),
  grilleRise: range("Bonnet and grille crown", 0, 0, 64, 2, "mm"),
  grilleFinish: choice("Grille slat material", "black", "bright"),
  grilleUprights: count("Grille vertical bars", 9, 3, 23),
  grilleFrame: toggle("Polished grille perimeter", false),
  tailLenses: choice("Tail lenses", "blocks", "inset", "stacked", "vertical"),
  bumperSection: choice("Bumper profile", "box", "rolled", "rubStrip"),
  bumperGuards: toggle("Bumper overriders", false),
  cowlVents: toggle("Cowl air intakes", false),
  grilleRows: count("Grille slats", 7, 4, 13),
  bumperTrim: choice("Bumper faces", "aluminium", "black", "painted"),
  mudFlaps: toggle("Rear mud flaps", true),
  splitter: toggle("Chin spoiler", false),
  exhaust: choice("Exhaust", "single", "twin", "dual"),
  plate: toggle("Registration plates", true),
  fogLights: toggle("Auxiliary fog lights", false),
  powered: toggle("Start with lights on", false),
  temperature: choice("Headlamp colour", "halogen", "daylight", "ice", "amber"),
};
const gear = {
  ride: range("Suspension offset", 0, -55, 40, 5, "mm"),
  track: count("Wheel offset (%)", 76, 45, 100),
  tyreWidth: range("Tyre width", 165, 155, 215, 5, "mm"),
  diameter: range("Tyre diameter", 590, 565, 615, 5, "mm"),
  tread: choice("Tyre pattern", "street", "slick", "trail"),
  capSize: count("Wheel centre cover (%)", 0, 0, 85),
  rimStyle: choice("Wheel design", "steel", "star", "split", "turbine", "aero", "mesh"),
  spokes: count("Spokes or slots", 8, 4, 9),
  rimFinish: choice("Wheel finish", "alloy", "graphite", "black", "bronze", "white", "contrast"),
  rimInches: range("Rim diameter", 13, 13, 17, 1, "in"),
  brakes: choice("Brake discs", "standard", "sport", "ceramic"),
  caliperColor: colour("Calipers", 0x605d57),
};
const interior = {
  upholstery: colour("Seat and door vinyl", 0x99553a),
  seatPattern: choice("Seat weave", "plain", "check"),
  cloth: toggle("Woven upholstery", false),
  bolsters: count("Seat bolsters (%)", 35, 0, 100),
  pleats: count("Upholstery pleats", 7, 3, 13),
  headrests: toggle("Front head restraints", true),
  steeringSpokes: choice("Steering wheel", "four", "two", "sport", "bar", "padded"),
  dashInlay: choice("Instrument surround", "black", "walnut"),
  gaugeLayout: choice("Dial pack", "paired", "five", "rectangular"),
  doorCards: choice("Door card stitching", "plain", "ribbed"),
  ventShape: choice("Dashboard outlets", "slot", "round"),
  handbrake: toggle("Parking brake lever", true),
  radio: toggle("Analogue radio", true),
  centreClock: toggle("Auxiliary instrument", true),
  floorMats: toggle("Rubber mats", true),
};
const bays = {
  strutBrace: toggle("Strut tower brace", false),
  intake: choice("Air cleaner", "round", "sport", "box"),
  engineCover: choice("Cam cover", "alloy", "black", "painted"),
  batteryColour: colour("Battery lid", 0x247597),
  bootLining: choice("Luggage compartment lining", "bare", "carpet"),
  bootMat: toggle("Removable luggage mat", false),
  spareWheel: toggle("Spare wheel", true),
  toolkit: toggle("Tool roll", false),
};
const drive = {
  massKg: range("Running mass", 995, 850, 1450, 5, "kg"),
  acceleration: range("Drive acceleration", 2.6, 1.5, 9, 0.1, "m/s²"),
  braking: range("Brake deceleration", 7.3, 4, 12, 0.1, "m/s²"),
  maxSpeed: range("Forward speed limit", 40, 26, 62, 1, "m/s"),
  reverseSpeed: range("Reverse speed limit", 9, 4, 17, 1, "m/s"),
  grip: range("Tyre grip", 0.92, 0.55, 1.6, 0.01),
};
const schema = { ...metal, ...trim, ...gear, ...interior, ...bays, ...drive };
export type VazParameters = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export const vazFields: readonly GalleryField[] = Object.entries({
  "Paint and glass": metal,
  "Body fittings": trim,
  "Wheels and stance": gear,
  "Cockpit and seats": interior,
  "Engine and boot": bays,
  "Test drive": drive,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof VazParameters]>(pins).map(([key, { initial, ...f }]) => ({
    ...f,
    key,
    group,
    help:
      "Default: " +
      ("display" in f ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const base = Object.fromEntries(Object.entries(schema).map(([key, f]) => [key, f.initial]));
/** @param source - Either sparse SDK input or full editor settings without seed/LOD.
 * @returns Checked primitive values on the same numeric grid as Models. */
export function decodeVaz2105(source: unknown): VazParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/vaz2105", "Expected saloon controls");
  return Object.freeze(
    checkedGalleryValues({ fields: vazFields }, { ...base, ...source }),
  ) as VazParameters;
}
