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
import { bridge, covers, hull, keel } from "./decks";
import { engineBank } from "./drives";
import { starKey, arclightDesign } from "./identity";

import { Plating } from "./mesh";
import { decodeArclightParameters } from "./parameters";
import type { ArclightParameters } from "./parameters";
import { wing } from "./wings";

const edition = {
  provider: starKey("arclightCruiser"),
  design: arclightDesign,
  path: "/arclight",
  decode: decodeArclightParameters,
  construction,
  limits,
};
const surfaces = { hull, wing, covers, bridge, keel, engineBank };

/** Sealed assignments, stable variation and the independent construction witness. */
export type ArclightRecipe = ExteriorRecipe<ArclightParameters>;

/** @param record - Verified common envelope. @returns Original, fully assigned class recipe. */
export function decodeArclightRecipe(record: PreparedAsset): ArclightRecipe {
  return decodeExterior(edition, record);
}

/** Stateless worker provider. The class owns its geometry and versioned
 * parameter contract. The shared exterior adapter owns budgets and replay. */
export class ArclightBuilder implements Provider<ArclightParameters, ArclightRecipe, BuiltAsset> {
  /** @param packageDigest - Verified pack installation. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Local assignments and seed. @param control - Cancellation.
   * @returns A sealed class recipe or classified resource stop.
   */
  public prepare(input: ProviderInput<ArclightParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Verified recipe and requested LOD. @param control - Worker fence.
   * @returns Fresh transferable geometry or a classified stop.
   */
  public build(input: BuildRequest<ArclightRecipe>, control: ProviderControl) {
    return buildExterior<ArclightParameters, Plating>(edition, Plating, surfaces, input, control);
  }
}
