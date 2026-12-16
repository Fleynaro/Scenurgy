import type { PageInput } from "../contracts";
import { pointInPolygon } from "../core";
import type { Parcel } from "./frontage";
import { garden, openUse } from "./garden";
import { distance } from "./metric";
import { attributedSite } from "./regional";

/**
 * @param site - Confirmed public layout, after applying the local district.
 * @param input - Signed plan and authoring features, not a render window.
 * @returns Whether this is an inferred Russian activity focus with two
 * known equipment envelopes. A park field or an explicit play obligation
 * keeps its programme. Separate pinned entities own their exact reservations.
 */
function active(site: Parcel, input: PageInput): boolean {
  const c = site.context;
  if (
    c.region !== "russia" || (c.era !== "modern" && c.era !== undefined) ||
    c.parkPaths !== undefined || site.density < 0.54 || (c.urbanDetail ?? 1) < 0.52 ||
    openUse(site, input.map.seed) !== "play"
  ) return false;
  const focus = garden("play", site.pavingWidth, site.depth).find((cell) => cell.use === "focus");
  if (!focus || focus.width - 0.35 < 6.4 || focus.depth - 0.35 < 5.5) return false;
  return !input.map.features.some((f) =>
    f.kind === "area" && !f.id.startsWith("~auto:") &&
    (f.role === "field" ||
      f.required?.some((need) => need.classId === "swing" || need.classId === "climbing-frame")) &&
    pointInPolygon(site.at, f.points),
  );
}

/**
 * @param a - Earlier eligible station on the same full court bank.
 * @param b - Later eligible station on that bank.
 * @returns True only for real neighbours, not gaps across a street, a
 * missing lease or a different density program. The 3 m allowance is
 * measured outside the two native paving widths.
 */
function adjacent(a: Parcel, b: Parcel): boolean {
  return b.station === a.station + 1 && a.density === b.density &&
    Math.cos(a.yaw - b.yaw) > 0.95 &&
    distance(a.at, b.at) <= (a.pavingWidth + b.pavingWidth) / 2 + 3;
}

/**
 * @param lots - Every admitted court parcel, before observer windows clip it.
 * @param first - Index of this bank's first station, which is never
 * shared across streets, building rows or user-authored regions.
 * @param input - Immutable editor map and site-local resolution.
 * @returns Writes a focus designation only, leaving the original play
 * reservation, path partition and building/terrain requests untouched.
 * Keep the first activity focus in each physically contiguous run;
 * alternating focuses never removes the last play destination.
 */
export function balanceCourtFoci(lots: Parcel[], first: number, input: PageInput): void {
  let previous: Parcel | undefined;
  let quiet = false;
  for (let i = first; i < lots.length; i++) {
    const lot = lots[i];
    if (!lot || lot.context.region !== "russia") {
      previous = undefined;
      continue;
    }
    const site = attributedSite(lot, input);
    if (!active(site, input)) {
      previous = undefined;
      continue;
    }
    quiet = previous !== undefined && adjacent(previous, site) && !quiet;
    if (quiet) lots[i] = { ...lot, quietCourtFocus: true };
    previous = site;
  }
}
