import type { Context, Issue, Surface, XZ } from "../contracts";
import { boundsOf, inBounds, pointInPolygon } from "../core";
import { expand, touches } from "../core/spatial";
import type { Run, SurveyInput } from "./district";
import { localJunctionRadiusLimit, station, type Junction } from "./junction";
import { corners, crosses, distance, offset, sweep } from "./metric";
import { projectStreet, streetJunctionFootprint } from "./projection";
import { regionalAsphalt } from "./street-finish";
import type { RoadPiece } from "./types";

const turn = Math.PI * 2;
// Keep the native 1.25 m corner margin and the existing 4.1 m exterior
// margin. The difference is 2.85 m of actual local asphalt at every socket.
const cornerMargin = 1.25;
const mouthMargin = 4.1;

/** @param n - Original unequal signed arms. @returns The least common
 * setback for the original full widths, before any construction margins.
 * At radius R two adjacent outer corners use atan(a/R) + atan(b/R) of their
 * included angle. Solving equality gives R = (q + √(q²+4ab))/2, q=(a+b)/tan(δ).
 * Treat a wider angle as 90° for the conservative same bound and leave the
 * native minimum convergence angle, verifiers and fallback diagnostics intact. */
function pairRoom(n: Junction) {
  const arms = [...n.arms].sort((a, b) => a.angle - b.angle);
  let largest = 0;
  for (const [i, a] of arms.entries()) {
    const b = arms[(i + 1) % arms.length];
    if (!b) return undefined;
    const angle = b.angle - a.angle + (i === arms.length - 1 ? turn : 0);
    if (angle < 3 * Math.PI / 180) return undefined;
    const x = a.run.radius, y = b.run.radius;
    const q = angle >= Math.PI / 2 ? 0 : (x + y) / Math.tan(angle);
    largest = Math.max(largest, (q + Math.hypot(q, 2 * Math.sqrt(x * y))) / 2);
  }
  return largest;
}

/** @param c - Resolved ambient axes. @returns This narrowly surveyed stock
 * supports flat dry modern streets. Leave relief, ruts and explicitly
 * entered sidewalk demands to their existing section policies. */
function eligible(c: Context) {
  return regionalAsphalt(c) && (c.urbanRelief ?? 0) === 0 &&
    !c.roadWear && !c.wetness && c.walkLeftDemand === undefined && c.walkRightDemand === undefined;
}

/** @param loop - Actual native apron sector in signed world metres.
 * @param r - Unchanged separate road corridor. @returns Whether it
 * consumes any part of the sector. Cap the road ribbon conservatively so
 * near-collinear approaches cannot just share two centre lines on paper. */
function overlaps(loop: readonly XZ[], r: Run) {
  if (pointInPolygon(r.a, loop) || pointInPolygon(r.b, loop)) return true;
  return loop.some((p, i) => {
    const q = loop[(i + 1) % loop.length];
    return !!q && crosses(sweep(p, q, 0.05), r);
  });
}

/** @param input - Signed immutable road/land authoring.
 * @param surface - Actual hydraulic and grading context.
 * @param nodes - Original per-junction clearances.
 * @param roads - Unchanged incident and separate courses.
 * @param isRail - Existing service/viaduct membership, never altered here.
 * @param pieceFor - Original owning transform and section adapter.
 * @param issues - Source-attributed bounded refusal records.
 * @returns Nothing; commit only reductions certified against the original
 * graph in both directions. Two neighbouring optional recoveries cannot
 * rely on each other happening in a particular observer's order. */
export function fitAcuteAprons(
  input: SurveyInput,
  surface: Surface,
  nodes: ReadonlyMap<string, Junction>,
  roads: readonly Run[],
  isRail: (run: Run) => boolean,
  pieceFor: (node: Junction) => RoadPiece,
  issues: Issue[],
): void {
  if (!input.contextAt) return;
  const contextAt = input.contextAt;
  const drawn = new Set(input.map.features.flatMap(f =>
    f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:") ? [f.id] : []));
  if (drawn.size < 2) return;
  const accepted: { node: Junction; radius: number; nativeSetback: number }[] = [];
  for (const node of nodes.values()) {
    if (node.radius < localJunctionRadiusLimit || node.arms.length < 3 || node.arms.length > 4)
      continue;
    const incident = new Set(node.arms.map(a => a.run));
    const wide = Math.max(...node.arms.map(a => a.run.width));
    if (wide < 18 || incident.size !== node.arms.length ||
        node.arms.some(({ run }) => !run.hard || !drawn.has(run.source) || run.overRiver ||
          run.use || run.transitOnly || run.walks || isRail(run))) continue;
    const c = contextAt(node.p);
    if (!eligible(c)) continue;
    const base = pairRoom(node);
    // The pair-angle law protects the complete mouths, but it does not
    // prove the inset sidewalk faces. A single extra two-footway reserve
    // may fit those faces without repeatedly searching an entire sector.
    const options = base === undefined ? [] : [base, base + 4];
    let installed = false;
    for (const cut of options) {
      const radius = cut + mouthMargin, nativeSetback = cut + cornerMargin;
      if (radius >= localJunctionRadiusLimit) continue;
      if (node.arms.some(({ toward }) => {
        const other = nodes.get(station(toward));
        return distance(node.p, toward) - radius - (other?.radius ?? 0) < 2.025;
      })) continue;
      const reach = Math.hypot(radius, wide * 0.5) + 2;
      if (surface.wetDistance(node.p) <= reach) continue;
      const bounds = expand({ min: node.p, max: node.p }, reach);
      if (input.reservations.some(r => touches(r.bounds, bounds)) ||
          input.protectedLand?.(corners(node.p, 0, 2 * reach, 2 * reach))) continue;
      const candidate = pieceFor({ ...node, radius, nativeSetback });
      if (candidate.route.nodes.some(p => !eligible(contextAt(offset(candidate.at,candidate.yaw,p.x,p.z)))))
        continue;
      try {
        const sectors = streetJunctionFootprint(candidate.route, c).map(triangle => {
          const points = triangle.map(([x, , z]) => offset(candidate.at,candidate.yaw,x,z));
          return { points, bounds: expand(boundsOf(points), 0.05) };
        });
        if (!sectors.length || roads.some(r => !incident.has(r) && touches(r.bounds,bounds) &&
          sectors.some(s => touches(s.bounds,r.bounds) && overlaps(s.points,r)))) continue;
        // Exact native projection also checks the raised sidewalk corner,
        // tyre ports and packed triangles; fitting the envelope alone does
        // not authorize a thinner outer lane or a folded landing.
        projectStreet(candidate.route, c, 0);
        projectStreet(candidate.route, c, 1);
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        continue;
      }
      accepted.push({ node, radius, nativeSetback });
      installed = true;
      break;
    }
    if (!installed && inBounds(input.bounds,node.p)) {
      issues.push({
        code: "unsupported",
        bounds: expand({ min: node.p, max: node.p }, localJunctionRadiusLimit),
        source: node.arms[0]?.run.source ?? "street junction",
        message: "Acute authored road approaches cannot fit a continuous junction in the local clearance; separate the junction or widen its included angle.",
      });
    }
  }
  for (const { node, radius, nativeSetback } of accepted) Object.assign(node,{radius,nativeSetback});
}
