import type { Socket } from "@scenurgy/levels-pack";
import { buildTower } from "../build";
import { councilDefaults, type TowerLod, type TowerSettings } from "../controls";

/** High Council Chamber entry point. @param lod - Current detail.
 * @param edits - Omitted values inherit the reference set, not a fixed mesh.
 * @param origin - Optional Levels room socket. @returns One occupied or
 * empty chamber with a real passage and fitted chair frames. */
export function buildHighCouncilChamber(
  lod: TowerLod = 0,
  edits: Partial<TowerSettings> = {},
  origin?: Socket,
) {
  return buildTower(councilDefaults, lod, edits, origin);
}
