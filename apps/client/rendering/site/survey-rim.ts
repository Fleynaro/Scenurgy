import type { ResidentFootprint } from "../atmosphere/horizon";

/** @param size - Square survey side in cells, centred about local zero.
 * @param pitch - Physical metres per cell.
 * @param background - Existing shadow-catcher half extent in metres.
 * @returns A camera-local optical rim; no geometry, occupancy or scene writes.
 * The returned descriptor is borrowed for one render and reused next frame. */
export function surveyRim(size: number, pitch: number, background: number) {
  const half = (size * pitch) / 2;
  // Keep at least an 18 m inspection bubble (or five complete stations
  // at wider pitch) clear. A very small site may have no distant rim.
  const guard = { radius: Math.max(18, 5 * pitch), strength: 0, backdrop: half / background };
  const bounds = { x: 0, z: 0, halfWidth: half, halfDepth: half, guard };
  /** @param n - Linear position in a transition interval.
   * @returns Smooth falloff with a flat derivative at each endpoint. */
  const fade = (n: number) => {
    const f = Math.min(1, Math.max(0, n));
    return 1 - f * f * (3 - 2 * f);
  };
  /** @param x - Eye easting. @param z - Eye southing.
   * @param vertical - Y component of a unit viewing direction.
   * @returns A mask only when looking along a finite survey from within it.
   * Ease out between ~13° and ~31° of pitch. When the eye reaches the
   * outer fifth, also ease out to expose the genuine authoring boundary.
   * A visit from outside must show the whole survey rather than a fog disc. */
  return (x: number, z: number, vertical: number): ResidentFootprint | undefined => {
    const distance = Math.max(Math.abs(x), Math.abs(z)) / half;
    guard.strength = fade((Math.abs(vertical) - 0.22) / 0.3) * fade((distance - 0.8) / 0.2);
    return guard.strength > 0 ? bounds : undefined;
  };
}
