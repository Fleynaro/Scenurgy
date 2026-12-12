import type {
  BuildRequest,
  BuiltAsset,
  InstalledProvider,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { decodeExterior, prepareExterior } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { assemble } from "./assembly";
import { construction, limits } from "./construction";
import { royalProvider, royalDesign } from "./identity";
import { decodeRoyalParameters } from "./parameters";
import type { RoyalParameters } from "./parameters";
import { fabricate } from "./skin";

/** Exactly one bounded assembly: one pass through the drawing, one buffer pack. */
const edition = {
  provider: royalProvider,
  design: royalDesign,
  path: "/nubian",
  assemblyCount: 1,
  decode: decodeRoyalParameters,
  construction,
  limits,
};
export type RoyalRecipe = ExteriorRecipe<RoyalParameters>;
/** @param prepared - Common verified recipe. @returns Pinned v1 ship; no fallback for missing saved values. */
export const decodeRoyalRecipe = (prepared: PreparedAsset) => decodeExterior(edition, prepared);

/** Stateless worker operation. Only the verified installation digest survives a job. */
export class RoyalBuilder implements Provider<RoyalParameters, RoyalRecipe, BuiltAsset> {
  /** @param digest - Host-admitted pack hash. */
  constructor(private readonly digest: string) {}
  /** @param input - Full request. @param control - Cancellation fence. @returns Sealed occurrence tree or a resource stop. */
  prepare(input: ProviderInput<RoyalParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param input - Requested representation of the verified recipe. @param control - Job fence.
   * @returns Fresh transferable buffers. Check budget before any geometry allocation. */
  build(
    { prepared, level, budget }: BuildRequest<RoyalRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const limit = limits[level];
    if (!Number.isInteger(level) || !limit) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 2 || budget.triangles < limit.maxTriangles || budget.bytes < limit.maxBytes)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const geometry = fabricate(prepared.parameters, level, (p, add) => {
      assemble(p, (f) => {
        control.signal.throwIfAborted();
        add(f);
      });
    });
    control.signal.throwIfAborted();
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: prepared.digest, level, geometry },
    };
  }
}
/** @param pin - Admitted manifest pin. @returns Provider-local operation and replay codec. */
export function linkNabooRoyalStarship(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: royalProvider,
    params: decodeRoyalParameters,
    prepared: decodeRoyalRecipe,
    create: () => new RoyalBuilder(pin.digest),
  });
}
