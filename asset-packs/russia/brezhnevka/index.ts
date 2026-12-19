import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeBrezhnevka, type Brezhnevka } from "./parameters";
import { surveyBrezhnevka } from "./survey";
import { brezhnevkaSubstances } from "./finishes";
export { surveyBrezhnevka, decodeBrezhnevka, type Brezhnevka, brezhnevkaSubstances };
export { brezhnevkaPalette } from "./finishes";

/** The complete vocabulary includes absent and optional features without
 * claiming any of those components exist in a specific instance. */
export const brezhnevka = {
  id: "brezhnevka",
  type: "Brezhnevka",
  label: "Brezhnevka",
  parts: [
    "ResidentialSection",
    "Foundation",
    "ExteriorWall",
    "Elevation",
    "StairTowerBay",
    "ResidentialBay",
    "EndWall",
    "Window",
    "WindowPane",
    "WindowFrame",
    "WindowSill",
    "DoorPanel",
    "PanelJoint",
    "ShopWindow",
    "Runoff",
    "Condenser",
    "Loggia",
    "TerraceDeck",
    "WallPier",
    "BalconyGlazing",
    "Parapet",
    "PanelFold",
    "Baluster",
    "Handrail",
    "Lintel",
    "Roof",
    "RoofDeck",
    "AtticVent",
    "RoofRidge",
    "RoofPlane",
    "GableWall",
    "Coping",
    "MachineRoom",
    "VentilationSlot",
    "Louvre",
    "Chimney",
    "ChimneyCap",
    "Antenna",
    "AntennaRod",
    "Entrance",
    "EntranceDoor",
    "DoorHandle",
    "DoorJamb",
    "DoorLintel",
    "Canopy",
    "CanopyTrim",
    "Intercom",
    "StairLanding",
    "StairTread",
    "BeltCourse",
    "Drainpipe",
    "PipeClip",
    "FoundationVent",
    "CornerPost",
  ],
  access: (p:Brezhnevka) => p.interior
    ? {doorWidth:p.doorWidth-0.1,doorHeight:2.1,wallThickness:0.31} : undefined,
  decode: decodeBrezhnevka,
  survey: surveyBrezhnevka,
  substances: brezhnevkaSubstances,
  abandonment: (p: Brezhnevka) => p.haze,
} satisfies ShellFamily<Brezhnevka>;

/** Each worker owns a stateless provider; construction data belongs to its request. */
export class BrezhnevkaBuilder extends ShellBuilder<Brezhnevka> {
  /** @param packageDigest - Exact installed Russia manifest digest. */
  constructor(packageDigest: string) {
    super(packageDigest, brezhnevka);
  }
}
/** @param pin - Host-verified manifest. @returns The bounded regional provider operation. */
export function linkBrezhnevka(pin: PackPin) {
  return linkShell(pin, brezhnevka, () => new BrezhnevkaBuilder(pin.digest));
}
