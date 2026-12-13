import type { Socket } from "@scenurgy/levels-pack";
import { buildTower } from "../build";
import { rotundaDefaults, type TowerLod, type TowerSettings } from "../controls";

/** Star Map Rotunda is a descriptive label, not a claim of canonical naming.
 * @param lod - Current detail. @param edits - Optional geometric overrides.
 * @param origin - Optional Levels socket. @returns One independent chamber. */
export function buildStarMapRotunda(
  lod: TowerLod = 0,
  edits: Partial<TowerSettings> = {},
  origin?: Socket,
) {
  return buildTower(rotundaDefaults, lod, edits, origin);
}
