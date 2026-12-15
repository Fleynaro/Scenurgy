import type { Context, PageInput, Surface } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import type { District } from "./district";
import type { Parcel } from "./frontage";
import { openUse } from "./garden";
import { address, corners, distance, offset, relative } from "./metric";
import type { Slot } from "./pockets";
import type { RoadPiece } from "./types";
import { conflict, type FrontageClearance } from "./wayside";

const forms = [[17, 30], [16, 28], [14, 24]] as const;
const pathWidth = 2.15;

function residential(context: Context, density: number) {
  return context.region === "russia" &&
    (context.era === undefined || context.era === "modern") &&
    (context.density ?? density) >= 0.54 &&
    (context.urbanDetail ?? 1) >= 0.38 &&
    (context.industry ?? 0) < 0.45;
}

/** One walkable pocket may occupy the unused pavement beside a signed
 * feeder lease. A house is evidence of a surveyed access, not permission
 * to plant inside its boundary or erase an earlier public destination. */
export function estateGardens(
  occupied: readonly Parcel[],
  fronts: ReadonlyMap<RoadPiece, District>,
  feeders: ReadonlySet<RoadPiece>,
  input: PageInput,
  surface: Surface,
  clear: FrontageClearance,
): Parcel[] {
  if (!feeders.size) return [];
  const demand = expand(input.bounds, 32);
  const claims = spatialIndex(occupied.map((lot) => ({ bounds: lot.bounds, value: lot })));
  const choices: Parcel[] = [];
  const hosts = new Map<string, Parcel[]>();
  for (const lot of occupied) {
    if (!lot.estateFeeder || lot.bench || lot.green || lot.bank || openUse(lot, input.map.seed)) continue;
    const siblings = hosts.get(lot.corridor) ?? [];
    siblings.push(lot);
    hosts.set(lot.corridor, siblings);
  }
  for (const piece of feeders) {
    const district = fronts.get(piece), section = piece.route.links[0];
    const [a, b] = piece.route.nodes;
    const homes = hosts.get(piece.id);
    // 'estateFeeder' is only added to a lease with both dry sidewalks,
    // one flat native track, no turnouts and no deck. The 5.4 m end zone
    // still belongs to the actual junction and cannot be a park entrance.
    if (!district || !section || !a || !b || !homes?.length) continue;
    const halfLength = distance(a, b) / 2, kerb = section.width / 2;
    // Pick exactly one bank and walking direction from the whole district
    // frame, not from the lots currently visible to this page. No retry on
    // the opposite bank if a surveyed deed, shelter or slope refuses it.
    const inner = relative(piece.at, piece.yaw, district.center);
    const bank = inner.x < 0 ? 1 : -1;
    const host = homes.find((p) => p.block === bank);
    if (!host) continue;
    const axis = Math.abs(inner.z) >= 3
      ? Math.sign(inner.z) : dice(input.map.seed, piece.id + ":garden side") < 0.5 ? -1 : 1;
    const side = -bank * axis;
    for (const [width, depth] of forms) {
      const tangent = side * (host.width / 2 + width / 2 + 0.65);
      if (Math.abs(tangent) + width / 2 + 5.4 > halfLength) continue;
      const station = offset(piece.at, host.yaw, tangent, 0);
      const lip = offset(station, host.yaw, 0, -kerb);
      const at = offset(lip, host.yaw, 0, -depth / 2);
      const loop = corners(at, host.yaw, width, depth);
      const bounds = boundsOf(loop);
      const context = input.contextAt(at);
      if (input.protectedLand?.(loop) || [lip, at, ...loop].some((p) =>
        !pointInPolygon(p, district.zone.points) ||
        !residential(input.contextAt(p), host.density) ||
        (surface.urbanReliefAt?.(p) ?? 0) > 0 ||
        (surface.urbanityAt?.(p) ?? 1) < 0.82
      )) continue;
      const radius = Math.hypot(width, depth) / 2;
      if (surface.wetDistance(at) < radius + 14 ||
          (surface.seaDistance?.(at) ?? Infinity) < radius + 37) continue;
      // The mouth and its entire width touch the actual exterior kerb.
      // Only its own aligned street can use this clearance exemption.
      const span = width / 2 + 0.4;
      const q = [
        offset(station, host.yaw, span, 0),
        offset(station, host.yaw, -span, 0),
        offset(station, host.yaw, -span, -kerb - depth - 0.6),
        offset(station, host.yaw, span, -kerb - depth - 0.6),
      ] as const;
      if (!clear(district, q, loop, bounds, section.width)) continue;
      const lot: Parcel = {
        ...host, at, bounds, context, width, depth,
        id: address(host.source, "estate-garden", piece.id, host.block, side),
        estateGarden: true,
        verge: 0, kerbReach: 0, pavingWidth: width, court: true,
      };
      if (claims(expand(bounds, 0.2)).some((other) => conflict(lot, other))) continue;
      choices.push(lot);
      break; // The largest legal envelope, never retry according to LOD.
    }
  }
  // Overlapping rights must resolve the same way from both sides of a page.
  return choices.filter((a) => touches(a.bounds, demand) && !choices.some((b) => b.id < a.id &&
    touches(expand(a.bounds, 0.2), b.bounds) && conflict(a, b)));
}

