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
import { drawing, eta2Construction, limits } from "./construction";
import { eta2Provider, eta2Design } from "./identity";
import { decodeEta2Parameters } from "./parameters";
import type { Eta2Parameters } from "./parameters";
import { fabricate } from "./surfaces";

/** Exactly one bounded assembly: one pass through the drawing, one buffer pack. */
const edition = {
  provider: eta2Provider,
  design: eta2Design,
  path: "/eta2",
  assemblyCount: 1,
  decode: decodeEta2Parameters,
  construction: eta2Construction,
  limits,
};
export type Eta2Recipe = ExteriorRecipe<Eta2Parameters>;
/** @param prepared - Common verified recipe. @returns Pinned v1 ship; no fallback for missing saved values. */
export const decodeEta2Recipe = (prepared: PreparedAsset) => decodeExterior(edition, prepared);

/** Stateless worker operation. Only the verified installation digest survives a job. */
export class Eta2Builder implements Provider<Eta2Parameters, Eta2Recipe, BuiltAsset> {
  /** @param digest - Host-admitted pack hash. */
  constructor(private readonly digest: string) {}
  /** @param input - Full request. @param control - Cancellation fence. @returns Sealed occurrence tree or a resource stop. */
  prepare(input: ProviderInput<Eta2Parameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param input - Requested representation of the verified recipe. @param control - Job fence.
   * @returns Fresh transferable buffers. Check budget before any geometry allocation. */
  build(
    { prepared, level, budget }: BuildRequest<Eta2Recipe>,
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
      drawing(prepared.parameters),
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
export function linkEta2(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: eta2Provider,
    params: decodeEta2Parameters,
    prepared: decodeEta2Recipe,
    create: () => new Eta2Builder(pin.digest),
  });
}
