import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  InstalledProvider,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { buildAssemblies, decodeExterior, prepareExterior } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { commandIsland } from "./bridge";
import type { Part } from "../cruiser/materials";
import { inspectionEngineBank } from "./drives";
import { venatorSockets } from "./mounts";
import { refitConstruction, refitLimits } from "./refit-construction";
import { shutters, upperHull } from "./refit-deck";
import {
  decodeVenatorRefitParameters,
  venatorRefitDesign,
  venatorRefitProvider,
} from "./refit-parameters";
import type { VenatorRefitParameters } from "./refit-parameters";
import { RefitSkin } from "./refit-skin";
import { ventral } from "./ventral";
import { refitWing } from "./refit-waist";

export {
  decodeVenatorRefitParameters,
  venatorRefitDesign,
  venatorRefitProvider,
  refitDefaults,
  refitRanges,
} from "./refit-parameters";
export type { VenatorRefitParameters } from "./refit-parameters";
export { refitSymbols } from "./refit-skin";

const edition = {
  provider: venatorRefitProvider,
  design: venatorRefitDesign,
  path: "/venator-refit",
  decode: decodeVenatorRefitParameters,
  construction: refitConstruction,
  limits: refitLimits,
  // Independently picked pieces share their parent job and its two-pass writer.
  assemblyCount: 7,
};

/** @param m - Complete exterior. V2's reserved inspection pair has real
 * spaces behind both front belts. Historical direct builds can retain their
 * one rectangular starboard socket without changing the saved recipe. */
function towers(m: RefitSkin) {
  commandIsland(m, (side) => ({
    open: side > 0 && m.fitted && !m.params.pairedBridge,
    paired: m.fitted && m.params.pairedBridge === true,
    width: venatorSockets.bridge.width,
    use(component) {
      switch (component) {
        case "foundation":
          m.use("bridge");
          break;
        case "pylon":
          m.use(side < 0 ? "portPylon" : "starboardPylon");
          break;
        case "pod":
          m.use(side < 0 ? "portPod" : "starboardPod");
          break;
        case "visor":
          m.use(side < 0 ? "portVisor" : "starboardVisor");
          break;
      }
    },
  }));
}

/** Sealed v2 parameters, independent of view, residency and transferred buffers. */
export type VenatorRefitRecipe = ExteriorRecipe<VenatorRefitParameters>;

/** @param record - Verified SDK envelope. @returns Exact v2 edition, never a v1 fallback. */
export function decodeVenatorRefitRecipe(record: PreparedAsset): VenatorRefitRecipe {
  return decodeExterior(edition, record);
}

/** Exterior-only worker operation scoped to the carrier inspection installation.
 * It emits the cut surfaces, not a nested build request for the interior. */
export class VenatorRefitBuilder
  implements Provider<VenatorRefitParameters, VenatorRefitRecipe, BuiltAsset>
{
  /** @param packageDigest - Host-verified installation. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Sparse controls. @param control - Cancellation fence.
   * @returns A sealed carrier recipe or a classified resource stop. */
  public prepare(input: ProviderInput<VenatorRefitParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Verified recipe and LOD. @param control - Worker cancellation.
   * @returns Only the requested geometry and independently mapped surface ranges. */
  public build(input: BuildRequest<VenatorRefitRecipe>, control: ProviderControl) {
    return buildAssemblies<VenatorRefitParameters, RefitSkin, Part>(
      edition,
      RefitSkin,
      [
        ["hull", upperHull],
        ["portWing", refitWing, -1],
        ["starboardWing", refitWing],
        ["hangar", shutters],
        ["bridge", towers],
        ["keel", ventral],
        [
          "engines",
          (m) => {
            inspectionEngineBank(m, (part) => {
              m.use(part);
            });
          },
        ],
      ],
      input,
      control,
    );
  }
}

/** @param pin - Isolated inspection manifest. @returns Worker-local v2 operation. */
export function linkVenatorRefit(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: venatorRefitProvider,
    params: decodeVenatorRefitParameters,
    prepared: decodeVenatorRefitRecipe,
    create: () => new VenatorRefitBuilder(pin.digest),
  });
}
