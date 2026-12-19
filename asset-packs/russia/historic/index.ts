import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeHistoric, type Historic } from "./parameters";
import { surveyHistoric } from "./survey";
import { substances } from "./finishes";
export { decodeHistoric, type Historic, surveyHistoric };
export { historicPalette } from "./finishes";

/** The installable vocabulary includes omitted stock and assemblies, never
 * inferred from a particular demonstration or one lucky random seed. */
export const historic = {
  id: "historic",
  type: "Historic",
  label: "Historic town house",
  parts: [
    "Foundation",
    "GlassShard",
    "OpeningBack",
    "PlasterCrack",
    "Patch",
    "Plank",
    "SculptedHerm",
    "Roundel",
    "Archivolt",
    "ArchInfill",
    "Cupola",
    "DomeGore",
    "RoofRib",
    "Finial",
    "Oriel",
    "Drum",
    "Fanlight",
    "Lantern",
    "ExteriorWall",
    "ResidentialSection",
    "Facade",
    "CentralBay",
    "ResidentialBay",
    "Spandrel",
    "WallPier",
    "Pilaster",
    "Fillet",
    "Pedestal",
    "Capital",
    "Abacus",
    "BeltCourse",
    "AshlarJoint",
    "Window",
    "WindowPane",
    "WindowFrame",
    "WindowSill",
    "DoorPanel",
    "RevealTrim",
    "Lintel",
    "Keystone",
    "Entrance",
    "EntranceDoor",
    "DoorHandle",
    "DoorJamb",
    "DoorLintel",
    "FanlightBar",
    "StairLanding",
    "StairTread",
    "Pediment",
    "Tympanum",
    "Balcony",
    "FloorSlab",
    "Handrail",
    "Baluster",
    "BottomRail",
    "CornerPost",
    "Column",
    "Corbel",
    "Cornice",
    "Coping",
    "Frieze",
    "Dentil",
    "Parapet",
    "Roof",
    "RoofDeck",
    "RoofPlane",
    "GableWall",
    "RoofRidge",
    "Chimney",
    "ChimneyCap",
  ],
  survey: surveyHistoric,
  access: (p:Historic) => p.interior ? {
    doorWidth:Math.min(p.bayWidth-.42,p.doorWidth)-.15,doorHeight:Math.min(p.groundHeight-.53,p.doorHeight),wallThickness:.28+p.projection
  } : undefined,
  decode: decodeHistoric,
  substances,
  abandonment: (p: Historic) => Math.max(p.glassHaze, 0.72 * p.abandonment),
} satisfies ShellFamily<Historic>;
/** Stateless, replayable classical urban housing provider. */
export class HistoricBuilder extends ShellBuilder<Historic> {
  /** @param packageDigest - Host-verified content pin for this edition. */
  constructor(packageDigest: string) {
    super(packageDigest, historic);
  }
}
/** @param pin - Validated Russia manifest. @returns A factory for this one building family. */
export const linkHistoric = (pin: PackPin) =>
  linkShell(pin, historic, () => new HistoricBuilder(pin.digest));
