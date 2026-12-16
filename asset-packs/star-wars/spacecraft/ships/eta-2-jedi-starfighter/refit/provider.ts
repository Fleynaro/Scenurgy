import {
  linkAssetProvider,
  type BuildRequest,
  type BuiltAsset,
  type InstalledProvider,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { decodeExterior, prepareExterior, type ExteriorRecipe } from "../../../shared/exterior";
import { drawing, eta2Construction, limits } from "../construction";
import { fabricate } from "../surfaces";
import {
  actisDesign,
  actisProvider,
  decodeActis,
  inspectionSymbols,
  type ActisParameters,
} from "./controls";

const edition = {
  provider: actisProvider,
  design: actisDesign,
  path: "/actis",
  assemblyCount: 1,
  decode: decodeActis,
  construction: (p: ActisParameters) => eta2Construction(p, p),
  limits,
};
type ActisRecipe = ExteriorRecipe<ActisParameters>;

/** @returns A private inspection catalog with a distinct provider and edition.
 * The pack's authoritative World manifest is not modified or rehashed. */
export async function actisInspectionManifest() {
  const { starWarsManifest } = await import("../../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-actis.2",
    symbols: [...starWarsManifest.symbols, ...inspectionSymbols],
  };
}

/** One SDK operation per Models worker, never a second card or a v1 recipe rewrite. */
export class ActisInspectionBuilder implements Provider<ActisParameters, ActisRecipe, BuiltAsset> {
  /** @param digest - Inspected catalog pin. */
  constructor(private readonly digest: string) {}
  /** @param input - Validated airframe. @param control - Worker fence.
   * @returns Sealed budgeted construction with physical seat and bay ports. */
  prepare(input: ProviderInput<ActisParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param request - Requested LOD only. @param control - Worker fence.
   * @returns Transferable buffers with independent occurrence ranges or a budget stop. */
  build(
    { prepared, level, budget, geometryQuality }: BuildRequest<ActisRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const limit = limits[level];
    if (!Number.isInteger(level) || !limit) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 2 || budget.triangles < limit.maxTriangles || budget.bytes < limit.maxBytes)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const p = prepared.parameters,
      geometry = fabricate(
        p,
        level,
        drawing(p, p, level === 0 ? geometryQuality : undefined),
        control.signal,
      );
    control.signal.throwIfAborted();
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: prepared.digest, level, geometry },
    };
  }
}
/** @param pin - Inspection-only manifest. @returns Strict codec and transfer operation. */
export function linkActis(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: actisProvider,
    params: decodeActis,
    prepared: (record: PreparedAsset) => decodeExterior(edition, record),
    create: () => new ActisInspectionBuilder(pin.digest),
  });
}
