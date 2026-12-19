import { type GalleryValues } from "@scenurgy/asset-sdk";
import { TowerStock } from "../bridge/stock";
import { readReplacementSettings, type BridgeModule } from "./contract";
import { finishReplacementBridge } from "./materials";
import { buildShell, buildShellFrontage } from "./shell";
import { buildDecks } from "./decks";
import { buildConsoles } from "./consoles";
import { buildFittings } from "./fittings";

/** These four independently authored populations share only physical datums, PBR finishes
 * and the target LOD. In particular there is no glTF fetch, mesh-decimation/import path
 * or dependency on the installed Venator's legacy bridge. */
const modules: readonly BridgeModule[] = [buildShell, buildDecks, buildConsoles, buildFittings];

/** @param edits - Optional finish/LOD/editable review controls in gallery schema units.
 * @returns The real intact standalone room and its named pick/collision geometry.
 * Inspection cutaways are applied after fabrication; there is no ship mount or level port. */
export async function buildVenatorReplacementBridge(edits: GalleryValues = {}) {
  const settings = readReplacementSettings(edits);
  const yard = new TowerStock("bridge", settings.lod, settings);
  const room = await yard.finishModule(() => {
    for (const fabricate of modules) fabricate(yard, settings.seed);
  }, []);
  return { ...room, meshes: finishReplacementBridge(room.meshes, settings), settings };
}

/** @param glow - Optional lighting circuit for the retained static draft.
 * @returns A cheap Far representation in the original room frame. All
 * authored glazing and mullion positions agree with the intact room. */
export async function buildVenatorBridgeFrontage(glow?: number) {
  const settings = readReplacementSettings({
    lod: 2,
    deckReflection: 0,
    ...(glow === undefined ? {} : { glow }),
  });
  const yard = new TowerStock("bridge", 2, settings);
  const room = await yard.finishModule(() => buildShellFrontage(yard), []);
  return { ...room, meshes: finishReplacementBridge(room.meshes, settings) };
}
