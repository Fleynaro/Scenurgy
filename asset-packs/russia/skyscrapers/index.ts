import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeSkyscrapers, type Skyscrapers } from "./parameters";
import { surveySkyscrapers } from "./survey";
import { substances } from "./finishes";
export { decodeSkyscrapers, type Skyscrapers, surveySkyscrapers };
export { skyscrapersPalette } from "./finishes";

/** The complete vocabulary, including disabled optional structures. */
export const skyscrapers = {
  id: "skyscrapers",
  type: "SkyscraperComplex",
  label: "Skyscraper complex",
  parts: [
    "Shaft",
    "TowerBlock",
    "Podium",
    "Foundation",
    "ExteriorWall",
    "WindowPane",
    "CoatedPane",
    "WindowFrame",
    "Spandrel",
    "CornerBand",
    "Cornice",
    "RoofDeck",
    "Crown",
    "Landing",
    "Transom",
    "Canopy",
    "Entrance",
    "Plant",
    "Antenna",
    "Column",
    "Atrium",
    "Catwalk",
    "RoofRail",
    "DoorPanel",
    "Gasket",
    "Sill",
    "RoofVent",
  ],
  decode: decodeSkyscrapers,
  survey: surveySkyscrapers,
  substances,
  access: (p: Skyscrapers) =>
    p.interior ? { doorWidth: 3.1, doorHeight: 2.33, wallThickness: 0.22 } : undefined,
  abandonment: (p: Skyscrapers) => p.glassHaze,
} satisfies ShellFamily<Skyscrapers>;
/** Signed shell provider; a prepared survey contains no Babylon resources. */
export class SkyscrapersBuilder extends ShellBuilder<Skyscrapers> {
  /** @param packageDigest - Verified host content pin. */
  constructor(packageDigest: string) {
    super(packageDigest, skyscrapers);
  }
}
/** @returns A stateless factory for this version of the Russia pack. */
export const linkSkyscrapers = (pin: PackPin) =>
  linkShell(pin, skyscrapers, () => new SkyscrapersBuilder(pin.digest));
export { towerPlan, type TowerPlan } from "./fit";
