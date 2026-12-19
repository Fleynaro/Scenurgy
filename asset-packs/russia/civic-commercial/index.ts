import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeCivic, type Civic } from "./parameters";
import { surveyCivic } from "./survey";
import { substances } from "./finishes";
export { decodeCivic, type Civic, surveyCivic };
export { civicPalette } from "./finishes";

/** The installable vocabulary includes omitted stock and assemblies, never
 * inferred from a particular demonstration or one lucky random seed. */
export const civic = {
  id: "civic-commercial",
  type: "Civic",
  label: "Urban civic and commercial building",
  parts: [
    "Foundation",
    "GlassShard",
    "OpeningBack",
    "PlasterCrack",
    "Patch",
    "Plank",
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
    "PublicPodium",
    "UpperSlab",
    "Facade",
    "LobbyBay",
    "FacadeBay",
    "Spandrel",
    "WallPier",
    "Capital",
    "BeltCourse",
    "AshlarJoint",
    "Window",
    "WindowPane",
    "WindowFrame",
    "WindowSill",
    "DoorPanel",
    "RevealTrim",
    "Lintel",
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
    "FloorSlab",
    "Handrail",
    "CornerPost",
    "Column",
    "RoofDeck",
    "RoofSign",
    "SignRail",
    "SignPost",
    "SignLetter",
    "SupportArm",
    "ServiceAttic",
    "VentilationSlot",
    "Louvre",
    "PlantRoom",
    "EndGallery",
    "BalconyGuard",
    "GuardSocket",
    "EntranceCanopy",
    "CanopyPanel",
    "Fascia",
    "Drip",
    "TransferSlab",
    "PanelJoint",
    "Band",
    "GalleryFront",
    "CurtainPanel",
    "CurtainMullion",
    "PressureCap",
    "Seal",
    "ProjectingBay",
    "Condenser",
    "AccessLid",
    "VerticalBlade",
  ],
  survey: surveyCivic,
  access: (p:Civic) => p.interior ? {
    doorWidth:Math.min(p.bayWidth-.42,p.doorWidth)-.15,doorHeight:Math.min(p.groundHeight-.53,p.doorHeight),wallThickness:.28+p.projection
  } : undefined,
  decode: decodeCivic,
  substances,
  abandonment: (p: Civic) => Math.max(p.glassHaze, 0.72 * p.abandonment),
} satisfies ShellFamily<Civic>;
/** Stateless high street shell provider. */
export class CivicBuilder extends ShellBuilder<Civic> {
  /** @param packageDigest - Host-verified content pin for this edition. */
  constructor(packageDigest: string) {
    super(packageDigest, civic);
  }
}
/** @param pin - Validated Russia manifest. @returns A factory for this one building family. */
export const linkCivic = (pin: PackPin) =>
  linkShell(pin, civic, () => new CivicBuilder(pin.digest));
