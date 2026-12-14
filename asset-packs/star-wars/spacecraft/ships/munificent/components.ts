import type { AddPart, Feature } from "./features";
import type { MunificentParameters } from "./parameters";
import { bridgeParts } from "./bridge";
import { driveParts } from "./drives";
import { finParts } from "./fins";
import { hullParts } from "./hull";
import { shellParts } from "./shell";
import { waistParts } from "./waist";
import { wingParts } from "./wings";

/**
 * @param p - Complete dimensions and appearance.
 * @returns Only components present on this design. The order is topological
 * within each drawing, so a child can use the parent datum immediately.
 * Optional insignia disappear from both the roster and the geometry.
 */
export function components(p: MunificentParameters): Feature[] {
  const items: Feature[] = [];
  const add: AddPart = (id, type, centre, paints, lastLOD = 2) =>
    items.push({ id, type, centre, paints, lastLOD });
  hullParts(add);
  shellParts(add, p);
  wingParts(add, p);
  driveParts(add);
  finParts(add, p);
  waistParts(add);
  bridgeParts(add);
  return items;
}
