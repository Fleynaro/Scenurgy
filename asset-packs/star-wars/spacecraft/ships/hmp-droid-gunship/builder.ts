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
import { hmpConstruction, drawing, limits } from "./construction";
import { dimensions } from "./drawing";
import { hmpDesign, hmpProvider, type Finish } from "./identity";
import { decodeHmpParameters, type HmpControls, type HmpParameters } from "./parameters";

const edition = {
  provider: hmpProvider,
  design: hmpDesign,
  path: "/hmp",
  assemblyCount: 1,
  decode: decodeHmpParameters,
  construction: hmpConstruction,
  limits,
};
export type HmpRecipe = ExteriorRecipe<HmpParameters>;
/** @param prepared - Validated envelope. @returns Complete v1 shape, never implicitly patched. */
export const decodeHmpRecipe = (prepared: PreparedAsset) => decodeExterior(edition, prepared);

/** A common drawing, packed by material rather than one GPU draw per fixture. */
class Yard extends Metal<HmpControls, Finish> {
  /** @param part - Draw stem. @param p - Full replay. @param level - Selected LOD. */
  constructor(part: string, p: HmpParameters, level: number) {
    const { x, k } = dimensions(p);
    super(part, p, level, k, x);
  }
}
/** Worker-local operation with no mutable buffers retained across requests. */
export class HmpBuilder implements Provider<HmpParameters, HmpRecipe, BuiltAsset> {
  /** @param digest - Exact host catalog pin. */
  constructor(private readonly digest: string) {}
  /** @param input - Typed ship assignments. @param control - Cancellation signal. @returns Sealed graph or classified refusal. */
  prepare(input: ProviderInput<HmpParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param request - Admitted graph and lease. @param control - Job cancellation.
   * @returns Owned buffers at exactly one LOD. A single two-pass job covers all paints. */
  build(request: BuildRequest<HmpRecipe>, control: ProviderControl): ProviderResult<BuiltAsset> {
    let parts: ReturnType<typeof drawing> | undefined;
    return buildAssemblies(
      edition,
      Yard,
      [
        [
          "hull",
          (s: Yard) => {
            parts ??= drawing(s.params, request.level === 0 ? request.geometryQuality : undefined);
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
export function linkHmp(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: hmpProvider,
    params: decodeHmpParameters,
    prepared: decodeHmpRecipe,
    create: () => new HmpBuilder(pin.digest),
  });
}
