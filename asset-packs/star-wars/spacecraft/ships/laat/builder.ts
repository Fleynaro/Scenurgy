import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import { prepareExterior, decodeExterior, buildAssemblies } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { decodeLaatParameters, laatDesign, laatProvider } from "./parameters";
import type { LaatParameters } from "./parameters";
import { construction, limits } from "./construction";
import { Skin } from "./skin";
import type { Part } from "./materials";
import { hull, canopy } from "./fuselage";
import { cabin, doors } from "./bay";
import { blisters, wingBubble } from "./blisters";
import { wing } from "./wings";
import { nacelles } from "./nacelles";
const edition = {
  provider: laatProvider,
  design: laatDesign,
  path: "/laat",
  decode: decodeLaatParameters,
  construction,
  limits,
};

/** @param m - Wing plating. @param variation - Paired covers share the same key on each side. */
function wingAndWindow(m: Skin, variation: number) {
  wing(m, variation);
  wingBubble(m);
}
/** Sealed member of the transport family, including the exact finish and variation key. */
export type LaatRecipe = ExteriorRecipe<LaatParameters>;
/** @param record - Checked SDK envelope. @returns Admitted v1 recipe with all controls pinned. */
export function decodeLaatRecipe(record: PreparedAsset): LaatRecipe {
  return decodeExterior(edition, record);
}

/** Stateless, worker-local builder. Preparation retains no geometry buffers.
 * A canceled or unsupported rebuild leaves the sealed source recipe unchanged.
 */
export class LaatBuilder implements Provider<LaatParameters, LaatRecipe, BuiltAsset> {
  /** @param packageDigest - Installed manifest digest verified by the registry. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Bounded request. @param control - Job fence. @returns Pinned recipe or a classified stop. */
  public prepare(input: ProviderInput<LaatParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Verified cold or live recipe. @param control - Worker fence.
   * @returns Only the requested level, with one transferable batch per active part and finish.
   */
  public build(input: BuildRequest<LaatRecipe>, control: ProviderControl) {
    // The job list mirrors construction ownership. With pods removed, neither
    // preparation nor fabrication should reserve passes for absent hardware.
    return buildAssemblies<LaatParameters, Skin, Part>(
      edition,
      Skin,
      [
        ["hull", hull],
        ["canopy", canopy],
        ["cabin", cabin],
        ["doors", doors],
        ["nacelles", nacelles],
        ...(input.prepared.parameters.sidePods ? [["pods", blisters] as const] : []),
        ["portWing", wingAndWindow, -1],
        ["starboardWing", wingAndWindow],
      ],
      input,
      control,
    );
  }
}
