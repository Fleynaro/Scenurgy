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
import { drawing, limits, triConstruction } from "./construction";
import { scale } from "./drawing";
import { triDesign, triProvider, type Finish } from "./identity";
import { decodeTriParameters, type TriControls, type TriParameters } from "./parameters";

const edition = {
  provider: triProvider,
  design: triDesign,
  path: "/tri",
  assemblyCount: 1,
  decode: decodeTriParameters,
  construction: triConstruction,
  limits,
};
export type TriRecipe = ExteriorRecipe<TriParameters>;
/** @param record - SDK envelope. @returns Version-checked complete assignments. */
export const decodeTriRecipe = (record: PreparedAsset) => decodeExterior(edition, record);

/** Batches all three sectors by appearance, retaining individual pick ranges. */
class Yard extends Metal<TriControls, Finish> {
  /** @param root - Assembly name. @param p - Directed drawing. @param level - Observer LOD. */
  constructor(root: string, p: TriParameters, level: number) {
    super(root, p, level, scale(p));
  }
}
/** Stateless SDK operation. No browser, renderer or game state survives a job. */
export class TriFighterBuilder implements Provider<TriParameters, TriRecipe, BuiltAsset> {
  /** @param digest - Exact pack hash selected by the host registry. */
  constructor(private readonly digest: string) {}
  /** @param input - Admitted drawing. @param control - Job fence. @returns Sealed graph or a resource refusal. */
  prepare(input: ProviderInput<TriParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param input - Requested LOD of a verified recipe. @param control - Job fence.
   * @returns Fresh indexed geometry with bounded passes or an explicit refusal. */
  build(input: BuildRequest<TriRecipe>, control: ProviderControl): ProviderResult<BuiltAsset> {
    let list: ReturnType<typeof drawing> | undefined;
    return buildAssemblies(
      edition,
      Yard,
      [
        [
          "core",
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
export function linkTriFighter(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: triProvider,
    params: decodeTriParameters,
    prepared: decodeTriRecipe,
    create: () => new TriFighterBuilder(pin.digest),
  });
}
