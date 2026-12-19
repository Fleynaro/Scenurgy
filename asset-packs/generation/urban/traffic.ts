import type { StreetGrade } from "./street-lift";
import type { Context, Instance, Issue, PageInput, Values, XYZ, XZ } from "../contracts";
import { inBounds, owner } from "../core";
import { expand, pointBounds, touches } from "../core/spatial";
import { address, heading, offset } from "./metric";
import { collectorWidth } from "./interchange";
import { allocate } from "./projection";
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
type Arm = { angle: number; distance: number; width: number };

/** @param route - Physical approach assembly of a single at-grade node.
 * @param context - District rules, already resolved at the whole hub's owner.
 * @param arms - Radial socket bearings, in the identical order as the links.
 * @param through - Index of the wider pair's first approach, or -1.
 * @param opposite - Indices of the measured opposing mouths, never list order.
 * @returns Existing sections for an admitted low-speed skewed T. The wider
 * carriageway remains two-way; just the short feeder receives the zebra.
 * No geometry, priority path, turn pocket, or raised island is synthesized. */
function sideStreetCrossing(
  route: RouteSpec,
  context: Context,
  arms: readonly Arm[],
  through: number,
  opposite: readonly number[],
) {
  if (
    arms.length !== 3 ||
    through < 0 ||
    (context.region !== "russia" && context.region !== "american") ||
    (context.era ?? "modern") !== "modern" ||
    (context.scifi ?? 0) > 0.65 ||
    route.tram?.length ||
    route.nodes.some((n) => n.supportY !== undefined || n.y !== route.nodes[0]?.y)
  )
    return;
  const first = arms[through];
  const second = arms[opposite[through] ?? -1];
  const minor = arms.findIndex((_, i) => i !== through && i !== opposite[through]);
  const feeder = arms[minor];
  // The narrow band targets inherited constrained city blocks. It is
  // neither a new road-admission rule nor a national design standard.
  // Check the worse of the two feeder bearings: that is the acute corner.
  if (!first || !second || !feeder ||
      Math.cos(first.angle - second.angle) > -0.99 ||
      Math.abs(first.width - second.width) > 0.6)
    return;
  const acute = Math.max(
    Math.cos(first.angle - feeder.angle),
    Math.cos(second.angle - feeder.angle),
  );
  if (acute < Math.cos(75 * Math.PI / 180) ||
      acute > Math.cos(60 * Math.PI / 180))
    return;
  const banks = route.links.map((link) => allocate(link, context));
  if (
    banks[through]?.lanes !== 4 ||
    banks[opposite[through] ?? -1]?.lanes !== 4 ||
    banks[minor]?.lanes !== 2 ||
    feeder.width >= Math.min(first.width, second.width)
  )
    return;
  return { banks, minor };
}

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
  if (hub.roundaboutRadius !== undefined) {
    // One sign on the inbound driver's right kerb; ordinary traffic priorities
    // and lights cannot coexist with the circular priority at these sockets.
    const posts = links.map((link, i): Post => {
      const a = arms[i]!, yaw = piece.yaw + a.angle;
      const pin = offset(at, yaw, -(a.width / 2 - 0.20), a.distance - 0.32);
      return {
        id: address(piece.id, "indication", link.to),
        at: { ...pin, y: at.y + 0.15 + (grade?.at(pin) ?? 0) },
        yaw,
        classId: "traffic-sign",
        params: { symbol: "yield" },
      };
    });
    return { posts, route: { ...route, pairedLandings: true,
      links: links.map(link => ({ ...link, crossing: true as const })) } };
  }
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
  // At a constrained T, cross the short feeder only where the footways
  // can serve it. Do not put two wide zebra bands across the through street.
  // Terrain-fitted hubs retain the previous treatment until they have a
  // separate signed crossing grade survey.
  const stagger = grade ? undefined : sideStreetCrossing(route, context, arms, through, opposing);
  const posts: Post[] = [];
  const amended = links.map((link, i) => {
    const arm = arms[i];
    if (!arm) throw Error("Missing radial leg");
    const priority = i === through || opposing[i] === through;
    const angle = yaw + arm.angle;
    const symbol = major
      ? priority
        ? "priority"
        : "yield"
      : !priority && links.length === 3
        ? "yield"
        : "crosswalk";
    // A one-sided local street can lead to the hub without being a
    // pedestrian crossing. Match the native lowered-kerb minimum at BOTH
    // ends. Unsurveyed approaches here are >= 8.8 m with two >= 1.4 m walks.
    const bank = stagger?.banks[i] ?? (link.walks && allocate(link, context));
    const left = bank?.walkLeft ?? 0, right = bank?.walkRight ?? 0;
    const crossing = (!stagger || i === stagger.minor) &&
      (!bank || Math.min(left, right) >= 1.25);
    // Incoming drivers travel against the outward +Z axis. Prefer their
    // right kerb (-X); the same priority/signal may use the other surveyed
    // walk, not a floating base over asphalt. Keep the 0.5 m support rule
    // and the stricter incoming-only survey at the acute corner of a skew T.
    const incoming = !bank || left >= 0.5;
    const opposite = !stagger && right >= 0.5;
    if ((incoming || opposite) && (symbol !== "crosswalk" || crossing)) {
      // Inset the base 18 cm from the outer edge, 34 cm inside the socket.
      // Moving it across the street never reverses the driver's sight line.
      const pin = offset(at, angle, (incoming ? -1 : 1) * (arm.width / 2 - 0.18), arm.distance - 0.34);
      posts.push({
        id: address(piece.id, "indication", link.to),
        at: { ...pin, y: at.y + 0.15 + (grade?.at(pin) ?? 0) },
        yaw: angle,
        classId: signal ? "traffic-signal" : "traffic-sign",
        ...(symbol === "crosswalk" && (opposing[i] ?? -1) >= 0 && i > (opposing[i] ?? i) && { mirror: true as const }),
        params: signal ? { phase: priority ? "green" : "red", direction: "all" } : { symbol },
      });
    }
    return crossing ? { ...link, crossing: true as const } : link;
  });
  const hasCrossing = amended.some((link) => link.crossing);
  if (!posts.length && !hasCrossing) return;
  return {
    posts,
    route: {
      ...route,
      links: amended,
      ...(stagger && hasCrossing && { pairedLandings: true as const }),
    },
  };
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
