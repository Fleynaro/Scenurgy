import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import { buildAssemblies, decodeExterior, prepareExterior } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { construction, limits } from "./construction";
import { cockpit } from "./cockpit";
import { dish } from "./dish";
import { docks } from "./docks";
import { engines } from "./engines";
import { hull } from "./saucer";
import type { Part } from "./materials";
import { starKey } from "../cruiser/identity";
import { Skin } from "./skin";
import { decodeFalconParameters, falconDesign } from "./parameters";
import type { FalconParameters } from "./parameters";
import { mandible } from "./prow";

const edition = {
  provider: starKey("yt1300Freighter"),
  design: falconDesign,
  path: "/millennium-falcon",
  decode: decodeFalconParameters,
  construction,
  limits,
};
const surfaces = [
  ["hull", hull],
  ["portMandible", mandible],
  ["starboardMandible", mandible, -1],
  ["docks", docks],
  ["cockpit", cockpit],
  ["dish", dish],
  ["engines", engines],
] as const;

/** Sealed assignments, stable variation and the independent construction witness. */
export type FalconRecipe = ExteriorRecipe<FalconParameters>;

/** @param record - Verified common envelope. @returns Original, fully assigned class recipe. */
export function decodeFalconRecipe(record: PreparedAsset): FalconRecipe {
  return decodeExterior(edition, record);
}

/** Stateless worker provider. The class owns its geometry and versioned
 * parameter contract. The shared exterior adapter owns budgets and replay. */
export class FalconBuilder implements Provider<FalconParameters, FalconRecipe, BuiltAsset> {
  /** @param packageDigest - Verified pack installation. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Local assignments and seed. @param control - Cancellation.
   * @returns A sealed class recipe or classified resource stop.
   */
  public prepare(input: ProviderInput<FalconParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Verified recipe and requested LOD. @param control - Worker fence.
   * @returns Fresh transferable geometry or a classified stop.
   */
  public build(input: BuildRequest<FalconRecipe>, control: ProviderControl) {
    return buildAssemblies<FalconParameters, Skin, Part>(edition, Skin, surfaces, input, control);
  }
}