/** @param lot - A signed sidewalk-to-park easement on never-leased ground.
 * @param seed - Same address across pages, seasons and LOD.
 * @param rise - Native finished street paving datum above soil (metres).
 * @returns One clear walk and a joined seat bay, with deliberately unequal
 * planting envelopes separate from the walking surface. */
export function estateGardenStock(lot: Parcel, seed: number, rise: number): Slot[] {
  const mark = (tag: string) => dice(seed, lot.id + ":" + tag);
  const detail = lot.context.urbanDetail ?? 1;
  const deep = (mark("open side") < 0.5 ? -1 : 1);
  const axis = -deep * 1.02;
  const entries: Slot[] = [];
  function take(tag: string, x: number, z: number, width: number, depth: number,
    options: Slot["options"], step = 0, turn = 0) {
    entries.push({ id: lot.id + ":" + tag, at: offset(lot.at, lot.yaw, x, z),
      width, depth, options, step, turn, streetside: "square" });
  }
  function paving(tag: string, x: number, z: number, width: number, depth: number) {
    take(tag, x, z, width, depth, [{ classId: "public-paving",
      params: { width, depth, rise, side: 1, skew: 0 } }]);
  }
  const reach = lot.depth - 2.1;
  paving("footpath", axis, 1.05, pathWidth, reach);
  const far = -lot.depth / 2 + 2.1;
  // The bench aligns with the walk, seated access from the side. The 2.1 m
  // turnout has a complete butt joint but its legs never enter the route.
  const restW = 2.05, restDepth = 4.25, restZ = far + restDepth / 2 + 0.3;
  const restX = axis - deep * (pathWidth + restW) / 2;
  paving("seat-landing", restX, restZ, restW, restDepth);
  take("seat", restX - deep * 0.44, restZ - 0.33, 1.08, 2.75,
    [{ classId: "bench", params: { gap: 0, shell: "wood", armEnds: false, places: 4, armStep: 0 } }],
    rise, deep * Math.PI / 2);
  const widthOn = (side: number) => lot.width / 2 - side * axis - pathWidth / 2 - 0.35;
  const broad = mark("dominant crown") > 0.39;
  // Two soil banks already flank the path; only the
  // wider beds can place their more delicate companion on the other
  // side. Use the unobstructed street half, away from the rear rest bay
  // and understory. The path, open centre and seat stay exactly put.
  const opposite = widthOn(-deep);
  for (const [i, previousZ] of [far + 4.25, Math.min(lot.depth / 2 - 4.3, 3.2)].entries()) {
    const spreads = (i === 0) === broad;
    const split = !spreads && opposite >= 5.45;
    const side = split ? -deep : deep;
    const band = widthOn(side);
    const z = split ? lot.depth * 0.23 + (mark("companion depth") - 0.5) * 1.3 : previousZ;
    const x = axis + side * (pathWidth / 2 + 0.18 + band / 2);
    const habitable = Math.floor((band - 0.9) * 3.4) / 10;
    const radius = Math.min(spreads ? 2.8 : 2.1, habitable);
    if (radius < 1.2) continue;
    const jitter = (mark("offset " + String(i)) - 0.5) * 0.28;
    const shape = {
      // Same two trunk families, same anatomy and season channels.
      // A longer fan fills more of the existing low-detail boughs
      // without replacing them or increasing the number of cards.
      height: spreads ? 10.5 : 12.2, radius, depth: spreads ? 0.88 : 0.71,
      crownBase: spreads ? 0.37 : 0.48, peak: spreads ? 0.48 : 0.59,
      leader: spreads ? 0.5 : 0.92, upper: spreads ? 0.51 : 0.74,
      trunkRadius: spreads ? 0.29 : 0.19, tiers: spreads ? 6 : 7,
      barkBands: spreads ? 0.08 : 0.72, pendant: spreads ? 0.15 : 0.31,
      bark: spreads ? 0x6b6558 : 0xb8b7a5, foliage: spreads ? 0x537135 : 0x6e8037,
      needle: 0, pinnate: 0, rootCount: 0, rootExposure: 0, lean: 0, windsweep: 0,
      whorl: 2, forks: 3, leafDensity: 0.86, irregularity: 0.46, cluster: 0.48, leafSize: 0.78,
    };
    take("tree." + String(i), x + jitter, z, band - 0.3, 7.1, [
      { classId: "tree", params: { ...shape, cluster: spreads ? 0.76 : 0.57 } },
      // The placement resolver tests the leaves, not just the scalar
      // radius. Keep a physically conservative native fallback at the
      // exact same stem if any one representation breaches the bed.
      { classId: "tree", params: shape },
    ]);
  }
  // An occasional lower natural screen at the walk's far end forms the
  // third layer. It stays behind the seat and off the grade crossing.
  if (detail >= 0.67)
    take("edge-understorey", axis - deep * 2.78, far + 7.3, 2.05, 2.8,
      [{ classId: "shrub", params: { height: 0.88, radius: 0.73, flowers: 0.01 } }]);
  return entries;
}
