import type { Context, PageInput, Surface } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { roadY } from "./district";
import { quayAccess } from "./quay-access";
import { lowerRiverwalks } from "./lower-riverwalk";
import { riverPromenades } from "./river-promenade";
import type { Parcel } from "./frontage";
import { address, corners, distance, occupies, offset, sweep } from "./metric";
import type { streets } from "./network";
import { allocate } from "./projection";
import { conflict, type FrontageClearance } from "./wayside";

/** A street needs a residential or civic catchment, not just spare land.
 * @param c - Winning context at this ground station.
 * @param fallback - District population when density was not authored. */
function publicStreet(c: Context, fallback: number) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.density ?? fallback) >= 0.54 && (c.urbanDetail ?? 1) >= 0.38 &&
    (c.industry ?? 0) < 0.45;
}

/**
 * @param plots - All prior allocations, including parks, quays and public returns.
 * @param plan - Trimmed native street network. No implied rights on sketched lines.
 * @param input - Signed owner and local exclusions, before LOD clipping.
 * @param surface - Same datum and drainage as roads. @param clear - Ordinary plot clearance.
 * @returns Previously vacant sections of the outside sidewalk edge, in street order.
 * Each section joins the walk along its entire length, so a rejected neighbour
 * leaves neither a disconnected path nor a branch into somebody else's plot.
 */
