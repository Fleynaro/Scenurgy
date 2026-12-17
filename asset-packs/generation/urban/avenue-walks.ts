import type { Context, Surface } from "../contracts";
import type { District, Run, SurveyInput } from "./district";
import { corners, distance, heading, interpolate, offset, relative } from "./metric";
import { regionalAsphalt } from "./street-finish";
import type { StreetLink } from "./types";

function ordinary(c: Context) {
  return (
    regionalAsphalt(c) &&
    c.urbanDetail !== 0 &&
    (c.urbanRelief ?? 0) === 0 &&
    c.walkLeftDemand === undefined &&
    c.walkRightDemand === undefined
  );
}

/** @param c - Resolved frontage, not the context at the road centre.
 * @param d - Density retained by the whole admitted city.
 * @returns One relative pedestrian draw; employment frontage retains access
 * but is not assumed to be another dense residential or mixed main street. */
function demand(c: Context, d: District) {
  const use =
    c.landUse === "mixed"
      ? 0.16
      : c.landUse === "residential"
        ? 0.08
        : c.landUse === "industrial" || c.landUse === "service"
          ? -0.15
          : 0;
  return (
    0.62 * (c.density ?? d.density) + 0.24 * (c.centrality ?? 0.36) + 0.14 * (c.cost ?? 0.5) + use
  );
}

/** @param input - Common signed map context and land guards.
 * @param surface - Native wet setback and level-ground survey.
 * @param d - Complete city polygon and its intrinsic pole, not page coordinates.
 * @param run - Already admitted full four- or six-lane inferred boulevard block.
 * @returns A signed two-bank sidewalk allocation, or the unchanged default.
 * Total footway remains 4 m: lane widths, shoulders and right-of-way do not
 * grow or shrink. The native signed socket moves the carriageway within that
 * envelope by at most 0.60 m. Rail/deck cross-sections stay authoritative.
 */
export function avenueWalks(
  input: SurveyInput,
  surface: Surface,
  d: District,
  run: Run,
): StreetLink["walks"] {
  const read = input.contextAt,
    { a, b, width } = run;
  if (
    !read ||
    (width !== 18 && width !== 24) ||
    run.hard ||
    run.socket ||
    run.overRiver ||
    run.transitOnly ||
    run.use
  )
    return;
  const length = distance(a, b),
    yaw = heading(a, b),
    mid = interpolate(a, b, 0.5);
  const reach = 0.5 * width + 10;
  // Do not infer demand from a disputed bank, protected wedge, wet bank
  // or raised approach. Sample the full original signed block, even when
  // observer clipping or a later terminal tap cuts it into smaller spans.
  if (!ordinary(read(mid)) || input.protectedLand?.(corners(mid, yaw, 2 * reach, length))) return;
  const differences: number[] = [];
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const at = interpolate(a, b, t),
      left = offset(at, yaw, -reach, 0),
      right = offset(at, yaw, reach, 0);
    const l = read(left),
      r = read(right);
    if (
      !ordinary(read(at)) ||
      !ordinary(l) ||
      !ordinary(r) ||
      d.fringe.gap(left) > 0 ||
      d.fringe.gap(right) > 0 ||
      surface.wetDistance(at) <= reach + 9 ||
      [at, left, right].some((p) => Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 0.002)
    )
      return;
    differences.push(demand(l, d) - demand(r, d));
  }
  // With consistently unlike occupied frontages, put more curb space on
  // that bank. A single corner cannot change the whole street section.
  if (differences.every((delta) => delta >= 0.18)) return [2.6, 1.4];
  if (differences.every((delta) => delta <= -0.18)) return [1.4, 2.6];
  // In the absence of a consistent stronger competing bank, a diagonal
  // offset well outside the city pole is biased toward the core blocks.
  // This is the same signed datum over several blocks, not a random bank
  // switch. A central artery or a divided demand retains equal walks.
  const inside = relative(mid, yaw, d.center).x;
  if (
    Math.abs(inside) < 0.39 * d.radius ||
    differences.some((delta) => (inside < 0 ? delta : -delta) < -0.08)
  )
    return;
  return inside < 0 ? [2.4, 1.6] : [1.6, 2.4];
}
