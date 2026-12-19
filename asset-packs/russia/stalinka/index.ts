import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeStalinka, type Stalinka } from "./parameters";
import { surveyStalinka } from "./survey";
import { substances } from "./finishes";
export { decodeStalinka, type Stalinka, surveyStalinka };
export { stalinkaPalette } from "./finishes";

/** The installable vocabulary includes omitted stock and assemblies, never
 * inferred from a particular demonstration or one lucky random seed. */
export const stalinka = {
  id: "stalinka",
  type: "Stalinka",
  label: "Stalinka",
  parts: [
    "Foundation",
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
    "Quoin",
    "BeltCourse",
    "AshlarJoint",
    "Drainpipe",
    "Window",
    "ShopWindow",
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
    "AtticPavilion",
    "AtticVent",
    "Parapet",
    "Louvre",
    "Roof",
    "RoofDeck",
    "RoofPlane",
    "GableWall",
    "RoofRidge",
    "Chimney",
    "ChimneyCap",
  ],
  survey: surveyStalinka,
  access: (p:Stalinka) => p.interior ? {
    doorWidth:p.doorWidth-.15,doorHeight:Math.min(p.groundHeight-.53,p.doorHeight),wallThickness:.28+p.projection
  }:undefined,
  decode: decodeStalinka,
  substances,
  abandonment: (p: Stalinka) => p.glassHaze,
} satisfies ShellFamily<Stalinka>;
/** Stateless, replayable classical urban housing provider. */
export class StalinkaBuilder extends ShellBuilder<Stalinka> {
  /** @param packageDigest - Host-verified content pin for this edition. */
  constructor(packageDigest: string) {
    super(packageDigest, stalinka);
  }
}
/** @param pin - Validated Russia manifest. @returns A factory for this one building family. */
export const linkStalinka = (pin: PackPin) =>
  linkShell(pin, stalinka, () => new StalinkaBuilder(pin.digest));
