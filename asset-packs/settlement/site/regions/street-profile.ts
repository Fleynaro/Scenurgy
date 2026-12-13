import type { SiteFrontier } from "../frontier";
import { directions } from "../lattice";
import { roadClearance, roadSection } from "../road-profile";

// The flush edge stone is a load-bearing surface, not a painted line or
// an invisible 12 cm step at the entrance. All dimensions are metres.
export const kerbWidth = 0.12;
/** @param field - Physical survey, before or after non-road grading.
 * @param x - Signed column. @param z - Signed row.
 * @returns Physical suitability only. Issuance additionally requires the
 * installed writer and verified street bounds on the exact owning port. */
export function permitsFootway(field: SiteFrontier, x: number, z: number): boolean {
  if (field.plan.style.period <= 0.39) return false;
  const pitch = field.plan.cellSize;
  if (pitch / 2 - roadSection(pitch).pathHalf - kerbWidth < 2 * roadClearance) return false;
  const hub = field.sample(x, z);
  return directions.every(([dx, dz]) => {
    const t = field.sample(x + dx, z + dz);
    return !t.road || (t.y === hub.y && !t.bridge && !t.water && t.port === hub.port);
  });
}
