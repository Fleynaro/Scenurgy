import { LAND_USES, type Context, type PageInput, type XZ } from "../contracts";
import { boundsOf } from "../core/geometry";
import { touches } from "../core/spatial";
import type { SoftDistrict } from "./soft-district";
import { distance, interpolate } from "./metric";

/** Regional banking only breaks a genuine four-way tie. It never grants a
 * street, apartment, driveway or development right; downstream checks still
 * own every parcel. Inferred housing may align blocks, never grant land use.
 * @param input - Immutable signed owner, including the editor's exact zone survey.
 * @param corners - Southwest, southeast, northeast and northwest street hubs.
 * @param widths - Surviving south, east, north and west ground corridors in metres.
 * @param inheritedDensity - Local town default when no finer intensity is painted.
 * @param townCentre - Stable anchor for the entire settlement, not the current page.
 * @param bias - The existing optional unpainted district survey for this exact block.
 * @returns True for south/north frontage, false for east/west, or no preference. */
export function blockFace(
  input: PageInput,
  corners: readonly [XZ, XZ, XZ, XZ],
  widths: readonly [number, number, number, number],
  inheritedDensity: number,
  townCentre: XZ,
  bias?: SoftDistrict,
): boolean | undefined {
  const inferred = input.softDistricts && (bias === "core" || bias === "panel");
  if ((!inferred && !input.landUseCovers) || Math.min(...widths) < (inferred ? 6.4 : 8)) return;
  const [a, b, c, e] = corners;
  const centre = interpolate(interpolate(a, c, 0.5), interpolate(b, e, 0.5), 0.5);
  const mid = input.contextAt(centre);
  // Where no district was painted, the *existing* neighbourhood survey can
  // guide both rows of homes without promoting its hint to a zoning override.
  const unpainted = mid.landUse === undefined && inferred;
  const use = mid.landUse ?? (unpainted ? (bias === "core" ? "mixed" : "residential") : undefined);
  const suitable = (context: Context) =>
    context.region === "russia" &&
    (context.era ?? "modern") === "modern" &&
    (context.density ?? inheritedDensity) >= 0.6 &&
    (context.urbanDetail ?? 1) > 0 &&
    (context.scifi ?? 0) <= 0.65 &&
    (context.industry ?? 0) < 0.45;
  if ((use !== "residential" && use !== "mixed") || !suitable(mid)) return;
  const [s, east, n, west] = widths;
  // Wider roads attract mixed-use fronts; estate entrances prefer a quieter
  // public approach. Compare both roads in a pair, not just the widest one.
  // Similar widths instead leave mixed-use fronts on the longer city block
  // edge, and residential fronts on the shorter, more intimate face.
  const contrast = s + n - east - west;
  const along = distance(a, b) + distance(e, c),
    across = distance(a, e) + distance(b, c);
  // Most four-way blocks have one collector and one local street on EACH
  // axis. On a near-square block, trade favours the axis leading toward
  // the town centre; residential approach courts sit crosswise to it.
  // Leave diagonal/balanced blocks and the centre itself to the original
  // seeded planner rather than forcing identical compass-facing plots.
  const reach = distance(townCentre, centre);
  const radial = (p: XZ, q: XZ) =>
    Math.abs((q.x - p.x) * (townCentre.x - centre.x) + (q.z - p.z) * (townCentre.z - centre.z)) /
    Math.max(1, distance(p, q) * reach);
  const direction = radial(a, b) + radial(e, c) - radial(a, e) - radial(b, c);
  const preference =
    Math.abs(contrast) >= (unpainted ? 2 : 1.4)
      ? contrast
      : Math.abs(along - across) > (unpainted ? 0.2 : 0.08) * Math.min(along, across)
        ? along - across
        : !unpainted && reach >= 0.35 * Math.min(along, across) && Math.abs(direction) > 0.43
          ? direction
          : 0;
  if (
    !preference ||
    !corners.every((p) => suitable(input.contextAt(p))) ||
    input.protectedLand?.(corners) ||
    (unpainted
      ? corners.some((p) => input.contextAt(p).landUse !== undefined) ||
        input.landUseOverlap?.(corners, LAND_USES)
      : !input.landUseCovers?.(corners, [use]))
  )
    return;
  // A tiny authored foreign-style or sparse enclave could fall between every
  // sampled hub. Fail closed even at a nearby ambiguous boundary, rather
  // than changing the housing orientation on the author's contrasting patch.
  const box = boundsOf(corners);
  if (
    input.map.features.some(
      (f) =>
        f.kind === "area" &&
        f.context &&
        !suitable({ ...mid, ...f.context }) &&
        touches(box, boundsOf(f.points)),
    )
  )
    return;
  return use === "mixed" ? preference > 0 : preference < 0;
}
