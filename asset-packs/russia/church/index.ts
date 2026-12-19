import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeChurch, type Church } from "./parameters";
import { surveyChurch } from "./survey";
import { substances } from "./finishes";
export { decodeChurch, type Church, surveyChurch };
export { churchPalette } from "./finishes";

/** The complete vocabulary, including disabled optional structures. */
export const church = {
  id: "church",
  type: "OrthodoxChurch",
  label: "Orthodox church",
  parts: [
    "Nave",
    "Facade",
    "ChurchBay",
    "SideChapel",
    "GalleryWing",
    "BellTower",
    "Belfry",
    "Narthex",
    "Drum",
    "Octagon",
    "Apse",
    "Entrance",
    "Vestibule",
    "ExteriorWall",
    "Foundation",
    "WallPier",
    "StairLanding",
    "StairTread",
    "TerraceDeck",
    "RoofDeck",
    "RoofPlane",
    "DomeGore",
    "VaultPanel",
    "Column",
    "Coping",
    "Cornice",
    "Pilaster",
    "Capital",
    "Fillet",
    "Dentil",
    "GableWall",
    "Tympanum",
    "Moulding",
    "Lunette",
    "Mosaic",
    "PlasterCrack",
    "Baluster",
    "Handrail",
    "Window",
    "WindowFrame",
    "WindowPane",
    "WindowSill",
    "EmptyReveal",
    "RevealTrim",
    "Keystone",
    "Fanlight",
    "FanlightBar",
    "RoseWindow",
    "Oculus",
    "EntranceDoor",
    "DoorJamb",
    "DoorPanel",
    "DoorHandle",
    "DoorLintel",
    "Hinge",
    "Lantern",
    "StarInlay",
    "Finial",
    "Cross",
    "Bell",
    "Clapper",
  ],
  decode: decodeChurch,
  survey: surveyChurch,
  // All three doors use a common minimum even on narrow detached towers.
  access:(p:Church)=>p.interior?{doorWidth:.94,doorHeight:2,wallThickness:.28}:undefined,
  substances,
  abandonment: (p: Church) => p.glassHaze,
} satisfies ShellFamily<Church>;
/** Signed shell provider; a prepared survey contains no Babylon resources. */
export class ChurchBuilder extends ShellBuilder<Church> {
  /** @param packageDigest - Verified host content pin. */
  constructor(packageDigest: string) {
    super(packageDigest, church);
  }
}
/** @returns A stateless factory for this version of the Russia pack. */
export const linkChurch = (pin: PackPin) =>
  linkShell(pin, church, () => new ChurchBuilder(pin.digest));
