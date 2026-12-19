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
import { covers } from "./hangar";
import { hull, keel } from "./fittings";
import { engineBank } from "./drives";
import { starKey } from "../cruiser/identity";
import { Skin } from "./skin";
import { decodeHandParameters, providenceDesign } from "./parameters";
import type { HandParameters } from "./parameters";
import { wing } from "./shell";

const edition = {
  provider: starKey("providenceCruiser"),
  design: providenceDesign,
  path: "/invisible-hand",
  decode: decodeHandParameters,
  assemblyCount: 7, // Leaves share the hangar writer; no extra fabrication passes.
  construction,
  limits,
};
const surfaces = { hull, wing, covers, bridge, keel, engineBank };

/** Sealed assignments, stable variation and the independent construction witness. */
export type HandRecipe = ExteriorRecipe<HandParameters>;

/** @param record - Verified common envelope. @returns Original, fully assigned class recipe. */
export function decodeHandRecipe(record: PreparedAsset): HandRecipe {
  return decodeExterior(edition, record);
}

/** Stateless worker provider. The class owns its geometry and versioned
 * parameter contract. The shared exterior adapter owns budgets and replay. */
export class HandBuilder implements Provider<HandParameters, HandRecipe, BuiltAsset> {
  /** @param packageDigest - Verified pack installation. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Local assignments and seed. @param control - Cancellation.
   * @returns A sealed class recipe or classified resource stop.
   */
  public prepare(input: ProviderInput<HandParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Verified recipe and requested LOD. @param control - Worker fence.
   * @returns Fresh transferable geometry or a classified stop.
   */
  public build(input: BuildRequest<HandRecipe>, control: ProviderControl) {
    return buildExterior<HandParameters, Skin>(edition, Skin, surfaces, input, control);
  }
}
