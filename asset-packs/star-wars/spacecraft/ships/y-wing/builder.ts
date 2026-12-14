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
import { drawing, yWingConstruction, limits } from "./construction";
import { yWingProvider, yWingDesign } from "./identity";
import { decodeYWingParameters } from "./parameters";
import type { YWingParameters } from "./parameters";
import { fabricate } from "./surfaces";

/** Exactly one bounded assembly: one pass through the drawing, one buffer pack. */
const edition = {
  provider: yWingProvider,
  design: yWingDesign,
  path: "/yWing",
  assemblyCount: 1,
  decode: decodeYWingParameters,
  construction: yWingConstruction,
  limits,
};
export type YWingRecipe = ExteriorRecipe<YWingParameters>;
/** @param prepared - Common verified recipe. @returns Pinned v1 ship; no fallback for missing saved values. */
export const decodeYWingRecipe = (prepared: PreparedAsset) => decodeExterior(edition, prepared);

/** Stateless worker operation. Only the verified installation digest survives a job. */
export class YWingBuilder implements Provider<YWingParameters, YWingRecipe, BuiltAsset> {
  /** @param digest - Host-admitted pack hash. */
  constructor(private readonly digest: string) {}
  /** @param input - Full request. @param control - Cancellation fence. @returns Sealed occurrence tree or a resource stop. */
  prepare(input: ProviderInput<YWingParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param input - Requested representation of the verified recipe. @param control - Job fence.
   * @returns Fresh transferable buffers. Check budget before any geometry allocation. */
  build(
    { prepared, level, budget, geometryQuality }: BuildRequest<YWingRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const limit = limits[level];
    if (!Number.isInteger(level) || !limit) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 2 || budget.triangles < limit.maxTriangles || budget.bytes < limit.maxBytes)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const geometry = fabricate(
      prepared.parameters,
      level,
      drawing(prepared.parameters, level === 0 ? geometryQuality : undefined),
      control.signal,
    );
    control.signal.throwIfAborted();
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: prepared.digest, level, geometry },
    };
  }
}
/** @param pin - Admitted manifest pin. @returns Provider-local operation and replay codec. */
export function linkYWing(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: yWingProvider,
    params: decodeYWingParameters,
    prepared: decodeYWingRecipe,
    create: () => new YWingBuilder(pin.digest),
  });
}
