import type { Context, XZ } from "../contracts";
import { fade, noise, type Knot } from "./fields";

type Soil = Pick<Knot, "road" | "field" | "fresh" | "sea" | "urban" | "settlement">;
export type EdgeForm = "cut" | "thin" | "long" | "low-brush";

/** Choose the silhouette of an already admitted outer-town tuft. Rain changes
 * the odds of long growth, not the bank elevation. A maintained shoulder has
 * priority over moisture. Inside town the separate grove, lawn, tram strip
 * and courtyard planners own the programme. This function never grants land. */
export function townEdgeGrowth(
  seed: number,
  p: XZ,
  soil: Soil,
  context: Context,
  brush: boolean,
): EdgeForm | undefined {
  const d = Math.min(soil.urban, soil.settlement);
  if (
    d < -13 ||
    d >= 90 ||
    soil.road <= 8 ||
    soil.fresh <= 6 ||
    soil.sea <= 40 ||
    soil.field <= 6 ||
    context.region !== "russia" ||
    (context.era && context.era !== "modern") ||
    context.winter ||
    context.snow ||
    context.urbanDetail === 0 ||
    context.plantCover === 0 ||
    context.density === 0 ||
    context.landUse === "industrial" ||
    context.landUse === "service" ||
    (context.industry ?? 0) >= 0.45
  )
    return;
  // Shared patch fronts cross signed pages. The small second field frays
  // their edges; neither the site id nor the source polygon defines a band.
  const patch =
    noise(seed ^ 3929, p.x + 0.26 * p.z, p.z, 42) + 0.28 * noise(seed ^ 8627, p.x, p.z, 14);
  const road = fade(soil.road - 8, 24),
    frontage = fade(d - 1, 42);
  const occupied = Math.min(
    1,
    0.3 + 0.55 * (context.density ?? 0.63) + 0.35 * (context.centrality ?? 0.25),
  );
  const care = 0.76 * road + 0.56 * frontage * occupied;
  if (care + 0.21 * patch > 0.62) return brush ? "low-brush" : "cut";
  if (brush) return;
  const moisture =
    0.5 * (context.wetness ?? 0.42) +
    0.29 * fade(soil.fresh - 6, 50) +
    0.3 * patch +
    0.16 * (1 - road);
  if (moisture > 0.49 && soil.road > 14) return "long";
  if (moisture < 0.24) return "thin";
  return undefined;
}
