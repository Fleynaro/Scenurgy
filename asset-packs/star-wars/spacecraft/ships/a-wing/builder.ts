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
import { drawing, limits, arrowConstruction } from "./construction";
import { scale } from "./drawing";
import { arrowDesign, arrowProvider, type Finish } from "./identity";
import { decodeArrowParameters, type ArrowControls, type ArrowParameters } from "./parameters";

const edition = {
  provider: arrowProvider,
  design: arrowDesign,
  path: "/arrow",
  assemblyCount: 1,
  decode: decodeArrowParameters,
  construction: arrowConstruction,
  limits,
};
export type ArrowRecipe = ExteriorRecipe<ArrowParameters>;
/** @param record - SDK envelope. @returns Version-checked complete assignments. */
export const decodeArrowRecipe = (record: PreparedAsset) => decodeExterior(edition, record);

/** Batches the airframe by appearance, retaining individual pick ranges. */
class Yard extends Metal<ArrowControls, Finish> {
  /** @param root - Assembly name. @param p - Directed drawing. @param level - Observer LOD. */
  constructor(root: string, p: ArrowParameters, level: number) {
    super(root, p, level, scale(p));
  }
}
/** Stateless SDK operation. No browser, renderer or game state survives a job. */
export class ArrowBuilder implements Provider<ArrowParameters, ArrowRecipe, BuiltAsset> {
  /** @param digest - Exact pack hash selected by the host registry. */
  constructor(private readonly digest: string) {}
  /** @param input - Admitted drawing. @param control - Job fence. @returns Sealed graph or a resource refusal. */
  prepare(input: ProviderInput<ArrowParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param input - Requested LOD of a verified recipe. @param control - Job fence.
   * @returns Fresh indexed geometry with bounded passes or an explicit refusal. */
  build(input: BuildRequest<ArrowRecipe>, control: ProviderControl): ProviderResult<BuiltAsset> {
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
export function linkArrow(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: arrowProvider,
    params: decodeArrowParameters,
    prepared: decodeArrowRecipe,
    create: () => new ArrowBuilder(pin.digest),
  });
}
