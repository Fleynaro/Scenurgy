import { surfaceCellMetres } from "@scenurgy/contracts";

/** Leftmost cell of either two-cell window in the bounded reference terrain. */
export type TerrainWindowX = -1 | 0;

// Each window is centred on an interior cell boundary: [-1, 0] → 0 m,
// [0, 1] → 64 m. An eight-metre band on either side of their midpoint
// avoids replacing resources each time a camera jitters around 32 m.
const midpoint = surfaceCellMetres / 2;
const margin = surfaceCellMetres / 8;

/**
 * Keep the camera target on the segment connecting the two supported window
 * centres. This only projects a camera position, never authorizes generation.
 * @param x - Target X in metres in the reference terrain's local frame.
 * @returns A finite canonical X in [0, 64], with no negative zero.
 */
export function clampTerrainFocus(x: number): number {
  if (!Number.isFinite(x)) throw new RangeError("Terrain focus must be finite");
  return Math.max(0, Math.min(x, surfaceCellMetres));
}

/**
 * Select a bounded two-cell window without allocating or scanning the world.
 * Feed back the last *requested* window, not the last completed worker job:
 * worker completion order must never change the camera's demand.
 * @param x - Desired frame-local camera target X, in metres.
 * @param previous - Leftmost cell of the previous request, initially -1.
 * @returns Desired leftmost cell. Equality at a threshold triggers a switch.
 */
export function terrainWindowAt(x: number, previous: TerrainWindowX): TerrainWindowX {
  if (![0, -1].includes(previous)) throw new RangeError("Unknown terrain window");
  const focus = clampTerrainFocus(x);
  if (focus >= midpoint + margin) return 0;
  if (focus <= midpoint - margin) return -1;
  return previous;
}
