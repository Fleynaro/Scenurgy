import type { Vec3 } from "@scenurgy/contracts";
/** Floor and lintel stations in reference metres. Shared by meshes and contact evidence. */
export const floor = 0.4,
  lintel = 2.94,
  aftJamb = -3.35,
  foreJamb = 1.83;
/** @param y - Height. @returns Forward offset of the raked door jamb. */
export function rake(y: number) {
  return (y - 1.67) * 0.22;
}
/** @param y - Height. @returns Half-width at the sloping side of the troop compartment. */
export function wall(y: number) {
  return 2.025 - (y - floor) * 0.246;
}
/** @param side - Outboard X sign. @param y - Height. @param z - Station at mid-height.
 * @param lift - Separation between overlapping panels. @returns Raked side coordinate.
 */
export function sidePoint(side: number, y: number, z: number, lift = 0): Vec3 {
  return [side * (wall(y) + lift), y, z + rake(y)];
}
/** @param percentage - Fraction of the doorway to uncover in percent.
 * @returns Telescoping leaves on three parallel tracks. At either limit each
 * leaf has finite width. A fully stacked set ends flush at the rear jamb.
 */
export function leaves(percentage: number) {
  const width = (foreJamb - aftJamb) / 3;
  return Array.from({ length: 3 }, (_, i) => {
    const lo = aftJamb + i * width - ((i + 1) * width * percentage) / 100;
    return { lo, hi: lo + width, offset: 0.072 + i * 0.078 };
  });
}

/** Permanent addresses for the two panel trains in the furnished drawing.
 * The rearward door never shares a transform with its faster neighbour. */
export const baySides = [-1, 1] as const;
export const flank = (side: number) => (side < 0 ? "port" : "starboard");
export const panelId = (side: number, index: number) => flank(side) + ".door" + String(index);
/** Existing prow end rings. Both the furnished drawing and its semantic
 * manifest use this frame; the historical shell keeps its original paint. */
export const chinId = (side: number) => flank(side) + ".chin";
export const chinFace = (side: number, z: number): Vec3 => [1.138 * side, 0.98, z];
export const emitterId = (side: number) => flank(side) + ".aftLens";
