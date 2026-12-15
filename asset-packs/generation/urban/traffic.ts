import type { StreetGrade } from "./street-lift";
import type { Context, Instance, Issue, PageInput, Values, XYZ, XZ } from "../contracts";
import { inBounds, owner } from "../core";
import { expand, pointBounds, touches } from "../core/spatial";
import { address, heading, offset } from "./metric";
import { collectorWidth } from "./interchange";
import type { RoadPiece, RouteSpec } from "./types";

type Post = {
  id: string;
  at: XYZ;
  yaw: number;
  classId: "traffic-sign" | "traffic-signal";
  params: Values;
  mirror?: true;
};
type Traffic = { route: RouteSpec; posts: Post[] };

/**
 * @param piece - Physical, trimmed intersection, not a pair of intersecting map lines.
 * @param context - Shared environment at the centre, independent of page/arm owner.
 * @param grade - Optional terrain displacement sampled at each post, not at the hub.
 * @returns A coherent set of crossings and driver-facing indications, or no
 * treatment. Opposite approaches share one phase. This is an initial state,
 * not a traffic simulation. Ramps and vertical separations are never nodes.
 */
export function directTraffic(
  piece: RoadPiece,
  context: Context,
  grade?: StreetGrade,
): Traffic | undefined {
  const { route, at, yaw } = piece;
  const { links, nodes } = route;
  if (
    piece.classId !== "junction" ||
    context.era === "medieval" ||
    links.length < 3 ||
    links.length > 4 ||
    links.some((l) => l.transitOnly || l.use || l.deck || l.bend || l.from !== 0 || l.width < 8.8)
  )
    return;
  const hub = nodes[0];
  if (!hub) return;
  const arms = links.map((l) => {
    const node = nodes[l.to];
    if (!node) throw Error("Missing junction approach");
    return { angle: heading(hub, node), distance: Math.hypot(node.x, node.z), width: l.width };
  });
  // Identify a through pair by measured bearings; do not infer direction
  // from insertion order. A skew fork is deliberately left uncontrolled.
  const opposing = arms.map((a) => arms.findIndex((b) => Math.cos(a.angle - b.angle) < -0.9));
  if (
    opposing.filter((i) => i >= 0).length !== (links.length === 4 ? 4 : 2) ||
    arms.some((a) => arms.some((b) => a !== b && Math.cos(a.angle - b.angle) > 0.57))
  )
    return;
  const largest = Math.max(...links.map((l) => l.width));
  const major = largest >= collectorWidth;
  const dense = (context.density ?? 0.7) >= 0.74;
  const signal =
    major && links.length === 4 && (dense || links.every((l) => l.width >= collectorWidth));
  const through = arms.findIndex((a, i) => (opposing[i] ?? -1) >= 0 && a.width === largest);
  if (through < 0) return;
  if (!major && !dense && links.length === 4) return;
  const posts: Post[] = [];
  const amended = links.map((link, i) => {
    const arm = arms[i];
    if (!arm) throw Error("Missing radial leg");
    const priority = i === through || opposing[i] === through;
    const angle = yaw + arm.angle;
    // Approaching traffic travels against the outward local +Z vector,
    // so its right kerb is local -X. The flange stays entirely on the
    // sidewalk and outside the painted zebra's transverse walking line.
    const pin = offset(at, angle, -arm.width / 2 + 0.18, arm.distance - 0.34);
    const symbol = major
      ? priority
        ? "priority"
        : "yield"
      : !priority && links.length === 3
        ? "yield"
        : "crosswalk";
    posts.push({
      id: address(piece.id, "indication", link.to),
      at: { ...pin, y: at.y + 0.15 + (grade?.at(pin) ?? 0) },
      yaw: angle,
      classId: signal ? "traffic-signal" : "traffic-sign",
      ...(symbol === "crosswalk" && (opposing[i] ?? -1) >= 0 && i > (opposing[i] ?? i) && { mirror: true as const }),
      params: signal ? { phase: priority ? "green" : "red", direction: "all" } : { symbol },
    });
    return { ...link, crossing: true as const };
  });
  return { posts, route: { ...route, links: amended } };
}

/** @param input - One owned rectangle, never recursively resolved neighbours.
 * @param hub - Physical source street assembly. @param traffic - Surveyed arms.
 * @param instances - Destination packet. @param issues - Failed provider evidence.
 * @param dependencies - One-hop owner references for border fixtures.
 */
export async function realizeTraffic(
  input: PageInput,
  hub: RoadPiece,
  traffic: Traffic,
  instances: Instance[],
  issues: Issue[],
  dependencies: Map<string, XZ>,
) {
  for (const post of traffic.posts) {
    const { at, id, classId, params, yaw, mirror } = post;
    const bounds = expand(pointBounds(at), 0.6);
    if (!inBounds(input.bounds, at)) {
      if (touches(input.bounds, bounds)) {
        const p = owner(at);
        dependencies.set(JSON.stringify(p), p);
      }
      continue;
    }
    if (input.crop && !touches(bounds, input.crop)) continue;
    const context = input.contextAt(hub.at);
    const result = await input.resolve({
      id,
      classId,
      params,
      streetside: "junction",
      ...(context.region === "russia" && {
        streetDistrict: hub.source,
        ...(mirror && { streetCrossingMirror: true as const }),
      }),
      context,
      seed: input.map.seed,
      lod: input.lod,
      maxWidth: 0.8,
      maxDepth: 0.7,
      ...(input.signal && { signal: input.signal }),
    });
    if (result.issue) {
      if (result.issue.code !== "unsupported" && result.issue.code !== "conflict")
        issues.push({ ...result.issue, source: hub.source });
      continue;
    }
    const a = result.asset;
    instances.push({
      id,
      source: hub.source,
      classId,
      at,
      yaw: yaw - (a.frontYaw ?? 0),
      context,
      providerId: a.providerId,
      params: a.params,
      meshes: a.meshes,
      ...(a.contact && { contact: a.contact }),
    });
  }
}
