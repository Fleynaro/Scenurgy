import type { Cell } from "../model";
import { roadRise, roadSection } from "../road-profile";
import type { FrontierPort } from "../frontier";
import type { BlockStreets, FrontageZone, RegionContext } from "./contracts";
import { sameLead, validPublicLead, type PublicLead } from "./public-lead";
import { permitted } from "./avenue-reading";
import { fitsRim, commonRims } from "./urban-rim";

function sameBox(a: FrontageZone, b: FrontageZone) {
  return (
    a.min[0] === b.min[0] && a.min[1] === b.min[1] && a.end[0] === b.end[0] && a.end[1] === b.end[1]
  );
}

/** @param link - Two axial, already bounded station centres.
 * @returns The canonical transverse chart, independent of which
 * district declared the edge first or which way its command points. */
export function linkChart(link: PublicLead) {
  const axis = link[0][0] === link[1][0] ? 1 : 0;
  const cross = axis === 0 ? 1 : 0;
  const [a, b] = link[0][axis] < link[1][axis] ? link : ([link[1], link[0]] as const);
  const distance = b[axis] - a[axis];
  const point = (i: number, d = 0): Cell =>
    axis === 0 ? [a[0] + i, a[1] + d] : [a[0] + d, a[1] + i];
  return { axis, cross, distance, point } as const;
}

/** @param zones - Original commands, not a merged bounding box.
 * @returns One strip for each bilateral pair, an empty list for old
 * commands and undefined on malformed, ambiguous or one-sided consent.
 * A label or a co-located service does not transfer any land rights. */
export function crossLinks(zones: readonly FrontageZone[]) {
  const requests = zones.filter((z) => z.crossLink !== undefined);
  if (requests.some((z) => !validPublicLead(z.crossLink))) return;
  const links = [];
  const seen = new Set<FrontageZone>();
  for (const first of requests) {
    if (seen.has(first)) continue;
    const link = first.crossLink;
    if (!link) return;
    const pair = requests.filter((z) => sameLead(z.crossLink, link));
    const other = pair.find((z) => z !== first);
    if (pair.length !== 2 || !other) return;
    const chart = linkChart(link);
    const { axis, cross, point, distance } = chart;
    const [left, right] = first.min[axis] < other.min[axis] ? [first, other] : [other, first];
    // No uncommissioned strip between the two half-open grants. Test the
    // entire three-station width here, then resurvey each point and rim.
    if (left.end[axis] !== right.min[axis]) return;
    for (const zone of [left, right]) {
      const group = zones.filter((z) => sameBox(z, zone));
      const endpoint = point(zone === left ? 0 : distance);
      const lead = group.find((z) => z.publicLead)?.publicLead;
      if (
        group.filter((z) => z.crossLink !== undefined).length !== 1 ||
        !group.some((z) => z.promenade) ||
        !group.some((z) => z.walkWidth !== undefined) ||
        !validPublicLead(lead) ||
        lead.some((p) => p[axis] !== endpoint[axis]) ||
        endpoint[axis] < zone.min[axis] ||
        endpoint[axis] >= zone.end[axis] ||
        endpoint[cross] - 1 < zone.min[cross] ||
        endpoint[cross] + 1 >= zone.end[cross] ||
        endpoint[cross] < Math.min(lead[0][cross], lead[1][cross]) + 5 ||
        endpoint[cross] > Math.max(lead[0][cross], lead[1][cross]) - 5
      )
        return;
    }
    seen.add(first);
    seen.add(other);
    links.push({ left, right, link, chart });
  }
  return links;
}

type Pavement = Pick<FrontierPort, "id" | "y">;

/** @param context - The independently recovered original terrain.
 * @param zones - Still separate scoped grants.
 * @param routes - Already checked adjoining public approaches.
 * @param map - Private candidate map, discarded wholesale on refusal.
 * @param limit - Same aggregate road-station account as the block solver.
 * @returns True iff every required transverse is supported at both mouths
 * and at every intervening station. No bridge or new terrain authority.
 * Only the interior samples belong to the link. The existing public axes
 * keep their heights, identities, longitudinal tangents and grade. */
export function traceCrossLinks(
  context: RegionContext,
  zones: readonly FrontageZone[],
  routes: readonly BlockStreets[],
  map: { readonly streets: Map<string, Pavement>; readonly clearance: Set<string> },
  limit: number,
) {
  // An outline or walk obligation may be authored on any co-located
  // service, not necessarily the service that grants this centre line.
  const pairs = crossLinks(commonRims(zones));
  if (!pairs) return false;
  const { field } = context;
  const pitch = field.plan.cellSize;
  const run = pitch - 2 * roadSection(pitch).pathHalf;
  const maxRise = Math.min(roadRise(pitch, false, false), run * 0.05);
  const maxCut = Math.min(3, pitch * 0.8);
  for (const { left, right, chart, link } of pairs) {
    const { axis, distance, point } = chart;
    const members = routes.filter((r) => sameLead(r.crossLink, link));
    if (members.length !== 2) return false;
    const mouth = (at: number, side: FrontageZone) => {
      const tip = point(at);
      const road = field.sample(...tip);
      const member = members.find((r) => r.port === road.port);
      const domain = zones.find((z) => z.id === member?.zone);
      const port = field.ports.find((p) => p.id === road.port);
      return domain &&
        sameBox(domain, side) &&
        port?.kind === "road" &&
        !port.out[axis] &&
        port.y === road.y
        ? port
        : undefined;
    };
    const a = mouth(0, left),
      b = mouth(distance, right);
    if (
      !a ||
      !b ||
      a.id === b.id ||
      a.out[chart.cross] !== b.out[chart.cross] ||
      map.streets.size + distance - 1 > limit ||
      Math.abs(a.y - b.y) > maxRise * (distance - 2)
    )
      return false;
    // The first and final half-arms are flat at their own mouth. Every
    // intermediate half-arm uses the ordinary peer-rim interpolation.
    const y = (i: number) =>
      i <= 1 ? a.y : i >= distance - 1 ? b.y : a.y + ((b.y - a.y) * (i - 1)) / (distance - 2);
    for (let i = 0; i <= distance; i++) {
      const endpoint = i === 0 ? a : i === distance ? b : undefined;
      for (let d = -1; d <= 1; d++) {
        const p = point(i, d);
        const domain = p[axis] < right.min[axis] ? left : right;
        if (!permitted(context, domain, ...p) || !fitsRim(domain.outline, ...p)) return false;
        const t = field.sample(...p),
          key = p.join(":");
        // Every column can be a diagonal neighbour of two additional
        // stations. Enforce the cut/fill bound against both of them too.
        if (
          t.excluded ||
          t.water ||
          t.bridge ||
          !Number.isFinite(t.y) ||
          map.streets.has(key) ||
          Math.abs(t.y - y(i - 1)) > maxCut ||
          Math.abs(t.y - y(i + 1)) > maxCut
        )
          return false;
        if (endpoint) {
          if (!t.road || t.port !== endpoint.id || t.y !== endpoint.y) return false;
        } else {
          if (t.road || t.port !== undefined || (!d && map.clearance.has(key))) return false;
          if (d !== 0) map.clearance.add(key);
          else map.streets.set(key, { id: domain === left ? a.id : b.id, y: y(i) });
        }
      }
    }
  }
  return true;
}
