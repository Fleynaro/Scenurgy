import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, colour, count, range } from "../../fields";
import { equipment } from "../equipment";

const flag = (label: string, initial: boolean) => ({ kind: "toggle" as const, label, initial });
const {
  secondary,
  livery,
  stripeWidth,
  contrastBonnet,
  weathering,
  tint,
  doorBrightwork,
  mirrors,
  mirrorPair,
} = equipment.metal;
const {
  roofGear,
  flares,
  hoodDetail,
  spoilerHeight,
  mudFlaps,
  splitter,
  exhaust,
  plate,
  fogLights,
  powered,
  temperature,
} = equipment.trim;
const { ride, tyreWidth, tread, rimStyle, spokes, rimFinish, rimInches, brakes, caliperColor } =
  equipment.gear;
const { bolsters, pleats, headrests, floorMats, handbrake, radio, ventShape } = equipment.interior;
const body = {
  bodyStyle: choice("Samara II body", "hatchback", "sedan"),
  roof: choice("Roof insert", "solid", "sunroof", "panorama"),
  roofGear,
  rubStrip: choice("Door mouldings", "graphite", "body", "black", "accent", "none"),
  bumper: choice("Bumper faces", "two-tone", "painted", "black", "accent"),
  rainGuards: flag("Door wind deflectors", false),
  rearWing: choice("Tail spoiler", "factory", "none", "blade", "club"),
  spoilerHeight,
  centreGarnish: choice("Rear centre panel", "stock", "dark", "body"),
  lensFluting: flag("Prismatic lens fluting", true),
  clearSignals: flag("Clear corner lenses", false),
  badge: flag("Bonnet and deck emblems", true),
  grille: choice("Radiator slot", "bars", "mesh", "bright"),
  grilleRows: count("Slot slats", 2, 1, 4),
  sideSkirts: choice("Rocker covers", "painted", "standard", "carbon"),
  flares,
  hoodDetail,
  mudFlaps,
  splitter,
  exhaust,
  plate,
  fogLights,
  powered,
  temperature,
};
const paint = {
  paint: colour("Body paint", 0xd6d4bc),
  secondary,
  finish: choice("Paint finish", "metallic", "gloss", "satin", "matte"),
  livery,
  stripeWidth,
  contrastBonnet,
  weathering,
  tint,
  windowTrim: choice("Glass surround", "black", "chrome", "body"),
  trim: choice("Trim finish", "black", "smoke", "chrome", "contrast"),
  doorBrightwork,
  mirrors,
  mirrorPair,
};
const gear = {
  ride,
  offset: range("Wheel offset", 0, -25, 18, 1, "mm"),
  tyreWidth,
  diameter: range("Tyre diameter", 575, 555, 605, 5, "mm"),
  tread,
  rimStyle,
  spokes,
  rimFinish,
  rimInches,
  brakes,
  caliperColor,
};
const cabin = {
  upholstery: colour("Seat and door trim", 0x696970),
  cloth: flag("Seat weave", true),
  seatPattern: choice("Stitch pattern", "check", "plain"),
  bolsters,
  pleats,
  headrests,
  doorCards: choice("Door panel", "ribbed", "plain"),
  steeringSpokes: choice("Steering wheel", "padded", "two", "sport", "four", "bar"),
  dashboard: colour("Dashboard vinyl", 0x68676b),
  tripComputer: flag("Trip display", false),
  ventShape,
  handbrake,
  radio,
  floorMats,
};
const storage = {
  ...equipment.bays,
  intake: choice("Air cleaner", "box", "round", "sport"),
  ignitionLeads: choice("Plug wires", "rubber", "grey", "contrast"),
  bootLining: choice("Cargo liner", "carpet", "bare"),
  spareCover: flag("Wheel well cover", true),
  parcelShelf: choice("Parcel tray", "plain", "speakers", "none"),
  defroster: flag("Heated rear window", true),
  wiper: flag("Hatch wiper", true),
};
const drive = {
  ...equipment.drive,
  massKg: range("Running mass", 985, 850, 1450, 5, "kg"),
  maxSpeed: range("Forward speed limit", 45, 26, 62, 1, "m/s"),
  acceleration: range("Drive acceleration", 3.2, 1.5, 9, 0.1, "m/s²"),
};
const schema = { ...body, ...paint, ...gear, ...cabin, ...storage, ...drive };
export type SamaraIIParameters = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"];
};
export const samaraIIFields: readonly GalleryField[] = Object.entries({
  "Body and lamps": body,
  "Paint and glass": paint,
  "Wheels and stance": gear,
  "Cockpit and seats": cabin,
  "Engine and cargo": storage,
  "Test drive": drive,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof SamaraIIParameters]>(pins).map(
    ([key, { initial, ...f }]) => ({
      ...f,
      key,
      group,
      help:
        "Default: " +
        ("display" in f ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
    }),
  ),
);
const base = Object.fromEntries(Object.entries(schema).map(([key, f]) => [key, f.initial]));
/** @param source - Sparse driver request or full Models controls, without seed or LOD.
 * @returns Validated pins. A vehicle badge never selects geometry at runtime. */
export function decodeVaz2114(source: unknown): SamaraIIParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/vaz2114", "Expected Samara II controls");
  return Object.freeze(
    checkedGalleryValues({ fields: samaraIIFields }, { ...base, ...source }),
  ) as SamaraIIParameters;
}
