import type { Context, Instance, PageInput, ResolveRequest } from "../contracts";
import { dice, inBounds } from "../core/geometry";
import { panelDoors } from "../resolver/regional";
import { servicedBy } from "./court-access";
import { courtPlanting } from "./court-planting";
import type { Parcel } from "./frontage";
import type { Plot } from "./garden";
import { corners, offset, relative } from "./metric";
import type { streets } from "./network";
import { panelTiles } from "./panel";
import type { Slot } from "./pockets";
import { allocate } from "./projection";
import { planUtilities } from "./utilities";

type StreetSurvey = Pick<ReturnType<typeof streets>, "pieces" | "heritage">;
type Intent = { family: "return" | "sheltered"; axes: number; openEnd: number };

function residential(c: Context | undefined) {
  return c?.region === "russia" && (!c.era || c.era === "modern") &&
    c.landUse !== "industrial" && c.landUse !== "service" && (c.industry ?? 0) < 0.45 &&
    (c.urbanDetail ?? 1) > 0 && (c.plantCover ?? 1) > 0 && c.density !== 0 &&
    (c.snow ?? 0) < 0.65 && (c.winter ?? 0) < 0.8;
}

/** Read the accepted street and the signed staircase spurs BEFORE placing
 * anything. A wide lawn, a free driveway socket or an opposite sidewalk
 * is not evidence of a local residential footway.
 * @param lot - Occupied, ungraded residential address.
 * @param slots - Full programme (including existing service leases).
 * @param plan - Retained roads and historically protected spans.
 * @param input - Same street masks used to project the native sidewalks.
 * @returns A corner release or a sheltered run, never a new building right. */
export function entryIntent(lot: Parcel, slots: readonly Slot[], plan: StreetSurvey, input: PageInput): Intent | undefined {
  const first = slots[0];
  if (input.lod === 2 || !first || first.id !== lot.id ||
      first.options[0]?.providerId !== "russia.khrushchyovka" ||
      lot.exposed || lot.village || lot.bench || lot.court || lot.courtAccess || lot.bank || lot.ribbon ||
      !residential(lot.context) || lot.density <= 0.53 ||
      slots.some(s => s.gate || s.perpendicular || s.horizonMass)) return;

  const pad = slots.find(s => s.id === lot.id + ":paving");
  const p = pad?.options[0]?.params;
  if (!pad || p?.layout !== "slab-court" || typeof p.axes !== "number" || !(p.axes > 0) ||
      !inBounds(input.bounds, first.at) || !inBounds(input.bounds, pad.at)) return;

  const mouth = offset(pad.at, lot.yaw, 0, pad.depth / 2);
  const station = offset(mouth, lot.yaw, 0, lot.roadWidth / 2);
  const road = servicedBy(plan.pieces, plan.heritage, station, lot.yaw, lot.roadWidth);
  const link = road?.route.links[0];
  if (!road || !link) return;
  const a = road.route.nodes[link.from], b = road.route.nodes[link.to];
  const sample = input.streetContextAt ?? input.contextAt;
  const q = relative(road.at, road.yaw, mouth);
  const roadSection = allocate(link, sample(road.at));
  const bank = q.x < 0 ? roadSection.walkLeft : roadSection.walkRight;
  if (!a || !b || (bank ?? 0) < 1.4 || (roadSection.lanes ?? 0) > 2 ||
      Math.abs(Math.abs(q.x) - link.width / 2) > 0.0001 || !residential(input.contextAt(mouth))) return;

  const posts = planUtilities(road, input.map.seed, sample)?.posts;
  // Side streets and utility poles have first claim. Both edges of
  // EACH 2.40 m approach must meet the correct live sidewalk bank.
  let openEnd = 0;
  for (const x of p.centreSpur === true ? [-p.axes, 0, p.axes] : [-p.axes, p.axes]) {
    const point = offset(mouth, lot.yaw, x, 0);
    const end = relative(road.at, road.yaw, point);
    const clearance = Math.min(end.z - a.z, b.z - end.z);
    if (clearance < 1.4 || !residential(input.contextAt(point)) ||
        posts?.some(post => post.x * q.x > 0 && Math.abs(post.z - end.z) < 1.7)) return;
    if (clearance < 6) {
      if (openEnd) return; // Short link with a junction at either end.
      openEnd = Math.sign(x);
    }
  }
  return { family: openEnd ? "return" : "sheltered", axes: p.axes, openEnd };
}