export function promenades(
  plots: readonly Parcel[], plan: ReturnType<typeof streets>, input: PageInput,
  surface: Surface, clear: FrontageClearance,
): Parcel[] {
  if (!plan.towns.length || !surface.bearing ||
      (input.map.context?.region !== "russia" &&
       !input.map.features.some(f => f.kind === "area" && f.context?.region === "russia"))) return [];
  const previous = spatialIndex(plots.map(p => ({ bounds: p.bounds, value: p })));
  // Reject even a sliver of a different region or a deliberately quiet
  // enclave that a corner-only test could miss. Inside an authored area
  // it is still the resolved local values that decide, not its parent.
  const limits = spatialIndex(input.map.features.flatMap(f => {
    if (f.kind !== "area") return [];
    const c = f.context;
    if (!c || !["region", "era", "urbanDetail", "industry", "density"].some(k => c[k] !== undefined))
      return [];
    return f.points.map((p, i) => {
      const edge = sweep(f.points[(i + f.points.length - 1) % f.points.length] ?? p, p, 0);
      return { bounds: edge.bounds, value: edge };
    });
  }));
  // A 12 x 10 m panel fits a 15.63 m diagonal. The 16 m neighbour
  // survey includes local opponents of claimants that touch the owner.
  // Return the complete 32 m reservation halo as well for the vegetation
  // exclusion test. Infill emits only owner roots regardless of this halo.
  const survey = expand(input.bounds, 32);
  const eligible: Parcel[] = [];
  const depth = 10;
  for (const piece of plan.pieces) {
    const { route, yaw: axis, at: pivot } = piece;
    const link = route.links[0];
    if (piece.classId !== "road" || route.links.length !== 1 || !link || link.bend ||
        link.use || link.deck || link.transitOnly || route.tram?.length ||
        plan.heritage.has(piece.id)) continue;
    const a = route.nodes[link.from], b = route.nodes[link.to];
    if (!a || !b || a.x !== 0 || b.x !== 0 || Math.abs(a.z + b.z) > 1e-5 ||
        Math.abs(pivot.y + a.y - roadY) > 1e-5 || a.y !== b.y) continue;
    const native = allocate(link);
    if (Math.min(native.walkLeft ?? 0, native.walkRight ?? 0) < 1.05) continue;
    // Each junction keeps its outermost 4 m beyond the actual socket
    // for signs, sight lines and pedestrian turns, not tree pits.
    const length = distance(a, b) - 8;
    if (length < 20) continue;
    const count = Math.ceil(length / 12), width = length / count;
    const kerb = link.width / 2;
    for (const side of [-1, 1]) {
      const yaw = axis + side * Math.PI / 2;
      const choice = dice(input.map.seed, address(piece.id, side, "avenue"));
      for (let i = 0; i < count; i++) {
        const station = offset(pivot, yaw, (i + 0.5 - count / 2) * width, 0);
        const mouth = offset(station, yaw, 0, -kerb);
        const at = offset(mouth, yaw, 0, -depth / 2);
        const loop = corners(at, yaw, width, depth), bounds = boundsOf(loop);
        if (!touches(bounds, survey)) continue;
        const context = input.contextAt(at);
        const district = plan.towns.find(t => t.pitch >= 60 && pointInPolygon(at, t.zone.points));
        if (!district || !publicStreet(context, district.density)) continue;
        const density = context.density ?? district.density;
        const urbanity = surface.urbanityAt?.(at) ?? 1;
        if (choice > Math.min(1, (context.urbanDetail ?? 1) * (0.7 + density * 0.56)) ||
            urbanity < 0.75 || surface.wetDistance(at) < 54 ||
            (surface.seaDistance?.(at) ?? Infinity) < 46) continue;
        const lot: Parcel = {
          id: address(district.zone.id, "promenade", piece.id, side, i),
          source: district.zone.id, at, yaw, bounds, width, depth, context, density, urbanity,
          verge: 0, roadWidth: link.width, pavingWidth: width, kerbReach: 0, returns: [],
          station: i, count, block: side, corridor: piece.id, centerScore: 0,
          village: false, court: true, exposed: false,
        };
        if (previous(expand(bounds, 0.2)).some(other =>
          other.courtLink || other.bank || other.ribbonPocket || conflict(lot, other))) continue;
        if (input.protectedLand?.(loop) || limits(bounds).some(edge => occupies(loop, edge)) ||
            [mouth, ...loop].some(p => !pointInPolygon(p, district.zone.points) ||
              !publicStreet(input.contextAt(p), density) || (surface.urbanReliefAt?.(p) ?? 0) > 0))
          continue;
        const margin = width / 2 + 0.4, rear = -kerb - depth - 0.4;
        if (!clear(district, [
          offset(station, yaw, margin, 0), offset(station, yaw, -margin, 0),
          offset(station, yaw, -margin, rear), offset(station, yaw, margin, rear),
        ], loop, bounds, link.width)) continue;
        // A flat shoulder can terminate in the existing grade without
        // floating soil or a cliff. No synthetic fill on urban slopes.
        const bearing = surface.bearing(loop);
        if (!bearing || bearing.min < 4.999 || bearing.max > 5.001) continue;
        eligible.push(lot);
      }
    }
  }
  // Resolve opposing strips by a stable address, not greedy owner
  // order. Only consecutive courses on their own road may butt-join.
  const rivals = spatialIndex(eligible.map(p => ({ bounds: p.bounds, value: p })));
  const admitted = eligible.filter(p =>
    !rivals(expand(p.bounds, 0.2)).some(q =>
      q.id < p.id && q.corridor !== p.corridor && conflict(p, q)));
  // The high bank is subordinate to the measured street network.
  if (input.map.features.some(f => f.kind === "area" && (f.context?.riverfront ?? 0) > 0))
    admitted.push(...riverPromenades([...plots, ...admitted], plan, input, surface, survey));
  // Round off a planting bank only at a real break in the uncut row.
  // A page seam is not an open end, including a seam through a tree.
  const live = new Set(admitted.map(p => p.id));
  const runs: Parcel[] = admitted.map(p => {
    const gap = (i: number) => !live.has(address(p.source, "promenade", p.corridor, p.block, i));
    return { ...p, promenade: { start: gap(p.station - 1), end: gap(p.station + 1) } };
  });
  const avenues = runs.filter(p => p.roadWidth > 0);
  const banks = runs.filter(p => p.roadWidth === 0);
  if (!banks.length) return runs;
  const settled = quayAccess([...plots, ...avenues], banks, plan, input, surface);
  return avenues.concat(settled, lowerRiverwalks(settled, [...plots, ...avenues], plan, input, surface));
}
