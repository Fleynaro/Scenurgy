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
import { construction, limits } from "./construction";
import type { Part } from "./materials";
import { Skin } from "./skin";
import { decodeMunificentParameters, munificentDesign, munificentProvider } from "./parameters";
import type { MunificentParameters } from "./parameters";
import { carapace, hood } from "./shell";
import { hull } from "./hull";
import { wings } from "./wings";
import { bridge } from "./bridge";
import { waist } from "./waist";
import { drives } from "./drives";
import { fins } from "./fins";

// One bounded job per selectable assembly. Both forward leaves are drawn in
// the positive half-frame. The negative transform reverses both normals and
// winding in the writer, leaving the analytic surface and decal math identical.
// The hood and the spar are continuous assemblies with their own centre seams.
const jobs = [
  ["hull", hull],
  ["portShell", carapace, -1],
  ["starboardShell", carapace],
  ["hood", hood],
  ["waist", waist],
  ["wings", wings],
  ["bridge", bridge],
  ["engines", drives],
  ["fins", fins],
] as const;

// All entry points agree on a single edition. In particular the gallery does
// not have a privileged path that accepts parameters the worker would reject.
const edition = {
  provider: munificentProvider,
  design: munificentDesign,
  path: "/munificent",
  decode: decodeMunificentParameters,
  construction,
  limits,
  assemblyCount: jobs.length,
};

/** Sealed construction and one deterministic variation key. No renderer
 * objects or borrowed index arrays cross this serialization boundary. */
export type MunificentRecipe = ExteriorRecipe<MunificentParameters>;

/** @param record - Common envelope previously checked by the registry.
 * @returns The exact versioned frigate recipe. A missing historical field
 * is an invalid replay and must never acquire a newer default on restore.
 */
export function decodeMunificentRecipe(record: PreparedAsset): MunificentRecipe {
  return decodeExterior(edition, record);
}

/** Procedural exterior for the Munificent class. All coordinates are derived
 * from a 1,000-unit side elevation, with the bow at +Z and the mast at +Y.
 * The common writer converts to metres once and allows a nonuniform beam.
 */
export class MunificentBuilder
  implements Provider<MunificentParameters, MunificentRecipe, BuiltAsset>
{
  /** @param packageDigest - Host-verified installation that owns this drawing. */
  public constructor(private readonly packageDigest: string) {}
  /** @param input - Sparse local constraints, seed, frame and resource lease.
   * @param control - Job cancellation fence.
   * @returns A replayable witness or a classified stop. Construction includes
   * the full fork clearance and contacts before any vertex allocation.
   */
  public prepare(input: ProviderInput<MunificentParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.packageDigest, input, control);
  }
  /** @param input - Prepared host request for one camera-dependent detail level.
   * @param control - Checked before every assembly by the shared exterior driver.
   * @returns Fresh transferable buffers for this demand or a resource failure.
   * Independent jobs keep the same draw order across replay and camera edits.
   */
  public build(input: BuildRequest<MunificentRecipe>, control: ProviderControl) {
    return buildAssemblies<MunificentParameters, Skin, Part>(edition, Skin, jobs, input, control);
  }
}
