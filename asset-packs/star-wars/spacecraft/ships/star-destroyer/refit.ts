import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ImperialBuilder, decodeImperialRecipe } from "./builder";
import { ImperialMesh } from "./mesh";
import { construction } from "./construction";
import { decodeImperialParameters, imperialProvider } from "./parameters";
import { serviceBands } from "./refit-bands";
import { railWorks, strakes } from "./refit-hull";
import { bridgeSocket, commandFittings, deckEnds, domeCage, pylonCladding } from "./refit-island";

/** Opt-in drafting operations for the inspection edition. The worker's
 * historical builder never imports or instantiates this drawing. Both
 * editions use the same end stations, dock, materials and part addresses.
 */
export const drawing = {
  serviceBands,
  railWorks,
  strakes,
  bridgeSocket,
  commandFittings,
  deckEnds,
  domeCage,
  pylonCladding,
};

/** Replace only the drawing used by Models. Production save replay still
 * instantiates the original ImperialMesh with no optional projection. */
class InspectionMesh extends ImperialMesh {
  public override readonly refit = drawing;
}

/** @param pin - Unique pin of the inspection manifest, not an installed World pin.
 * @returns A worker-local link with the original strict controls and budgets.
 */
export function linkInspection(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: imperialProvider,
    params: decodeImperialParameters,
    prepared: decodeImperialRecipe,
    create: () => new ImperialBuilder(pin.digest, InspectionMesh, p => construction(p, true)),
  });
}
