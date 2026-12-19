import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeShoppingCentre, type ShoppingCentre } from "./parameters";
import { surveyShoppingCentre } from "./survey";
import { shoppingCentreSubstances } from "./finishes";
export {
  surveyShoppingCentre,
  decodeShoppingCentre,
  type ShoppingCentre,
  shoppingCentreSubstances,
};
export { shoppingCentrePalette } from "./finishes";

/** Structural and fitting vocabulary includes optional stock only when
 * installed. No asset-browser preset ID is ever an input to the survey. */
export const shoppingCentre = {
  id: "shoppingCentre",
  type: "ShoppingCentre",
  label: "Shopping centre",
  parts: [
    "RetailVolume",
    "Foundation",
    "ExteriorWall",
    "RetailBay",
    "FacadePanel",
    "Sign",
    "SignCase",
    "SignPost",
    "SignLetter",
    "SignBrace",
    "AtriumFacet",
    "GallerySlab",
    "RoofDeck",
    "CornerPost",
    "Parapet",
    "Coping",
    "Column",
    "Vestibule",
    "DoorPanel",
    "StairTread",
    "EndWall",
    "VentilationSlot",
    "PanelJoint",
    "WallCrack",
    "Runoff",
    "ShopWindow",
    "CurtainBay",
    "CurtainGlass",
    "WindowPane",
    "WindowBoard",
    "GlassRemnant",
    "WindowFrame",
    "Mullion",
    "GlazingCap",
    "Transom",
    "WindowSill",
    "GlazingSeal",
    "WallPier",
    "Entrance",
    "DoorLintel",
    "EntranceDoor",
    "DoorRail",
    "SafetyStripe",
    "DoorGuide",
    "DoorSensor",
    "Canopy",
    "CanopyTrim",
    "CanopyLight",
    "CanopyBlade",
    "LoadingBay",
    "Deck",
    "DoorJamb",
    "RollShutter",
    "RoofPlane",
    "GableWall",
    "RoofRib",
    "RoofRidge",
    "VentStack",
    "ChimneyCap",
    "Louvre",
    "RoofLightFrame",
    "RoofGlazing",
    "Spandrel",
    "BeltCourse",
    "FacadeBlade",
  ],
  decode: decodeShoppingCentre,
  survey: surveyShoppingCentre,
  access: (p: ShoppingCentre) =>
    p.interior ? { doorWidth: 1.32, doorHeight: p.doorHeight, wallThickness: 0.32 } : undefined,
  substances: shoppingCentreSubstances,
  abandonment: (p: ShoppingCentre) => p.haze,
} satisfies ShellFamily<ShoppingCentre>;
/** Static SDK operation; the volatile Gallery damage mode adds no signed data. */
export class ShoppingCentreBuilder extends ShellBuilder<ShoppingCentre> {
  constructor(packageDigest: string) {
    super(packageDigest, shoppingCentre);
  }
}
/** Bind to an explicitly installed Russia edition, never an implicit site rule. */
export function linkShoppingCentre(pin: PackPin) {
  return linkShell(pin, shoppingCentre, () => new ShoppingCentreBuilder(pin.digest));
}
