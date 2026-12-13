import type { SitePlacement } from "../model";
import { promenadeFrame, type PromenadeFrame } from "./promenade";
import type { FrontageZone, StreetPlot } from "./contracts";
import type { FrontSpan } from "./wall-read";

/** @param f - Authored rising or falling tangent.
 * @param p - One physically approved frontage, including its measured inset.
 * @param walls - Private readings in the stock's native frame.
 * @param pitch - Metres per station.
 * @returns The near and far piers along the street, not its nominal pad.
 * Subtract signed station coordinates before scaling; station zero is half
 * a tangent step after the entry transition. Stock local +X follows or
 * opposes the tangent depending on the actual +Z doorway normal. */
export function projected(
  f: PromenadeFrame,
  p: StreetPlot,
  walls: WeakMap<SitePlacement, FrontSpan>,
  pitch: number,
) {
  const pair = walls.get(p.item);
  const normal = p.frontNormal;
  if (!pair || !normal) return;
  const slope = f.rise / f.run;
  const cross = Math.sign(normal[f.cross]);
  const tangent = (f.axis === 0 ? 1 : -1) * cross;
  const x = pitch * (p.item.at[f.axis] - f.first - 2);
  const z = pitch * (p.item.at[f.cross] - f.start) + (cross * (p.advanceMm ?? 0)) / 1000;
  const scale = Math.hypot(1, slope);
  const middle = (x + slope * z) / scale - (pitch * scale) / 2;
  return {
    low: middle + tangent * pair[tangent > 0 ? 0 : 1],
    high: middle + tangent * pair[tangent > 0 ? 1 : 0],
    width: pair[1] - pair[0],
  };
}

type Range = { readonly low: number; readonly high: number };

/** @param runs - Detached intervals on one particular side, in metres.
 * @param tangent - Complete unbroken straight length including the
 * unoccupied strip from each turn to the nearest masonry pier.
 * @returns Both union length and largest complementary interval. Even two legal owners may project onto
 * the same stretch of wall. Never count overlap, a second LOD, an entrance
 * flare or a clipped page copy as additional street occupation. */
function union(runs: Range[], tangent: number) {
  let end = 0,
    gap = 0,
    length = 0;
  runs.sort((a, b) => a.low - b.low || a.high - b.high);
  for (const { low, high } of runs) {
    gap = Math.max(gap, low - end);
    length += Math.max(0, high - Math.max(low, end));
    end = Math.max(end, high);
  }
  return { length, gap: Math.max(gap, tangent - end) };
}

/** @param effective - Common street demands after disjoint-or-identical
 * approval. All services co-located in this box share the same obligation.
 * @param pitch - The installed metric survey. @returns One local judge
 * per attempt, or no extra work on the historical path. A fresh reader
 * reconstructs both the judge and its measurements from authoritative input. */
export function wallDemand(effective: readonly FrontageZone[], pitch: number) {
  // A share and a gap may be declared by different members of one
  // common district. Collapse the physical scope once; neither role
  // may silently turn a different street into an extra witness.
  const required = effective.filter((z) => z.wallShare !== undefined || z.maxWallGap !== undefined);
  if (!required.length) return;
  const bounds = (zone: FrontageZone) => [...zone.min, ...zone.end].join(":");
  const ordered = new Map(required.map((z) => [bounds(z), z]));
  const scopes = [...ordered].map(([key, zone]) => {
    const group = required.filter((z) => bounds(z) === key);
    const maxGap = group.find((z) => z.maxWallGap !== undefined)?.maxWallGap;
    const share = group.find((z) => z.wallShare !== undefined)?.wallShare ?? 0;
    const f = promenadeFrame(zone.promenade, true);
    if (!f || zone.walkWidth === undefined) throw Error("Incomplete measured street");
    const roles = new Set(
      effective
        .filter(
          (q) =>
            q.min[0] === zone.min[0] &&
            q.min[1] === zone.min[1] &&
            q.end[0] === zone.end[0] &&
            q.end[1] === zone.end[1],
        )
        .map((q) => q.id),
    );
    const slope = f.rise / f.run;
    const tangent = pitch * (f.last - f.first - 5) * Math.hypot(1, slope);
    // The full strip at *each* end owns one terminal hub, one axial
    // return and one half-slope taper. No author-painted park, wet cell,
    // blocked frontage, breathing room or unfilled end reduces the bill.
    const whole = tangent + 2 * pitch * (2 + Math.hypot(1, slope / 2));
    return { f, roles, tangent, minimum: share * whole, maxGap };
  });
  return {
    // Native wall credit is restricted to the constant-heading span.
    impossible: scopes.some((s) => s.minimum > s.tangent),
    fits(plots: readonly StreetPlot[], readings: WeakMap<SitePlacement, FrontSpan>) {
      for (const { f, roles, tangent, minimum, maxGap } of scopes) {
        const minus: Range[] = [],
          plus: Range[] = [];
        for (const p of plots) {
          if (!roles.has(p.zone)) continue;
          const span = projected(f, p, readings, pitch);
          if (!span) return false;
          // The registered rigid compact body is observed before clipping.
          // Trim one millimetre at each end, far above Float32 rounding
          // on +/- 40 m page-local coordinates. Never add a tolerance to
          // reach the requested fraction. Returns do not earn wall credit.
          const low = Math.max(0, span.low + 0.001),
            high = Math.min(tangent, span.high - 0.001);
          if (!(low < high)) return false;
          (p.item.at[f.cross] > p.front[f.cross] ? plus : minus).push({ low, high });
        }
        for (const side of [minus, plus]) {
          if (!side.length) return false;
          const observed = union(side, tangent);
          if (observed.length < minimum || (maxGap !== undefined && observed.gap > maxGap))
            return false;
        }
      }
      return true;
    },
    // At most sixteen disjoint scopes and 128 signed premises. Charge
    // whole passes even where an early mismatch short-circuits the read.
    work: (owners: number) =>
      owners * (scopes.length + 3 + Math.ceil(Math.log2(Math.max(1, owners)))),
  };
}
