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
import { drawing, limits, torrentConstruction } from "./construction";
import { torrentDesign, torrentProvider, type Finish } from "./identity";
import {
  decodeTorrentParameters,
  type TorrentControls,
  type TorrentParameters,
} from "./parameters";

const edition = {
  provider: torrentProvider,
  design: torrentDesign,
  path: "/torrent",
  assemblyCount: 1,
  decode: decodeTorrentParameters,
  construction: torrentConstruction,
  limits,
};
export type TorrentRecipe = ExteriorRecipe<TorrentParameters>;
/** @param record - SDK envelope. @returns Version-checked complete assignments. */
export const decodeTorrentRecipe = (record: PreparedAsset) => decodeExterior(edition, record);

/** Batches all articulated plates by appearance, retaining individual pick ranges. */
class Yard extends Metal<TorrentControls, Finish> {
  /** @param root - Assembly name. @param p - Directed drawing. @param level - Observer LOD. */
  constructor(root: string, p: TorrentParameters, level: number) {
    super(root, p, level, 1);
  }
}
/** Stateless SDK operation. No browser, renderer or game state survives a job. */
export class TorrentBuilder implements Provider<TorrentParameters, TorrentRecipe, BuiltAsset> {
  /** @param digest - Exact pack hash selected by the host registry. */
  constructor(private readonly digest: string) {}
  /** @param input - Admitted drawing. @param control - Job fence. @returns Sealed graph or a resource refusal. */
  prepare(input: ProviderInput<TorrentParameters>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param input - Requested LOD of a verified recipe. @param control - Job fence.
   * @returns Fresh indexed geometry with bounded passes or an explicit refusal. */
  build(input: BuildRequest<TorrentRecipe>, control: ProviderControl): ProviderResult<BuiltAsset> {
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
export function linkTorrent(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: torrentProvider,
    params: decodeTorrentParameters,
    prepared: decodeTorrentRecipe,
    create: () => new TorrentBuilder(pin.digest),
  });
}
