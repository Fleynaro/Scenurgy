import { regionalOffer, regionalSkyline } from "../resolver/regional";
import type { PageInput, ResolveRequest, Surface, XZ } from "../contracts";
import { corners, distance, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";
import { planUtilities } from "./utilities";
import { roadY } from "./district";
import type { Parcel } from "./frontage";
import type { RoadPiece } from "./types";
import type { streets } from "./network";
import { allocate } from "./projection";

const allowance = 5.6;
export type CourtGate = {
  /** Side relative to the retained facade; a return occupies the opposite side. */
  side: -1 | 1;
  road: string;
  cut: { station: number; side: -1 | 1 };
};

/** @param pieces - Realised pieces, not the earlier street demand.
 * @param heritage - Roads that must preserve their period finish.
 * @param station - Surveyed centreline station. @param yaw - Face of the house.
 * @param width - Both walks plus carriageway.
 * @param maxWidth - Lower for a vehicle kerb cut; pedestrian-only access
 * can use a wider retained footway without taking any of its carriageway.
 * @returns A retained level street suitable for measuring the mouth.
 * This station test does not certify the receiving bank. An actual kerb cut
 * must independently check that side's projected sidewalk, not its opposite.
 * Never use a junction, ramp, tram, medieval lane or cut crossing. */
export function servicedBy(
  pieces: readonly RoadPiece[], heritage: ReadonlySet<string>, station: XZ, yaw: number, width: number,
  maxWidth = 11,
) {
  if (width < 8.8 || width > maxWidth) return;
  return pieces.find((p) => {
    const { route, at } = p, l = route.links[0];
    if (p.classId !== "road" || route.links.length !== 1 || !l || l.width !== width ||
      l.crossing || l.bend || l.deck || l.use || l.transitOnly || route.tram?.length ||
      heritage.has(p.id) || Math.abs(Math.cos(p.yaw - yaw)) > 0.00001) return false;
    const a = route.nodes[l.from], b = route.nodes[l.to];
    if (!a || !b || a.y || b.y || Math.abs(at.y - roadY) > 0.00001 ||
      Math.abs(a.x) > 0.00001 || Math.abs(b.x) > 0.00001) return false;
    const q = relative(at, p.yaw, station);
    return Math.abs(q.x) < 0.00001 && q.z > a.z && q.z < b.z;
  });
}

/** @param lot - Admitted ground along one real local street.
 * @param input - Effective district and actual street context.
 * @param at - Anchor of the residential programme behind the cut.
 * @param lane - Centre of the independently leased drive.
 * @param mouth - Surveyed point on the correct retained sidewalk.
 * @param side - Hand of the S-curve, distinct from the road's own bank.
 * @returns One cut at the signed longitudinal station, or no lease.
 * A side wing and an inward three-house block require identical clearance
 * from poles, intersections, page seams and a missing public sidewalk. */
export function residentialGate(
  lot: Parcel, input: PageInput, at: XZ, lane: XZ, mouth: XZ, side: -1 | 1,
): CourtGate | undefined {
  const road = lot.driveFront;
  if (!road) return;
  const q = relative(road.at, road.yaw, mouth);
  const section = road.route.links[0], a = road.route.nodes[0], b = road.route.nodes[1];
  if (!a || !b || !section || Math.abs(Math.abs(q.x) - section.width / 2) > 0.0001 ||
    // The 32 m observer halo must include the entire decision on
    // the road owner's page even when the drive itself is next door.
    Math.abs(q.z) > 27 || Math.min(q.z - a.z, b.z - q.z) < 6) return;
  // Signed sidewalk profiles may keep only one bank. The elevation of
  // the internal table is valid only at an actual receiving footway;
  // a missing or too narrow bank must not register a fake kerb ramp.
  const bank = q.x < 0 ? -1 : 1;
  const streetContextAt = input.streetContextAt ?? input.contextAt;
  const walking = allocate(section, streetContextAt(road.at));
  const receiving = bank < 0 ? walking.walkLeft : walking.walkRight;
  if ((receiving ?? 0) < 1.4) return;
  const posts = planUtilities(road, input.map.seed, streetContextAt);
  if (posts?.posts.some((p) => distance(p, q) < 3.1)) return;
  for (const p of [at, lane, mouth, road.at]) {
    const c = input.contextAt(p);
    if (c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
        (c.urbanDetail ?? 1) <= 0 || (c.density ?? lot.density) < 0.58 ||
        (c.industry ?? 0) >= 0.45) return;
  }
  return {
    side, road: road.id, cut: { station: q.z - a.z, side: bank },
  };
}

/** @param lot - Entire registered plot. @param option - Admitted housing campaign.
 * @param request - Shared uncut inventory request; do not re-roll the corner.
 * @param input - Effective masks and service pole survey.
 * @param rise - Certified sidewalk landing elevation above ground.
 * @returns A narrower real wing plus a disjoint full-depth service slot.
 * Limit each block side to one opening. Service and pedestrian landings
 * are paid for in whole bays, never by shrinking an existing building mesh. */
export function courtyardAccess(
  lot: Parcel, option: Kind, request: ResolveRequest, input: PageInput, rise: number,
) {
  const road = lot.driveFront;
  if (!road || option.providerId !== regionalOffer("masonry-block").providerId ||
      lot.width < 25 || lot.depth < 23 || lot.station + 1 !== lot.count ||
      lot.context.region !== "russia" || lot.density < 0.58 ||
      (lot.context.urbanDetail ?? 1) <= 0 || lot.context.era === "medieval") return;
  const line = regionalSkyline(request);
  if (!line || !line.wingSide || Number(line.wingDepth ?? 0) < 5.9) return;
  const side = line.wingSide === 1 ? -1 : 1;
  const apron = lot.verge + lot.kerbReach, length = lot.depth + apron;
  const width = lot.width - allowance;
  const shift = side * (lot.pavingWidth - allowance) / 2;
  const lane = offset(lot.at, lot.yaw, shift, apron / 2);
  const mouth = offset(lane, lot.yaw, 0, length / 2);
  const at = offset(lot.at, lot.yaw, -side * allowance / 2, 0);
  const gate = residentialGate(lot, input, at, lane, mouth, side);
  if (!gate) return;
  // A narrower side parcel still closes the corners. Resetting width
  // alone could silently change an automatic return to a straight slab.
  const modules = Math.min(10, Math.floor((width - 3) / 3.05));
  if (modules < 5) return;
  const flankBays = modules >= 9 ? 3 : modules >= 7 ? 2 : 1;
  const pavilionBays = modules - (2 * flankBays + 1);
  const bayWidth = Math.min(3.9, Math.floor((width - 3) * 20 / modules) / 20);
  const wingBays = Math.min(5, Math.floor((lot.depth - 16) / bayWidth));
  if (wingBays < 2) return;
  const params = { ...option.params, corner: side > 0 ? "left" : "right", flankBays,
    pavilionBays, bayWidth, wingBays, depth: 10.5, stackOffset: 1 };
  if (!regionalSkyline({ ...request, maxWidth: width, params })) return;
  const adjusted: Parcel = { ...lot, at, width, pavingWidth: lot.pavingWidth - allowance, courtAccess: gate };
  const drive: Slot = {
    id: lot.id + ":service-drive", gate, at: lane, width: allowance, depth: length,
    options: [{ classId: "public-paving",
      params: { layout: "service-drive", side, width: allowance, depth: length, rise, apron } }],
  };
  return { adjusted, drive, option: { ...option, params } };
}

/** @param home - Occupied, cut-back frontage which owns the missing strip.
 * @param next - Contiguous full-pitch neighbour; only its public apron is used.
 * @param exit - Existing tapered footway at the opposite end of that apron.
 * @param loop - New strip within the home station, already checked for fit.
 * @param input - Same land restrictions as infill. @param surface - Native grade.
 * @param plan - Retained road pieces, not the sketch or width of a nearby hub.
 * @returns True if BOTH tips of the existing return touch the same real walk.
 * A missing bank, utility pole or trimmed end invalidates the entire extension.
 */
export function reachesSidewalk(
  home: Parcel, next: Parcel, exit: Slot, loop: readonly XZ[],
  input: PageInput, surface: Surface, plan: Pick<ReturnType<typeof streets>, "pieces" | "heritage">,
): boolean {
  const local = (p: XZ) => {
    const c = input.contextAt(p);
    return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
      (c.density ?? home.density) > 0.53 && (c.industry ?? 0) < 0.45 &&
      (surface.urbanReliefAt?.(p) ?? 0) === 0;
  };
  if (!loop.every(local) || input.protectedLand?.(loop)) return false;
  for (const lot of [home, next]) {
    const pad = offset(lot.at, lot.yaw, 0, lot.verge / 2);
    if (lot.exposed || lot.urbanity < 0.75 || lot.density <= 0.53 ||
        !local(lot.at) || !local(pad) ||
        input.protectedLand?.(corners(pad, lot.yaw, lot.pavingWidth, lot.depth + lot.verge))) return false;
  }
  const { side, skew } = exit.options[0]?.params ?? {};
  if ((side !== 1 && side !== -1) || typeof skew !== "number" || !local(exit.at)) return false;
  // The slot stores the maximum width, not the length on its centreline.
  // Its two far tips use opposite ends of the shear in the paving builder.
  const tip = (s: number) => offset(exit.at, next.yaw,
    side * (exit.width / 2 - Math.max(0, -s * skew)), s * exit.depth / 2);
  const a = tip(-1), b = tip(1);
  if (!local(a) || !local(b)) return false;
  const read = input.streetContextAt ?? input.contextAt;
  return plan.pieces.some((piece) => {
    const { at, route, yaw } = piece;
    const link = route.links[0];
    if (piece.classId !== "road" || route.links.length !== 1 || !link ||
        link.use || link.transitOnly || link.deck || link.bend || link.crossing ||
        route.tram?.length || route.turnHeads?.length || plan.heritage.has(piece.id) ||
        Math.abs(at.y - roadY) > 1e-5) return false;
    const from = route.nodes[link.from], to = route.nodes[link.to];
    if (!from || !to || from.x || to.x || from.y || to.y) return false;
    const p = relative(at, yaw, a), q = relative(at, yaw, b);
    if (Math.abs(p.x - q.x) > 1e-5 || Math.abs(Math.abs(p.x) - link.width / 2) > 1e-5) return false;
    const low = Math.min(p.z, q.z), high = Math.max(p.z, q.z);
    if (low < from.z + 0.2 || high > to.z - 0.2) return false;
    const bank = allocate(link, read(at));
    if (((p.x < 0 ? bank.walkLeft : bank.walkRight) ?? 0) < 1.4) return false;
    return !planUtilities(piece, input.map.seed, read)?.posts.some(post =>
      post.x * p.x > 0 && post.z >= low - 0.5 && post.z <= high + 0.5);
  });
}
