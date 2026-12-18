import type { PageInput, ResolveRequest } from "../contracts";
import { dice } from "../core/geometry";
import { walkUpRetail } from "../resolver/regional";
import { servicedBy } from "./court-access";
import type { FuelSurvey } from "./fuel-access";
import type { Parcel } from "./frontage";
import { groundUse } from "./garden";
import { collectorWidth } from "./interchange";
import { corners, offset, relative } from "./metric";
import { panelCourt } from "./panel";
import type { Kind } from "./pockets";
import { allocate } from "./projection";
import { attributedSite, localProgramme } from "./regional";

const modern = (c: Parcel["context"]) =>
  c.region === "russia" && (c.era === undefined || c.era === "modern") &&
  (c.urbanDetail ?? 1) > 0 && c.landUse !== "service" && c.landUse !== "industrial" &&
  (c.industry ?? 0) < 0.45 && c.density !== 0;

/** An existing street-level retail lease may reuse two ground-floor
 * Khrushchyovka bays. Rear faces, yards, through roads without this bank's
 * walking surface and distinct plot programmes cannot buy the lease.
 * @param lot - Original address with surveyed orientation and separate doors.
 * @param input - Immutable authoring and footprint exclusion queries.
 * @param survey - Existing regional street plan, not an invented path to a road.
 * @param request - This exact house's ordinary native supplier request.
 * @param step - Common courtyard and sidewalk plate rise.
 * @returns One variant of the same building and its own public door. */
export function groceryOffer(
  lot: Parcel, input: PageInput, survey: FuelSurvey, request: ResolveRequest, step: number,
): Kind | undefined {
  const { at, yaw, depth, width, roadWidth, context } = lot;
  if (request.providerId !== "russia.khrushchyovka" || request.classId !== "apartment" ||
      request.frontage !== "retail" || !modern(context) || !lot.kerbReach ||
      roadWidth < collectorWidth || width < 18 || lot.urbanity < 0.75 ||
      lot.court || lot.exposed || lot.ribbon || lot.linkHouse || lot.bench ||
      lot.driveFront || lot.returns.length || lot.recreation) return;
  const seed = input.map.seed;
  const rank = (id: string) => dice(seed, id + ":street-grocery").toFixed(12) + ":" + id;
  // Limit repetition amongst ordinary pre-zoned retail addresses on the
  // same bank, not across the whole city. The complete signed frontage is
  // available on either page; generated corner lots tend to stay residential.
  if (survey.lots?.some(raw => {
    if (raw.id === lot.id || raw.corridor !== lot.corridor || raw.block !== lot.block ||
        Math.cos(raw.yaw - yaw) < 0.98 || raw.court || raw.exposed || raw.ribbon ||
        raw.bench || raw.driveFront || !raw.kerbReach || raw.roadWidth < collectorWidth ||
        raw.width < 18 || rank(raw.id) >= rank(lot.id)) return false;
    const other = attributedSite(raw, input);
    return modern(other.context) && localProgramme(other, seed)?.providerId === "russia.khrushchyovka" &&
      groundUse(other, "apartment", seed) === "retail";
  })) return;
  const hand = dice(seed, lot.id + ":grocery-side") > 0.5;
  for (const groundShop of hand ? ["left", "right"] as const : ["right", "left"] as const) {
    const params = { ...request.params, groundShop };
    const grocery = walkUpRetail({ ...request, params });
    if (!grocery) return;
    if (!panelCourt(lot, { ...request, params }, seed, step)) continue;
    const dock = depth / 2 + lot.verge + lot.kerbReach;
    const mouth = offset(at, yaw, grocery.door, dock);
    const road = servicedBy(survey.plan.pieces, survey.plan.heritage,
      offset(mouth, yaw, 0, roadWidth / 2), yaw, roadWidth, 30);
    const section = road?.route.links[0];
    if (!road || !section) continue;
    const [a, b] = [road.route.nodes[section.from], road.route.nodes[section.to]];
    const loc = relative(road.at, road.yaw, mouth);
    const walking = allocate(section, (input.streetContextAt ?? input.contextAt)(road.at));
    if (!a || !b || Math.abs(Math.abs(loc.x) - roadWidth / 2) > 0.0001 ||
        Math.min(loc.z - a.z, b.z - loc.z) < 2.8 ||
        (loc.x < 0 ? walking.walkLeft : walking.walkRight) < 1.4) continue;
    // The entire door-to-native-walk course must stay outside private
    // access, water or sloping shoulders. Never sample only the pivot.
    const porch = grocery.face + grocery.run;
    const ring = corners(offset(at, yaw, grocery.door, (porch + dock) / 2),
      yaw, 2.4, dock - porch);
    if (dock - porch < 2.4 || input.protectedLand?.(ring) ||
        input.landUseOverlap?.(ring, ["service", "industrial"]) ||
        [mouth, ...ring].some(p => !modern(input.contextAt(p)) ||
          survey.surface.waterAt(p) !== undefined ||
          !!survey.surface.urbanReliefAt?.(p) ||
          Math.abs(survey.surface.groundAt(p) - 5) > 0.001)) continue;
    return { classId: request.classId, providerId: request.providerId, params };
  }
  return undefined;
}
