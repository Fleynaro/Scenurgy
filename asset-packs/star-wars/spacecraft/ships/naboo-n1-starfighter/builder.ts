import { linkAssetProvider } from "@scenurgy/asset-sdk";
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
import type { PackPin } from "@scenurgy/contracts";
import { prepareExterior, decodeExterior } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { construction, limits } from "./construction";
import { geometry } from "./geometry";
import { nabooN1Provider, nabooN1Design } from "./identity";
import { decodeNabooN1Parameters } from "./parameters";
import type { NabooN1Parameters } from "./parameters";

/** Six possible finish groups each need at most one sizing and one writing pass.
 * This is independent of how many individually labelled panels share a finish. */
const edition = {
  provider: nabooN1Provider,
  design: nabooN1Design,
  path: "/nabooN1",
  decode: decodeNabooN1Parameters,
  construction,
  limits,
  assemblyCount: 6,
};
export type NabooN1Recipe = ExteriorRecipe<NabooN1Parameters>;
/** @param record - Common checked envelope. @returns An intact version-one recipe with no silent upgrades. */
export function decodeNabooN1Recipe(record: PreparedAsset): NabooN1Recipe {
  return decodeExterior(edition, record);
}
/** Stateless across jobs. Only the installed package pin survives between requests. */
export class NabooN1Builder implements Provider<NabooN1Parameters, NabooN1Recipe, BuiltAsset> {
  /** @param packageDigest - Host-verified package digest. */
  constructor(private readonly packageDigest: string) {}
  /** @param input - Admission envelope. @param control - Worker fence.
   * @returns Prepared descriptor without a mesh reservation or World mutation. */
  public prepare(input: ProviderInput<NabooN1Parameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Checked cold or live demand. @param control - Worker cancellation.
   * @returns The one requested LOD only, or a classified refusal before allocation. */
  public build(
    input: BuildRequest<NabooN1Recipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const { level, budget, prepared } = input;
    const limit = limits[level];
    if ((level !== 0 && level !== 1 && level !== 2) || !limit)
      return { kind: "Unknown", reason: "Unsupported" };
    if (
      budget.work < edition.assemblyCount * 2 ||
      budget.bytes < limit.maxBytes ||
      budget.triangles < limit.maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const batches = geometry(prepared.parameters, level, control.signal);
    control.signal.throwIfAborted();
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: prepared.digest, level, geometry: batches },
    };
  }
}
/** @param pin - Installed manifest. @returns A worker-local link with matching live and restore codecs. */
export function linkNabooN1(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: nabooN1Provider,
    params: decodeNabooN1Parameters,
    prepared: decodeNabooN1Recipe,
    create: () => new NabooN1Builder(pin.digest),
  });
}
