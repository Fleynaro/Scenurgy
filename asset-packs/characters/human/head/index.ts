import { facePaint } from "./paint";
import type { Draft } from "../mesh";
import type { Human } from "../parameters";
import { facialHair } from "./beard";
import { eye } from "./eyes";
import { ear, nostril } from "./features";
import { Face } from "./frame";
import { hairstyle } from "./hair";
import { markings } from "./markings";
import { mouth } from "./mouth";
import { skull } from "./shell";

/**
 * @param d - Human draft with a neck part and a head joint.
 * @param p - Fully validated proportions and appearance choices.
 * Declare anatomical slots and lazy LOD emitters. All share the same
 * frame, so no detail-dependent sample decides placement or identity.
 */
export function head(d: Draft, p: Human): void {
  const f = new Face(p, d.legacyRig);
  skull(d, f);
  if (f.traits) markings(d, f, f.traits);
  facePaint(d, f);
  for (const side of [-1, 1] as const) {
    ear(d, f, side);
    nostril(d, f, side);
    eye(d, f, side);
  }
  mouth(d, f);
  hairstyle(d, f);
  facialHair(d, f);
}
