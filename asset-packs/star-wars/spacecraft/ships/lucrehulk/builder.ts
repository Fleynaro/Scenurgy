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
import {
  buildAssemblies,
  decodeExterior,
  prepareExterior,
  type ExteriorRecipe,
} from "../../shared/exterior";
import { Metal } from "../../shared/sheet-metal";
import { lucrehulkConstruction, drawing, limits } from "./construction";
import { lucrehulkDesign, lucrehulkProvider, type Finish } from "./identity";
import {
  decodeLucrehulkParameters,
  type LucrehulkControls,
  type LucrehulkParameters,
} from "./parameters";

const edition = {
  provider: lucrehulkProvider,
  design: lucrehulkDesign,
  path: "/lucrehulk",
  assemblyCount: 1,
  decode: decodeLucrehulkParameters,
  construction: lucrehulkConstruction,
  limits,
};
export type LucrehulkRecipe = ExteriorRecipe<LucrehulkParameters>;
/** @param prepared - Validated envelope. @returns Complete v1 shape, never implicitly patched. */
export const decodeLucrehulkRecipe = (prepared: PreparedAsset) => decodeExterior(edition, prepared);

/** A common drawing, packed by material rather than one GPU draw per fixture. */
class Yard extends Metal<LucrehulkControls, Finish> {
  /** @param part - Draw stem. @param p - Full replay. @param level - Selected LOD. */
  constructor(part: string, p: LucrehulkParameters, level: number) {
    // The 1,000-unit drawing is scaled uniformly; bearings, pad contact and both mouths move together.
    super(part, p, level, p.diameter / 1000);
  }
}
/** Worker-local operation with no mutable buffers retained across requests. */
export class LucrehulkBuilder
  implements Provider<LucrehulkParameters, LucrehulkRecipe, BuiltAsset>
{
  /** @param digest - Exact host catalog pin. */
  constructor(private readonly digest: string) {}
  /** @param input - Typed ship assignments. @param control - Cancellation signal. @returns Sealed graph or classified refusal. */
  prepare(input: ProviderInput<LucrehulkParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param request - Admitted graph and lease. @param control - Job cancellation.
   * @returns Owned buffers at exactly one LOD. A single two-pass job covers all paints. */
  build(
    request: BuildRequest<LucrehulkRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    let parts: ReturnType<typeof drawing> | undefined;
    return buildAssemblies(
      edition,
      Yard,
      [
        [
          "hull",
          (s: Yard) => {
            parts ??= drawing(s.params);
            for (const piece of parts) {
              control.signal.throwIfAborted();
              s.emit(piece);
            }
          },
        ],
      ],
      request,
      control,
    );
  }
}
/** @param pin - Bound edition. @returns Independent class registration. */
export function linkLucrehulk(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: lucrehulkProvider,
    params: decodeLucrehulkParameters,
    prepared: decodeLucrehulkRecipe,
    create: () => new LucrehulkBuilder(pin.digest),
  });
}
