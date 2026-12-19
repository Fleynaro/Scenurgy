import { type GalleryValues } from "@scenurgy/asset-sdk";
import { TowerStock } from "../bridge/stock";
import { readReplacementSettings, type BridgeModule } from "./contract";
import { finishReplacementBridge } from "./materials";
import { buildShell } from "./shell";
import { buildDecks } from "./decks";
import { buildConsoles } from "./consoles";
import { buildFittings } from "./fittings";

/** These four independently authored populations share only physical datums, PBR finishes
 * and the target LOD. In particular there is no glTF fetch, mesh-decimation/import path
 * or dependency on the installed Venator's legacy bridge. */
function modules(inPod: boolean): readonly BridgeModule[] {
  return [buildShell, (yard, seed) => buildDecks(yard, seed, inPod), buildConsoles, buildFittings];
}

/** @param edits - Optional finish/LOD/editable review controls in gallery schema units.
 * @param inPod - Explicit carrier fit for the concealed service runs and side-floor seals.
 * @returns The real intact standalone room and its named pick/collision geometry.
 * Inspection cutaways are applied after fabrication; there is no ship mount or level port. */
export async function buildVenatorReplacementBridge(edits: GalleryValues = {}, inPod = false) {
  const settings = readReplacementSettings(edits);
  const yard = new TowerStock("bridge", settings.lod, settings);
  const room = await yard.finishModule(() => {
    for (const fabricate of modules(inPod)) fabricate(yard, settings.seed);
  }, []);
  return { ...room, meshes: finishReplacementBridge(room.meshes, settings), settings };
}
