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

type Quad = readonly [XZ, XZ, XZ, XZ];
type Clearance = (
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
  return !(apart(a, b) || apart(b, a));
}

/** @param plots - Existing grid, civic plots and quiet planted reservations.
 * @param fronts - Signed road projection after trim and junction solving.
 * @param input - Owner survey. @param surface - Local grade and water.
 * @param clear - Same legal and physical clearance as a grid frontage.
 * @returns Modest side-street plots in triangular spaces left by a
 * redirected lane, never a substitute for the lost road's full row. */
export function waysides(
  plots: readonly Parcel[],
  fronts: ReadonlyMap<RoadPiece, District>,
  input: PageInput,
  surface: Surface,
  clear: Clearance,
): Parcel[] {
  const nearby = spatialIndex(plots.map((p) => ({ bounds: p.bounds, value: p })));
  const demand = expand(input.bounds, 32);
  const choices: Parcel[] = [];
  for (const [piece, d] of fronts) {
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
    if (length < 23) continue;
    // Sweep in driveway-size steps rather than cutting the span into
    // equal homes. A side street crossing a triangle may have only one
    // place deep enough for a front door and a legal route to it.
    const pitch = 5.5;
    const spacing = 19;
    const count = 1 + Math.floor((length - spacing) / pitch);
    for (let k = 0; k < count; k++)
      for (const face of [-1, 1]) {
        const station = offset(piece.at, piece.yaw, 0, (k + 0.5 - count / 2) * pitch);
        const yaw = piece.yaw + (face * Math.PI) / 2,
          kerb = section.width / 2;
        const front = offset(station, yaw, 0, -kerb);
        const context = input.contextAt(front);
        const density = context.density ?? d.density;
        const urbanity = surface.urbanityAt?.(front) ?? 1;
        if (
          density < 0.32 ||
          density > 0.53 ||
          urbanity < 0.7 ||
          context.era === "medieval" ||
          !pointInPolygon(front, d.zone.points)
        )
          continue;
        const id = address(d.zone.id, "wayside", piece.id, face, k);
        if (dice(input.map.seed, id + ":occupied") > Math.min(0.94, density * 1.84) * urbanity)
          continue;
        const verge = 4.1,
          kerbReach = 0.4,
          apron = verge + kerbReach;
        // Every diagonal fits within 32 m. The opposite observer's existing
        // survey halo can see all prior deeds that might touch the new one.
        for (const [width, depth] of [
          [18, 21],
          [16, 21],
          [14, 20],
        ] as const) {
          const full = depth + apron;
          const center = offset(front, yaw, 0, -full / 2);
          const loop = corners(center, yaw, width, full),
            bounds = boundsOf(loop);
          if (!touches(bounds, demand)) continue;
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
            centerScore: Math.max(0, 1 - distance(front, d.center) / d.radius),
            urbanity,
            density,
            bounds,
            village: false,
            court: false,
            exposed: false,
            ...(bench && { bench }),
          };
          if (nearby(expand(bounds, 0.2)).some((other) => conflict(lot, other))) continue;
          choices.push(lot);
          break;
        }
      }
  }
  // A local priority instead of a greedy frontier: page order cannot move
  // a gate along the same diagonal or change the other side of a corner.
  return choices.filter(
    (p) =>
      !choices.some(
        (o) => o.id < p.id && touches(expand(p.bounds, 0.2), o.bounds) && conflict(p, o),
      ),
  );
}
