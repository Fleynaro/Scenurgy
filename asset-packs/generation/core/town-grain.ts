import type { Context } from "../contracts";
import { dice } from "./geometry";

/** A whole inferred city's street grain, not an override on its land-use
 * map. The same district planner surveys every form and still owns all
 * clearance, waterways, frontage and signed graph constraints. */
export type TownGrain = "market" | "estate" | "linear";

/** @param key - Signed area from the macro land sampler, not a user label.
 * @param context - World policy. Deliberately do not infer one style for an
 * entire manually drawn or mixed city from a context patch on one of its corners. */
export function townGrain(seed: number, key: string, context: Context | undefined): TownGrain | undefined {
  if (context?.region !== "russia" ||
      (context.era !== undefined && context.era !== "modern") ||
      context.density === 0 ||
      !/^~auto:-?\d+:-?\d+:region$/.test(key)) return;
  const u = dice(seed, key + ":russian-town-grain");
  return u < 1 / 3 ? "market" : u < 2 / 3 ? "estate" : "linear";
}
