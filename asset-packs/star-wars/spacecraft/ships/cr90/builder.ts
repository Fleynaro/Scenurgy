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
import { cr90Construction, drawing, limits } from "./construction";
import { dimensions } from "./drawing";
import { cr90Design, cr90Provider, type Finish } from "./identity";
import { decodeCr90Parameters, type Cr90Controls, type Cr90Parameters } from "./parameters";

const edition = {
  provider: cr90Provider,
  design: cr90Design,
  path: "/cr90",
  assemblyCount: 1,
  decode: decodeCr90Parameters,
  construction: cr90Construction,
  limits,
};
export type Cr90Recipe = ExteriorRecipe<Cr90Parameters>;
/** @param prepared - Validated envelope. @returns Complete v1 shape, never implicitly patched. */
export const decodeCr90Recipe = (prepared: PreparedAsset) => decodeExterior(edition, prepared);

/** A common drawing, packed by material rather than one GPU draw per fixture. */
class Yard extends Metal<Cr90Controls, Finish> {
  /** @param part - Draw stem. @param p - Full replay. @param level - Selected LOD. */
  constructor(part: string, p: Cr90Parameters, level: number) {
    const { x, k } = dimensions(p);
    super(part, p, level, k, x);
  }
}
/** Worker-local operation with no mutable buffers retained across requests. */
export class Cr90Builder implements Provider<Cr90Parameters, Cr90Recipe, BuiltAsset> {
  /** @param digest - Exact host catalog pin. */
  constructor(private readonly digest: string) {}
  /** @param input - Typed ship assignments. @param control - Cancellation signal. @returns Sealed graph or classified refusal. */
  prepare(input: ProviderInput<Cr90Parameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param request - Admitted graph and lease. @param control - Job cancellation.
   * @returns Owned buffers at exactly one LOD. A single two-pass job covers all paints. */
  build(request: BuildRequest<Cr90Recipe>, control: ProviderControl): ProviderResult<BuiltAsset> {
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
export function linkCr90(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: cr90Provider,
    params: decodeCr90Parameters,
    prepared: decodeCr90Recipe,
    create: () => new Cr90Builder(pin.digest),
  });
}
