import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, count, colour, range } from "../../fields";

import { equipment } from "../equipment";
import { decodeVaz2105, type VazParameters } from "../vaz-2105/parameters";

const toggle = (label: string, initial: boolean) => ({ kind: "toggle" as const, label, initial });
const {
  paint,
  secondary,
  finish,
  livery,
  stripeWidth,
  contrastBonnet,
  trim: bright,
  weathering,
  tint,
  windowTrim,
  doorBrightwork,
  mirrorPair,
  mirrors,
} = equipment.metal;
const metal = {
  paint: { ...paint, initial: 0xe6e5dd },
  secondary,
  finish,
  livery,
  stripeWidth,
  contrastBonnet,
  trim: { ...bright, initial: "black" as typeof bright.initial },
  weathering,
  tint,
  windowTrim: { ...windowTrim, initial: "black" as typeof windowTrim.initial },
  doorBrightwork,
  mirrorPair,
  mirrors,
};
const {
  roofGear,
  sideSkirts,
  flares,
  hoodDetail,
  spoiler,
  spoilerHeight,
  mudFlaps,
  splitter,
  exhaust,
  plate,
  fogLights,
  powered,
  temperature,
} = equipment.trim;
const trim = {
  bumper: choice("Bumper material", "black", "graphite", "painted"),
  stripe: choice("Shoulder moulding", "none", "black", "body", "accent"),
  nose: choice("Nose treatment", "short", "flush", "colour"),
  ribs: count("Grille ribs", 3, 2, 7),
  grilleBadge: toggle("Bonnet medallion", true),
  defroster: toggle("Heated rear window", true),
  wiper: toggle("Rear wiper", true),
  roof: choice("Roof aperture", "solid", "sunroof", "panorama"),
  roofGear,
  sideSkirts,
  flares,
  hoodDetail,
  spoiler,
  spoilerHeight,
  mudFlaps,
  splitter,
  exhaust,
  plate,
  fogLights,
  powered,
  temperature,
};
const { ride, tyreWidth, tread, rimStyle, spokes, rimFinish, rimInches, brakes, caliperColor } =
  equipment.gear;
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
const interior = {
  ...equipment.interior,
  steeringSpokes: choice("Steering wheel", "padded", "bar", "two", "sport", "four"),
  upholstery: colour("Seat and door vinyl", 0x727779),
  cloth: toggle("Woven upholstery", true),
  seatPattern: choice("Seat weave", "check", "plain"),
  gaugeLayout: choice("Dial pack", "rectangular", "paired", "five"),
  doorCards: choice("Door card stitching", "ribbed", "plain"),
  rearArmrests: toggle("Rear quarter armrests", true),
};
const bays = {
  ...equipment.bays,
  bootLining: choice("Luggage compartment lining", "carpet", "bare"),
  parcelShelf: choice("Hatch shelf", "plain", "none", "speakers"),
  spareCover: toggle("Removable wheel-well floor", true),
  ignitionLeads: choice("Ignition wires", "rubber", "grey", "contrast"),
};
const drive = {
  ...equipment.drive,
  massKg: range("Running mass", 915, 850, 1450, 5, "kg"),
  maxSpeed: range("Forward speed limit", 41, 26, 62, 1, "m/s"),
  acceleration: range("Drive acceleration", 3, 1.5, 9, 0.1, "m/s²"),
};
const schema = { ...metal, ...trim, ...gear, ...interior, ...bays, ...drive };
export type SamaraParameters = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"];
};
export const samaraFields: readonly GalleryField[] = Object.entries({
  "Paint and glass": metal,
  "Body fittings": trim,
  "Wheels and stance": gear,
  "Cockpit and seats": interior,
  "Engine and boot": bays,
  "Test drive": drive,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof SamaraParameters]>(pins).map(([key, { initial, ...f }]) => ({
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
export function decodeVaz2108(source: unknown): SamaraParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/vaz2108", "Expected Samara controls");
  return Object.freeze(
    checkedGalleryValues({ fields: samaraFields }, { ...base, ...source }),
  ) as SamaraParameters;
}

// Only the common dashboard, seat and mirror functions need this adapter.
// Never send a Samara request through the saloon's provider or platform.
const kit = decodeVaz2105({});
/** @param p - Checked parts. @returns Equipment for shared cabin and mirror fittings. */
export function fittings(p: SamaraParameters): VazParameters {
  return { ...kit, ...p };
}
