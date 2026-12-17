import type { Context, LandUse } from "../contracts";
import type { Run, SurveyInput } from "./district";
import { corners, distance, heading, interpolate, offset } from "./metric";
import type { StreetLink } from "./types";

type Walks = NonNullable<StreetLink["walks"]>;

function ordinary(c: Context) {
  return (
    c.region === "russia" &&
    (c.era ?? "modern") === "modern" &&
    (c.scifi ?? 0) <= 0.65 &&
    c.urbanDetail !== 0 &&
    !c.urbanRelief &&
    !c.parkPaths &&
    c.walkLeftDemand === undefined &&
    c.walkRightDemand === undefined
  );
}

const work = (use?: LandUse) => use === "industrial" || use === "service";

/** @param input - The complete signed land-use index, shared across owner pages.
 * @param run - Untrimmed, flat inferred local street. Never an authored road.
 * @param stock - Already accepted walks, in left/right order looking from a to b.
 * @returns Redistribute only the existing pavement where an entire residential
 * frontage faces a service/industrial frontage. The road retains its original
 * width and number of traffic lanes; a shared access lane stays shared. */
export function workyardWalks(input: SurveyInput, run: Run, stock: Walks): Walks {
  const covers = input.landUseCovers,
    read = input.contextAt;
  if (
    !covers ||
    !read ||
    !stock.some(Boolean) ||
    run.hard ||
    run.use ||
    run.overRiver ||
    run.transitOnly ||
    ![4.8, 6.4, 8.8].includes(run.width)
  )
    return stock;
  const length = distance(run.a, run.b);
  if (length < 28) return stock;
  const middle = interpolate(run.a, run.b, 0.5);
  if (!ordinary(read(middle))) return stock;
  const yaw = heading(run.a, run.b);
  // Classify cheaply at each frontage first. Then confirm a continuous strip
  // (not just one corner of a depot lot) until the two turning-mouth setbacks.
  const fronts = ([-1, 1] as const).map((sign) => {
    const at = offset(middle, yaw, sign * (run.width / 2 + 3.5), 0);
    return { at, occupation: read(at) };
  });
  const [lhs, rhs] = fronts;
  if (!lhs || !rhs || !ordinary(lhs.occupation) || !ordinary(rhs.occupation)) return stock;
  const leftHome = lhs.occupation.landUse === "residential";
  if (
    !(leftHome
      ? work(rhs.occupation.landUse)
      : rhs.occupation.landUse === "residential" && work(lhs.occupation.landUse))
  )
    return stock;
  const wide = Math.max(...stock),
    narrow = Math.min(...stock);
  // Wide streets keep a raised approach on BOTH previously paved banks.
  // Never create another sidewalk in the vehicle envelope or take away the
  // workers' only pedestrian access if both sides already had a pavement.
  const workWidth = Math.min(narrow, run.width >= 8.8 ? 1.35 : 1.05);
  const homeWidth = Math.round((wide + narrow - workWidth) * 100) / 100;
  const next: Walks = leftHome ? [homeWidth, workWidth] : [workWidth, homeWidth];
  if (next[0] === stock[0] && next[1] === stock[1]) return stock;
  for (const [index, front] of fronts.entries()) {
    const strip = corners(front.at, yaw, 6, length - 12);
    if (
      !covers(strip, (index === 0) === leftHome ? ["residential"] : ["industrial", "service"]) ||
      input.protectedLand?.(strip) ||
      !strip.every((p) => ordinary(read(p)))
    )
      return stock;
  }
  return next;
}
