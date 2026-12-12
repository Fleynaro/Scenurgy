import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import { buildExterior, decodeExterior, prepareExterior } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { construction, limits } from "./construction";
import { bridge } from "./bridge";
import { covers, hull, keel } from "./decks";
import { engineBank } from "./drives";
import { starKey } from "../cruiser/identity";
import { Skin } from "./skin";
import { decodeVenatorParameters, venatorDesign } from "./parameters";
import type { VenatorParameters } from "./parameters";
import { wing } from "./wings";

const edition = {
  provider: starKey("venatorCruiser"),
  design: venatorDesign,
  path: "/venator",
  decode: decodeVenatorParameters,
  construction,
  limits,
};
const surfaces = { hull, wing, covers, bridge, keel, engineBank };

/** Sealed assignments, stable variation and the independent construction witness. */
export type VenatorRecipe = ExteriorRecipe<VenatorParameters>;

/** @param record - Verified common envelope. @returns Original, fully assigned class recipe. */
export function decodeVenatorRecipe(record: PreparedAsset): VenatorRecipe {
  return decodeExterior(edition, record);
}

/** Stateless worker provider. The class owns its geometry and versioned
 * parameter contract. The shared exterior adapter owns budgets and replay. */
export class VenatorBuilder implements Provider<VenatorParameters, VenatorRecipe, BuiltAsset> {
  /** @param packageDigest - Verified pack installation. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Local assignments and seed. @param control - Cancellation.
   * @returns A sealed class recipe or classified resource stop.
   */
  public prepare(input: ProviderInput<VenatorParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Verified recipe and requested LOD. @param control - Worker fence.
   * @returns Fresh transferable geometry or a classified stop.
   */
  public build(input: BuildRequest<VenatorRecipe>, control: ProviderControl) {
    return buildExterior<VenatorParameters, Skin>(edition, Skin, surfaces, input, control);
  }
}
