import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, colour, range } from "../../fields";
import { equipment } from "../equipment";

// Offer only controls which change this shell. In particular, selecting this
// card does not inherit the other family’s liftgate, grille or axle positions.
const { metal, trim, gear, interior, bays, drive } = equipment;
const paint = {
  paint: colour("Body paint", 0xe1ddc9),
  secondary: metal.secondary,
  finish: metal.finish,
  trim: metal.trim,
  livery: choice("Roof finish", "solid", "roof", "blackout"),
  tint: metal.tint,
  weathering: metal.weathering,
  contrastBonnet: metal.contrastBonnet,
};
const fittings = {
  mirrorPair: metal.mirrorPair,
  plate: trim.plate,
  temperature: trim.temperature,
  powered: trim.powered,
  upholstery: colour("Seat and door vinyl", 0x483c37),
  cloth: interior.cloth,
  headrests: interior.headrests,
  handbrake: interior.handbrake,
  dashboard: colour("Dashboard", 0x272728),
};
const axles = {
  ride: range("Spring seat offset", 0, -10, 25, 5, "mm"),
  offset: range("Wheel offset per side", 0, -10, 12, 2, "mm"),
  diameter: range("Tyre diameter", 600, 570, 605, 5, "mm"),
  tyreWidth: range("Tyre width", 185, 155, 195, 5, "mm"),
  rimFinish: gear.rimFinish,
  brakes: gear.brakes,
  caliperColor: gear.caliperColor,
};
const service = {
  batteryColour: bays.batteryColour,
  engineCover: bays.engineCover,
  strutBrace: bays.strutBrace,
  bootMat: bays.bootMat,
  toolkit: bays.toolkit,
};
const schema = { ...paint, ...fittings, ...axles, ...service, ...drive };
export type SurveyParameters = {
  readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"];
};
export const surveyFields: readonly GalleryField[] = Object.entries({
  "Paint and glass": paint,
  "Trim and cabin": fittings,
  "Wheels and stance": axles,
  "Engine and boot": service,
  "Test drive": drive,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof SurveyParameters]>(pins).map(([key, { initial, ...f }]) => ({
    ...f,
    key,
    group,
    help:
      "Default: " +
      ("display" in f ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const base = Object.fromEntries(Object.entries(schema).map(([key, f]) => [key, f.initial]));
/** @param source - Sparse settings, or the full serialised provider recipe.
 * @returns Validated fields. No preset IDs are used during fabrication. */
export function decodeVaz2105Survey(source: unknown): SurveyParameters {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidRequirement", "/vaz2105Survey", "Expected survey controls");
  return Object.freeze(
    checkedGalleryValues({ fields: surveyFields }, { ...base, ...source }),
  ) as SurveyParameters;
}
