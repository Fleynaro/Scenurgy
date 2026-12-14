import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import { buildAssemblies, decodeExterior, prepareExterior } from "../../shared/exterior";
import type { ExteriorRecipe } from "../../shared/exterior";
import { starKey } from "../../ships/cruiser/identity";
import { construction, limits } from "./construction";
import { dish } from "./dish";
import { framework } from "./framework";
import { hull } from "./hull";
import { owners } from "./materials";
import type { StationPart } from "./materials";
import { StationMesh } from "./mesh";
import { deathStarDesign, decodeDeathStarParameters } from "./parameters";
import type { DeathStarParameters } from "./parameters";
import { trench } from "./trench";

const edition = {
  provider: starKey("deathStarStation"),
  design: deathStarDesign,
  path: "/death-star",
  decode: decodeDeathStarParameters,
  construction,
  limits,
};
const surfaces = { hull, trench, dish, framework };

/** Checked, replayable station controls and construction evidence. */
export type DeathStarRecipe = ExteriorRecipe<DeathStarParameters>;

/** @param record - Verified SDK envelope. @returns Original complete station assignments. */
export function decodeDeathStarRecipe(record: PreparedAsset): DeathStarRecipe {
  return decodeExterior(edition, record);
}

/** One exterior operation for every completion state and carriage position. */
export class DeathStarBuilder
  implements Provider<DeathStarParameters, DeathStarRecipe, BuiltAsset>
{
  /** @param packageDigest - Host-verified pack identity. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Pinned operation request. @param control - Worker cancellation.
   * @returns Sealed assignment or classified budget stop.
   */
  public prepare(input: ProviderInput<DeathStarParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Checked recipe with demand level. @param control - Active worker fence.
   * @returns Only the requested level, with fresh transferable buffers.
   */
  public build(input: BuildRequest<DeathStarRecipe>, control: ProviderControl) {
    const jobs = owners(input.prepared.parameters).map((part) => [part, surfaces[part]] as const);
    return buildAssemblies<DeathStarParameters, StationMesh, StationPart>(
      edition,
      StationMesh,
      jobs,
      input,
      control,
    );
  }
}
