import { turningRings, type TurnEnd } from "@scenurgy/routes-pack/roadway";
import type { Context, Surface, XZ } from "../contracts";
import { boundsOf, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { roadY, type SurveyInput } from "./district";
import { station, type Junction } from "./junction";
import { allocate } from "./projection";
import { cut, occupies, offset, sweep } from "./metric";
import type { RoadPiece, Sweep } from "./types";

type Probe = { readonly id: string; readonly run: Sweep };
type Claim = { readonly piece: RoadPiece; readonly end: TurnEnd; readonly run: Sweep };

const modern = (c: Context) => c.region === "russia" &&
  (c.era === "modern" || c.era === undefined) && c.urbanDetail !== 0 &&
  (c.density ?? 0.74) >= 0.27 && (c.industry ?? 0) < 0.64;

/** @param piece - Retained native section, not the underlying draft.
 * @param end - One certified terminal socket before native road tessellation.
 * @returns Exact in-world inner/outer rings and the conservative round
 * reservation. Native and horizon consume the very same dimensions. */
export function turnHeadContours(piece: RoadPiece, end: TurnEnd) {
  const l = piece.route.links[0];
  if (!l) return;
  const socket = piece.route.nodes[end === "start" ? l.from : l.to];
  if (!socket) return;
  const w = allocate(l).walkLeft ?? 0;
  const { inner, outer, centre } = turningRings(l.width / 2 - w, w);
  const at = offset(piece.at, piece.yaw, socket.x, socket.z);
  const turn = piece.yaw + (end === "start" ? Math.PI : 0);
  const project = ({ x, z }: XZ) => offset(at, turn, x, z);
  const land = outer.map(project);
  const radius = 6.2 + w + 0.1;
  const head = sweep(project(centre), project(centre), radius);
  const run = { ...head, bounds: expand(boundsOf(land), 0.1) };
  return { at, centre: project(centre), inner: inner.map(project), outer: land, run };
}

/** @returns True if either plot contains part of the other, including
 * when an authored park edge slices through two ears without a vertex inside. */
function intersects(a: readonly XZ[], b: readonly XZ[]) {
  if (a.some(p => pointInPolygon(p, b)) || b.some(p => pointInPolygon(p, a))) return true;
  for (const [i, p] of a.entries())
    for (const [j, q] of b.entries()) {
      const p0 = a[(i + a.length - 1) % a.length], q0 = b[(j + b.length - 1) % b.length];
      if (p0 && q0 && cut(p0, p, q0, q)) return true;
    }
  return false;
}

/** @param pieces - Actual admitted spans, including non-motor blockages.
 * @param sockets - Pre-page-cut node degrees. @param occupied - Ordinary
 * paved sections without terminal stock. @param input - Authored grounds.
 * @param surface - Shared terrain and hydrography. @returns Unconnected
 * residential ends on which a small turnaround is physically supportable.
 * Never confuse a 108 m clip or the edge of the observer with a terminus. */
export function turnHeadClaims(
  pieces: readonly RoadPiece[], sockets: ReadonlyMap<string, Junction>, occupied: readonly Probe[],
  input: SurveyInput, surface: Surface,
): Claim[] {
  const read = input.contextAt;
  if (!read || (input.map.context?.region !== "russia" &&
    !input.map.features.some((f) => f.context?.region === "russia"))) return [];
  const roads = spatialIndex(occupied.map((p) => ({ bounds: p.run.bounds, value: p })));
  // A mapped park/woods is not leftover building land. Only the existing
  // authored asphalt survives there; never enlarge it because the graph
  // accidentally ends at the edge of an intentional open area.
  const parks = spatialIndex(input.map.features.flatMap((f) =>
    f.kind === "area" && (f.role === "field" || f.role === "forest") && !f.id.startsWith("~auto:")
      ? [{ bounds: boundsOf(f.points), value: f.points }]
      : []));
  const claims: Claim[] = [];
  for (const piece of pieces) {
    const { route } = piece, edge = route.links[0];
    if (piece.classId !== "road" || route.links.length !== 1 || !edge || edge.deck ||
        edge.use || edge.bend || edge.transitOnly || route.tram?.length ||
        // Preserve at least 1.2 m walking clearance around the taper.
        edge.width < 9 || edge.width > 11 || !modern(read(piece.at))) continue;
    const a = route.nodes[edge.from], b = route.nodes[edge.to];
    if (!a || !b || a.x || b.x || a.y || b.y || b.z - a.z < 7 ||
        Math.abs(piece.at.y - roadY) > 0.000001) continue;
    for (const end of ["start", "end"] as const) {
      const p = end === "start" ? a : b;
      const at = offset(piece.at, piece.yaw, p.x, p.z);
      const node = sockets.get(station(at));
      if (node?.arms.length !== 1 || node.arms[0]?.run.transitOnly ||
          node.arms[0]?.run.overRiver || node.arms[0]?.run.socket || !modern(read(at)))
        continue;
      const fit = turnHeadContours(piece, end);
      if (!fit) continue;
      const { outer, centre, run } = fit;
      if ([at, centre, ...outer].some((q) => !modern(read(q)) ||
          surface.wetDistance(q) < 10 || (surface.seaDistance?.(q) ?? Infinity) < 26 ||
          Math.abs(surface.groundAt(q) - (roadY - 0.08)) > 0.025 ||
          Math.abs(surface.urbanLiftAt?.(q) ?? 0) > 0.001) ||
        input.protectedLand?.(outer) || parks(run.bounds).some((loop) => intersects(outer, loop)) ||
        input.reservations.some((r) => touches(r.bounds, run.bounds)) ||
        roads(run.bounds).some((r) => r.id !== piece.id && occupies(outer, r.run)))
        continue;
      claims.push({ piece, end, run });
    }
  }
  // Source ownership decides competing expansions; enumeration and draw
  // distance do not. Include every candidate in the existing survey halo.
  const index = spatialIndex(claims.map((s) => ({ bounds: s.run.bounds, value: s })));
  return claims.filter((s) => !index(s.run.bounds).some((p) =>
    p.piece.id < s.piece.id && touches(p.run.bounds, s.run.bounds)));
}
