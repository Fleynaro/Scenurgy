import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, colour, count, range } from "../../fields";
import { equipment } from "../equipment";

const toggle = (label: string, initial: boolean) => ({ kind: "toggle" as const, label, initial });
const { finish, trim, secondary, contrastBonnet, weathering, tint, doorBrightwork, mirrorPair } =
  equipment.metal;
const { grilleFinish, bumperTrim, mudFlaps, plate, fogLights, powered, temperature } =
  equipment.trim;
const { tread, rimStyle, rimFinish, brakes, caliperColor } = equipment.gear;
const { cloth, radio, floorMats, handbrake, headrests } = equipment.interior;
const { intake, engineCover, batteryColour, toolkit, spareWheel } = equipment.bays;

const sheet = {
  tail: choice("Rear body and gate", "low", "classic"),
  paint: colour("Enamel", 0xecebe4),
  secondary,
  finish,
  trim,
  contrastBonnet,
  weathering,
  tint,
  doorBrightwork,
  mirrorPair,
  paintedMirrors: toggle("Enamel mirror caps", false),
  sill: choice("Sill protection", "black", "chrome", "none"),
  rearWiper: toggle("Tailgate wiper", true),
  demister: toggle("Rear screen heater", true),
  grilleFinish,
  bumperTrim,
  mudFlaps,
  plate,
  fogLights,
  powered,
  temperature,
  rack: choice("Roof equipment", "none", "rails", "basket"),
  vents: count("Bonnet air slots", 6, 0, 12),
};
const gear = {
  ride: range("Spring lift", 0, 0, 45, 5, "mm"),
  offset: range("Wheel offset", 0, -12, 12, 1, "mm"),
  diameter: range("Tyre diameter", 690, 660, 710, 5, "mm"),
  tyreWidth: range("Tyre section", 185, 175, 205, 5, "mm"),
  tread,
  rimStyle,
  rimFinish,
  spokes: count("Vent holes or spokes", 10, 5, 12),
  rimInches: range("Rim diameter", 16, 15, 17, 1, "in"),
  brakes,
  caliperColor,
};
const cabin = {
  upholstery: colour("Seat and door vinyl", 0x534f47),
  cloth,
  dashboard: colour("Dashboard", 0x323337),
  radio,
  floorMats,
  handbrake,
  headrests,
  dials: toggle("Instrument graduations", true),
};
const bays = {
  intake,
  engineCover,
  batteryColour,
  spareWheel,
  toolkit,
  carpet: toggle("Boot carpet", true),
  straps: toggle("Spare retaining strap", true),
};
const drive = {
  ...equipment.drive,
  massKg: range("Running mass", 1210, 1080, 1570, 5, "kg"),
  maxSpeed: range("Forward speed limit", 37, 24, 53, 1, "m/s"),
  acceleration: range("Drive acceleration", 2.8, 1.6, 6, 0.1, "m/s²"),
  frontShare: range("Front axle torque share", 0.5, 0.3, 0.7, 0.01),
};
const schema = { ...sheet, ...gear, ...cabin, ...bays, ...drive };
export type NivaParameters = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export const nivaFields: readonly GalleryField[] = Object.entries({
  "Coachwork and lamps": sheet,
  "Running gear": gear,
  Cabin: cabin,
  "Service and cargo": bays,
  "Test drive": drive,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof NivaParameters]>(pins).map(
    ([key, { initial, ...field }]) => ({
      ...field,
      key,
      group,
      help:
        "Default: " +
        ("display" in field
          ? "#" + Number(initial).toString(16).padStart(6, "0")
          : String(initial)),
    }),
  ),
);
const base = Object.fromEntries(Object.entries(schema).map(([key, f]) => [key, f.initial]));
/** @param source - Sparse builder recipe, without the gallery seed and distance.
 * @returns The same checked settings used by World, AutoSim and the inspector. */
export function decodeLadaNiva(source: unknown): NivaParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/ladaNiva", "Expected Niva controls");
  return Object.freeze(
    checkedGalleryValues({ fields: nivaFields }, { ...base, ...source }),
  ) as NivaParameters;
}
