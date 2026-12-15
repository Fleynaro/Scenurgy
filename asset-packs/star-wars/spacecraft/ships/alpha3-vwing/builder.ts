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
import { drawing, limits, nimbusConstruction } from "./construction";
import { scale } from "./drawing";
import { nimbusDesign, nimbusProvider, type Finish } from "./identity";
import { decodeNimbusParameters, type NimbusControls, type NimbusParameters } from "./parameters";

const edition = {
  provider: nimbusProvider,
  design: nimbusDesign,
  path: "/nimbus",
  assemblyCount: 1,
  decode: decodeNimbusParameters,
  construction: nimbusConstruction,
  limits,
};
export type NimbusRecipe = ExteriorRecipe<NimbusParameters>;
/** @param record - SDK envelope. @returns Version-checked complete assignments. */
export const decodeNimbusRecipe = (record: PreparedAsset) => decodeExterior(edition, record);

/** Batches the airframe by appearance, retaining individual pick ranges. */
class Yard extends Metal<NimbusControls, Finish> {
  /** @param root - Assembly name. @param p - Directed drawing. @param level - Observer LOD. */
  constructor(root: string, p: NimbusParameters, level: number) {
    super(root, p, level, scale(p));
  }
}
/** Stateless SDK operation. No browser, renderer or game state survives a job. */
export class NimbusBuilder implements Provider<NimbusParameters, NimbusRecipe, BuiltAsset> {
  /** @param digest - Exact pack hash selected by the host registry. */
  constructor(private readonly digest: string) {}
  /** @param input - Admitted drawing. @param control - Job fence. @returns Sealed graph or a resource refusal. */
  prepare(input: ProviderInput<NimbusParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param input - Requested LOD of a verified recipe. @param control - Job fence.
   * @returns Fresh indexed geometry with bounded passes or an explicit refusal. */
  build(input: BuildRequest<NimbusRecipe>, control: ProviderControl): ProviderResult<BuiltAsset> {
    let list: ReturnType<typeof drawing> | undefined;
    return buildAssemblies(
      edition,
      Yard,
      [
        [
          "keel",
          (s: Yard) => {
            list ??= drawing(s.params, input.level === 0 ? input.geometryQuality : undefined);
            for (const piece of list) {
              control.signal.throwIfAborted();
              s.emit(piece);
            }
          },
        ],
      ],
      input,
      control,
    );
  }
}
/** @param pin - Checked opt-in inspection pin. @returns Independent worker provider. */
export function linkNimbus(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: nimbusProvider,
    params: decodeNimbusParameters,
    prepared: decodeNimbusRecipe,
    create: () => new NimbusBuilder(pin.digest),
  });
}
