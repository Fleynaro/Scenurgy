import type { Bounds, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import type { District } from "./district";
import { pavementRise } from "./forecourt";
import type { Parcel } from "./frontage";
import { houseDepth } from "./homestead";
import { address, corners, distance, offset, relative } from "./metric";
import { surveyBench } from "./terrace";
import type { RoadPiece } from "./types";
import { allocate } from "./projection";
import { roadY } from "./district";

type Quad = readonly [XZ, XZ, XZ, XZ];
export type FrontageClearance = (
  d: District,
  q: Quad,
  loop: readonly XZ[],
  bounds: Bounds,
  kerb?: number,
) => boolean;

/** @param p - Full property, including the path between threshold and sidewalk.
 * @returns Oriented rectangular legal envelope. Trapezoidal returns keep
 * their conservative reservation in the caller. */
function boundary(p: Parcel) {
  const reach = p.verge + p.kerbReach;
  return {
    at: offset(p.at, p.yaw, 0, reach / 2),
    yaw: p.yaw,
    w: Math.max(p.width, p.pavingWidth) / 2,
    d: (p.depth + reach) / 2,
  };
}
type Lot = ReturnType<typeof boundary>;

/** @param a - Reference property. @param b - Oblique neighbour.
 * @returns A separating axis in the frame of a, with a 20 cm survey
 * margin. Corner plots often have overlapping AABBs but disjoint yards. */
function apart(a: Lot, b: Lot) {
  const c = Math.abs(Math.cos(a.yaw - b.yaw)),
    s = Math.abs(Math.sin(a.yaw - b.yaw));
  const p = relative(a.at, a.yaw, b.at);
  return (
    Math.abs(p.x) > a.w + c * b.w + s * b.d + 0.2 || Math.abs(p.z) > a.d + c * b.d + s * b.w + 0.2
  );
}

/** @param p - Proposed full frontage. @param other - A nearby occupied or
 * planted lot. @returns True if the two deeds conflict. */
export function conflict(p: Parcel, other: Parcel) {
  if (other.returns.length) return true;
  const a = boundary(p),
    b = boundary(other);
  if (!(apart(a, b) || apart(b, a))) return true;
  // A diagonal site may clear both lots but cross the short public link.
  // Reserve only that strip, not all the grass in its expanded world AABB.
  const link = other.courtLink;
  if (!link?.accessOnly) return false;
  const strip = { at: link.at, yaw: other.yaw, w: link.width / 2, d: link.depth / 2 };
  return !(apart(a, strip) || apart(strip, a));
}

/** @param pieces - Native links after bridge and junction solving.
 * @param towns - Districts already participating in this survey.
 * @param input - Effective region and actual generated line owners.
 * @returns Only automatically generated through streets in urban land.
 * These can bisect several grid parcels; neither the original grid nor
 * authored market ribbons own their surviving short frontages. */
export function linkFronts(
  pieces: readonly RoadPiece[], towns: readonly District[], input: PageInput,
) {
  const result = new Map<RoadPiece, District>();
  if (input.map.context?.region !== "russia" &&
      !input.map.features.some((f) => f.context?.region === "russia")) return result;
  const lines = new Set(input.map.features.filter((f) =>
    f.kind === "line" && f.role === "road" && f.id.startsWith("~auto:")).map((f) => f.id));
  for (const piece of pieces) {
    if (piece.classId !== "road" || !lines.has(piece.source)) continue;
    const d = towns.find((town) => town.pitch >= 60 && pointInPolygon(piece.at, town.zone.points));
    if (d) result.set(piece, d);
  }
  return result;
}

/** @param plots - Existing grid, civic plots and quiet planted reservations.
 * @param fronts - Signed road projection after trim and junction solving.
 * @param input - Owner survey. @param surface - Local grade and water.
 * @param clear - Same legal and physical clearance as a grid frontage.
 * @param estateFeeders - Recovered lanes with priority over new plots.
 * @param corridors - At-grade connectors inside the existing town mask.
 * @returns Modest side-street plots in triangular spaces left by a
 * redirected lane, never a substitute for the lost road's full row. */
export function waysides(
  plots: readonly Parcel[],
  fronts: ReadonlyMap<RoadPiece, District>,
  input: PageInput,
  surface: Surface,
  clear: FrontageClearance,
  estateFeeders: ReadonlySet<RoadPiece> = new Set(),
  corridors: ReadonlyMap<RoadPiece, District> = new Map(),
): Parcel[] {
  const nearby = spatialIndex(plots.map((p) => ({ bounds: p.bounds, value: p })));
  const demand = expand(input.bounds, 32);
  // The public companion walk needs the actual earlier deeds on both
  // sides of a page seam, even when the home itself is not in the viewport.
  const estateSurvey = estateFeeders.size ? expand(input.bounds, 64) : demand;
  const choices: Parcel[] = [];
  const reclaimed = new Set<Parcel>();
  const added = new Set<Parcel>();
  for (const [piece, d] of corridors.size ? [...fronts, ...corridors] : fronts) {
    const link = corridors.has(piece);
    const estate = estateFeeders.has(piece);
    const { links, nodes, tram } = piece.route;
    const section = links[0],
      a = nodes[0],
      b = nodes[1];
    if (
      piece.classId !== "road" ||
      !section ||
      !a ||
      !b ||
      links.length !== 1 ||
      section.bend ||
      section.deck ||
      section.use ||
      tram?.length
    )
      continue;
    const length = distance(a, b);
    if (length < (estate ? 34 : 23)) continue;
    if (estate || link) {
      const row = allocate(section);
      // A compact public frontage still needs a real pavement on the
      // retained native road. Reject a bridge, lifted run, or motorway
      // course even if its old planar grid label had counted a sidewalk.
      if (Math.abs(piece.at.y + a.y - roadY) > 0.0001 ||
          Math.abs(piece.at.y + b.y - roadY) > 0.0001 ||
          Math.min(row.walkLeft ?? 0, row.walkRight ?? 0) < (link ? 0.95 : 1.05)) continue;
    }
    // Sweep in driveway-size steps rather than cutting the span into
    // equal homes. A side street crossing a triangle may have only one
    // place deep enough for a front door and a legal route to it.
    // The actual street course, not the chunk boundary, sets each
    // threshold. Leave a clear end bay before a bend or a junction.
    const bays = Math.max(1, Math.floor((length - 3) / 18.7));
    const pitch = link ? (length - 3) / bays : 5.5;
    // A recovered feeder is not a substitute for two original rows.
    // Admit at most one short centre lease on either side of its actual
    // native span, using the same exact corner/site rules below.
    const spacing = link ? pitch : estate ? 24 : 19;
    const count = link ? bays : estate ? 1 : 1 + Math.floor((length - spacing) / pitch);
    for (let k = 0; k < count; k++)
      for (const face of [-1, 1]) {
        const station = offset(piece.at, piece.yaw, 0, (k + 0.5 - count / 2) * pitch);
        const yaw = piece.yaw + (face * Math.PI) / 2,
          kerb = section.width / 2;
        const front = offset(station, yaw, 0, -kerb);
        const context = input.contextAt(front);
        const density = context.density ?? d.density;
        const urbanity = surface.urbanityAt?.(front) ?? 1;
        if (estate || link) {
          if (context.region !== "russia" ||
              (context.era !== undefined && context.era !== "modern") ||
              density < 0.54 || urbanity < 0.82 ||
              (context.urbanDetail ?? 1) <= 0 || (context.industry ?? 0) >= 0.45 ||
              !pointInPolygon(front, d.zone.points)) continue;
        } else if (
          density < 0.32 ||
          density > 0.53 ||
          urbanity < 0.7 ||
          context.era === "medieval" ||
          !pointInPolygon(front, d.zone.points)
        )
          continue;
        const core = Math.max(0, 1 - distance(front, d.center) / d.radius);
        if (link && ((context.centrality ?? core) < 0.41 || density < 0.58)) continue;
        const id = address(d.zone.id, link ? "link-house" : estate ? "estate-feeder" : "wayside", piece.id, face, k);
        if (!estate && !link && dice(input.map.seed, id + ":occupied") > Math.min(0.94, density * 1.84) * urbanity)
          continue;
        const verge = 4.1,
          kerbReach = 0.4,
          apron = verge + kerbReach;
        // Every diagonal fits within 32 m. The opposite observer's existing
        // survey halo can see all prior deeds that might touch the new one.
        const forms = link ? [[21, 18], [18, 18], [15.5, 16]] as const
          : estate ? [[22, 22], [20, 21], [17, 20]] as const
          : [[18, 21], [16, 21], [14, 20]] as const;
        for (const [width, depth] of forms) {
          if (link && width >= spacing - 0.6) continue;
          const full = depth + apron;
          const center = offset(front, yaw, 0, -full / 2);
          const loop = corners(center, yaw, width, full),
            bounds = boundsOf(loop);
          if (!touches(bounds, estate ? estateSurvey : demand)) continue;
          if ((estate || link) && (
            [...loop, center].some((p) => {
              const c = input.contextAt(p);
              return (link && ((c.centrality ?? core) < 0.41 || (c.density ?? d.density) < 0.58 ||
                (surface.urbanityAt?.(p) ?? 1) < 0.82)) ||
                !pointInPolygon(p, d.zone.points) || c.region !== "russia" ||
                (c.era !== undefined && c.era !== "modern") || (c.density ?? d.density) < 0.54 ||
                c.urbanDetail === 0 || (c.industry ?? 0) >= 0.45 || (surface.urbanReliefAt?.(p) ?? 0) > 0;
            }) || input.protectedLand?.(loop)
          )) continue;
          const radius = Math.hypot(width, full) / 2;
          if (
            surface.wetDistance(center) < radius + 11 ||
            (surface.seaDistance?.(center) ?? Infinity) < radius + 32
          )
            continue;
          const q: Quad = [
            offset(station, yaw, spacing / 2, 0),
            offset(station, yaw, -spacing / 2, 0),
            offset(station, yaw, -spacing / 2, -kerb - full - 1),
            offset(station, yaw, spacing / 2, -kerb - full - 1),
          ];
          if (!clear(d, q, loop, bounds, section.width)) continue;
          const at = offset(front, yaw, 0, -apron - depth / 2);
          const relief =
            (surface.urbanReliefAt?.(at) ?? 0) > 0 ||
            loop.some((p) => (surface.urbanReliefAt?.(p) ?? 0) > 0);
          const bench = relief
            ? surveyBench(
                surface,
                at,
                yaw,
                width,
                depth,
                apron,
                houseDepth(input.map.seed, id, depth),
                pavementRise,
              )
            : undefined;
          if (relief && !bench) continue;
          const lot: Parcel = {
            id,
            source: d.zone.id,
            context,
            at,
            yaw,
            width,
            depth,
            verge,
            kerbReach,
            roadWidth: section.width,
            // These are individual, separated rights on a diagonal.
            // Their through route is the actual road sidewalk, never
            // a second strip guessing the position of another owner.
            isolatedWalk: true,
            pavingWidth: width,
            station: k,
            count,
            corridor: piece.id,
            block: face,
            returns: [],
            centerScore: core,
            urbanity,
            density,
            bounds,
            village: false,
            court: false,
            exposed: false,
            ...(link && { linkHouse: true as const, ...(d.townGrain && { townGrain: d.townGrain }) }),
            ...(estate && { townGrain: "estate" as const, estateFeeder: true as const }),
            ...(bench && { bench }),
          };
          if (nearby(expand(bounds, 0.2)).some((other) => conflict(lot, other))) continue;
          choices.push(lot);
          if (estate) reclaimed.add(lot);
          if (link) added.add(lot);
          break;
        }
      }
  }
  // A local priority instead of a greedy frontier: page order cannot move
  // a gate along the same diagonal or change the other side of a corner.
  const rank = (p: Parcel) => added.has(p) ? 2 : Number(reclaimed.has(p));
  return choices.filter(
    (p) =>
      !choices.some(
        (o) => (rank(o) < rank(p) ||
          (rank(o) === rank(p) && o.id < p.id)) &&
          touches(expand(p.bounds, 0.2), o.bounds) && conflict(p, o),
      ),
  );
}
