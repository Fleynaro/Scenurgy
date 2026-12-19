import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import { prepareExterior, decodeExterior, buildAssemblies } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { decodeImperialParameters, imperialDesign, imperialProvider } from "./parameters";
import type { ImperialParameters } from "./parameters";
import { construction, limits } from "./construction";
import { ImperialMesh } from "./mesh";
import type { Part } from "./materials";
import { hull } from "./hull";
import { bridge } from "./bridge";
import { drives } from "./drives";
import { transom } from "./transom";
import { bay, bulb } from "./bay";

/** The same pinned assignments and ceilings govern initial admission and cold replay. */
const edition = {
  provider: imperialProvider,
  design: imperialDesign,
  path: "/star-destroyer",
  decode: decodeImperialParameters,
  construction,
  limits,
};

/** Full class assignment and the immutable key used to sample independent panel sites. */
export type ImperialRecipe = ExteriorRecipe<ImperialParameters>;
/** @param record - Checked SDK envelope. @returns Complete recipe for this edition of the ship. */
export function decodeImperialRecipe(record: PreparedAsset): ImperialRecipe {
  return decodeExterior(edition, record);
}

/** Worker-local shipyard. The prepared ship is independent of the resident level of detail. */
export class ImperialBuilder implements Provider<ImperialParameters, ImperialRecipe, BuiltAsset> {
  /** @param packageDigest - Registry-verified digest of the installed pack.
   * @param writer - Projection fixed by that installation, never by saved inputs. */
  public constructor(
    private readonly packageDigest: string,
    // Only the isolated Models link supplies an alternate projection.
    private readonly writer: typeof ImperialMesh = ImperialMesh,
    private readonly makeConstruction: typeof construction = construction,
  ) {}
  /** @param input - Assigned fleet member. @param control - Cancellation and budget fence.
   * @returns A sealed exterior with stable part addresses, contacts, slots and one dock datum.
   */
  public prepare(input: ProviderInput<ImperialParameters>, control: ProviderControl) {
    return prepareExterior({ ...edition, construction: this.makeConstruction }, this.packageDigest, input, control);
  }
  /** @param input - Verified recipe and requested detail. @param control - Job fence.
   * @returns Fresh buffers for just this LOD. Each of the six jobs groups equal
   * finishes while preserving the semantic owner of each contiguous index range.
   */
  public build(input: BuildRequest<ImperialRecipe>, control: ProviderControl) {
    return buildAssemblies<ImperialParameters, ImperialMesh, Part>(
      edition,
      this.writer,
      [
        ["hull", hull],
        ["transom", transom],
        ["bay", bay],
        ["bulb", bulb],
        ["terraceBase", bridge],
        ["drive.center", drives],
      ],
      input,
      control,
    );
  }
}