/** @param intent - Job of this frontage, resolved before fitting ornaments.
 * @param lot - Owning lease, not an enlarged verge.
 * @param host - Certified dwelling and private stock request.
 * @param pad - Its actual companion slab, including the final dimensions.
 * @param slots - All local reservations, including a possible bench.
 * @param lamp - Real post installed beside a landing, if any.
 * @param input - Same optional exclusions and vegetation masks as the owner.
 * @returns One non-blocking native foliage mesh on the retained turf or nothing. */
export function entryGarden(
  intent: Intent, lot: Parcel, host: { instance: Instance; request: ResolveRequest },
  pad: Instance, slots: readonly Slot[], lamp: Instance | undefined, input: PageInput,
): Instance | undefined {
  const b = host.instance, p = pad.params;
  if (!residential(b.context) || !residential(pad.context) || !p ||
      host.request.frontage !== "private" || host.request.providerId !== b.providerId ||
      b.providerId !== "russia.khrushchyovka" || b.id !== lot.id ||
      pad.providerId !== "base.public-paving" || pad.id !== lot.id + ":paving" ||
      p.layout !== "slab-court" || p.axes !== intent.axes ||
      Math.cos(b.yaw - pad.yaw) < 1 - 1e-8) return;
  const { width, depth, apron, garden, rise } = p;
  if (typeof width !== "number" || typeof depth !== "number" || typeof apron !== "number" ||
      typeof garden !== "number" || typeof rise !== "number" ||
      Math.abs(b.at.y - pad.at.y - rise) > 0.001) return;
  const tiles = panelTiles(width, depth, apron, garden, intent.axes, undefined, p.centreSpur === true);
  const spurs = tiles?.filter(t => t.entrySpur);
  const doors = panelDoors(host.request);
  if (!tiles || !spurs || !doors || spurs.length !== doors.length || doors.length < 2) return;
  for (const e of doors) {
    const toe = relative(pad.at, pad.yaw, offset(b.at, b.yaw, ...e.approach));
    if (!spurs.some(t => Math.abs(t.x - toe.x) < 0.001 && Math.abs(t.z - t.depth / 2 - toe.z) < 0.001)) return;
  }

  const post = lamp && relative(pad.at, pad.yaw, lamp.at);
  const furniture = slots.filter(s => s.id !== b.id && s.id !== pad.id);
  const plots: Plot[] = [];
  for (const bed of tiles) {
    if (bed.use !== "grass" || !pad.meshes.some(m => m.part === bed.id && m.material === "garden-soil")) continue;
    const side = Math.sign(bed.x);
    // No tall hedge turning the corner: keep the terminal lawn open.
    // Tuck inner clumps toward the wall; keep wider street-facing bands
    // beside the quieter stair so the same three doors do not read as
    // a row of identical planted rectangular foundations.
    const outer = Math.abs(bed.x) > intent.axes;
    if (outer && side === intent.openEnd) continue;
    const behind = intent.family === "return" ? !outer : outer;
    const relief = dice(input.map.seed, lot.id + ":entry-garden:" + bed.id);
    const span = Math.min(bed.width - 0.76, (outer ? 5.1 : 6.4) + relief);
    const reach = Math.min(bed.depth - 1.08, behind ? 3.6 : 3.05);
    if (span < 3.6 || reach < 1.6) continue;
    const x = bed.x + (outer ? -side : Math.sign(relief - 0.5)) * (bed.width - span - 0.76) * 0.36;
    const z = bed.z + (behind ? -1 : 1) * (bed.depth - reach - 1.08) * 0.5;
    // Leave a walk-up seat's whole receiving side and lamp foundation
    // usable. Reject the proposed bed instead of moving an existing fixture.
    const at = offset(pad.at, pad.yaw, x, z);
    if (post && Math.abs(post.x - x) < span / 2 + 0.42 && Math.abs(post.z - z) < reach / 2 + 0.42) continue;
    if (furniture.some(s => {
      const q = relative(pad.at, pad.yaw, s.at);
      const extent = Math.hypot(s.width, s.depth) / 2 + 0.38;
      return Math.abs(q.x - x) < span / 2 + extent && Math.abs(q.z - z) < reach / 2 + extent;
    })) continue;
    const box = corners(at, pad.yaw, span, reach);
    if (input.protectedLand?.(box) || input.landUseOverlap?.(box, ["industrial", "service"]) ||
        ![at, ...box].every(pt => residential(input.contextAt(pt)))) continue;
    plots.push({ x, z, width: span, depth: reach, use: "lawn" });
  }
  if (!plots.length) return;
  const layer = courtPlanting(lot, pad, input.map.seed, input.lod, plots, undefined, "entry");
  if (!layer) return;
  return { ...layer,
    params: { ...layer.params, family: intent.family, openEnd: intent.openEnd, beds: plots.length } };
}
