/** The drawing is in metres at the standard 1.6 km length. The origin lies
 * halfway between the prow and the three primary nozzle lips. The transom
 * is 60 m inboard of those lips, leaving a recess for the entire drive bank.
 */
export const stern = -740,
  nose = 800;
/** @param z - Longitudinal position. @returns Half-width at the outer flange.
 * The 910 m stern tapers to a 10 m flat cap, preserving a finite bow trench.
 */
export const beam = (z: number) => 5 + (450 * (nose - z)) / (nose - stern);
/** @param x - Lateral coordinate. @param z - Distance forward from midships.
 * @returns Upper skin height. Reflect across Y for the underside.
 * A rise of 62 m/km fore-to-aft and a transverse fall of 205 m/km reproduce
 * the shallow diamond in the stern photo. The 15 m tip keeps a deep belt.
 */
export const skin = (x: number, z: number) => 15 + (nose - z) * 0.062 - Math.abs(x) * 0.205;

/** Both mouths interrupt the actual underside. The smaller forward bay
 * leaves a solid 70 m web between it and the main illuminated opening.
 */
export const hangar = { aft: -48, fore: 235, half: 74, ceiling: 20 } as const;
export const shuttle = { aft: 305, fore: 421, half: 31, ceiling: -8 } as const;
/** @param open - Percentage of the full 148 m opening.
 * @returns Inboard edge measured from the centreline. The outer 5 m of
 * each leaf stays in its guide even at full travel, so no zero-area faces.
 */
export const doorEdge = (open: number) => (hangar.half * open) / 100;
