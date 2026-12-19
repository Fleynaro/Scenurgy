import { shoreDoors } from "./lodging";
import type { Context, PageInput, Reservation, Surface } from "../contracts";
import { approaches, nearby } from "../terrain/access";
import { LandSurface } from "../terrain/fields";
import { expand } from "../core/spatial";
import type { streets } from "./network";
import { offset } from "./metric";
import { roadY } from "./district";
import { allocate } from "./projection";
import type { RoadPiece } from "./types";
import { regionalAsphalt } from "./street-finish";
type Edge = NonNullable<Reservation["sidewalk"]>;
/** @param pieces - Trimmed roads, never uncut drawing strokes.
 * @param surface - Same coast and additive height used for the carriageway.
 * @param contextOf - Effective owner finish for a directed asymmetric road.
 * @returns At most one shared section per eligible road. Spans of a single
 * piece retain one proof, even when the spatial broad phase uses many boxes.
 * No per-metre claims and no work for a drawing without a sea. */
export function sidewalkEdges(
  pieces: readonly RoadPiece[], surface: Surface,
  contextOf?: (piece: RoadPiece) => Context | undefined,
) {
  const result = new Map<string, Edge>();
  if (!surface.seaDistance) return result;
  for (const piece of pieces) {
    const { route, at, yaw } = piece;
    if (piece.classId !== "road" || route.links.length !== 1 || route.tram?.length) continue;
    const link = route.links[0];
    if (!link || link.deck || link.use || link.bend || link.width < 6.4) continue;
    const first = route.nodes[link.from],
      last = route.nodes[link.to];
    if (!first || !last || first.y !== last.y || Math.abs(at.y + first.y - roadY) > 1e-5) continue;
    const a = offset(at, yaw, first.x, first.z),
      b = offset(at, yaw, last.x, last.z);
    const length = Math.hypot(a.x - b.x, a.z - b.z);
    if (length < 10 || surface.seaDistance(at) > 96 + length / 2 + link.width / 2) continue;
    const section = allocate(link);
    // The asymmetric route projection preserves the surveyed outer edges;
    // only the carriageway shifts between them. The inland bank can't
    // disqualify an actual coastal sidewalk, or substitute for a missing one.
    const context = link.walks && link.walks[0] !== link.walks[1] ? contextOf?.(piece) : undefined;
    const banks = context && regionalAsphalt(context)
      ? [section.walkLeft, section.walkRight] as const : undefined;
    const width = banks ? Math.max(...banks) : Math.min(section.walkLeft, section.walkRight);
    if (width < 0.8) continue;
    // A level 150 mm Routes kerb; the site's urban relief vanishes
    // inside the coastal protection band. Refuse lifted streets rather
    // than attach a level landing to a graded sidewalk.
    if ([a, at, b].some((p) => Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 0.001)) continue;
    result.set(piece.id, {
      a,
      b,
      width,
      ...(banks && { banks }),
      radius: link.width / 2,
      y: at.y + first.y + 0.15,
    });
  }
  return result;
}

/** @param plan - The post-trim street plan, including bridge reservations.
 * @param input - Only hard prior claims, never auto-subdivided lots.
 * @param surface - The same global shoreline used by the terrain pass.
 * @returns Short-lived exclusions only for parcel admission. A pedestrian
 * way established between two public spaces must take priority over an
 * optional new private garden. It may never pre-empt a directed site.
 * Neighbours can offer lots outside their page; survey the same setback
 * in all directions before considering those lots (including the horizon).
 * Don't propagate these claims into the later terrain pass: the path
 * would otherwise reject itself. */
export function publicWay(plan: ReturnType<typeof streets>, input: PageInput, surface: Surface) {
  // Do not repeat the shore survey inland or for a context-only world.
  if (!(surface instanceof LandSurface) || !surface.landscape.marine)
    return {
      pavement: plan.paved.map(({ id, run }) => ({ id, bounds: run.bounds })),
      layout: input,
    };
  const bounds = expand(input.bounds, 40);
  const survey = { ...input, bounds };
  const land = nearby(survey, surface) ? surface : undefined;
  const streetContextAt = input.streetContextAt ?? input.contextAt;
  const edges = land && sidewalkEdges(plan.pieces, land,
    piece => plan.heritage.has(piece.id) ? undefined : streetContextAt(piece.at));
  const pavement: Reservation[] = plan.paved.map(({ id, run }) => {
    const sidewalk = edges?.get(id);
    return { id, bounds: run.bounds, ...(sidewalk && { sidewalk }) };
  });
  if (!land || !edges?.size) return { pavement, layout: input };
  const { runs } = approaches(
    { ...survey, reservations: [...input.reservations, ...pavement] },
    land,
  );
  const connected = new Set(runs.filter((r) => r.kerb).map((r) => r.frame.hub));
  if (!connected.size) return { pavement, layout: input };
  const reservations = [...input.reservations];
  for (const { frame, a, bounds: strip } of runs) {
    if (connected.has(frame.hub))
      reservations.push({
        id: JSON.stringify(["shore-easement", frame.hub, a.depth]),
        bounds: strip,
      });
  }
  return { pavement, layout: { ...input, reservations, landings: shoreDoors(runs) } };
}
