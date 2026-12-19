import type { Context, PageInput, XZ } from "../contracts";
import { owner } from "../core";
import { servicedBy, type CourtGate } from "./court-access";
import type { Parcel } from "./frontage";
import type { GarageSurvey } from "./garage-court";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";
import { allocate } from "./projection";
import { planUtilities } from "./utilities";

export type FuelSurvey = GarageSurvey & { lots?: readonly Parcel[] };
const modern = (c: Context) => c.region === "russia" &&
  (c.era === undefined || c.era === "modern") && (c.urbanDetail ?? 1) > 0;

/** @param lot - An already allocated automatic filling station.
 * @param site - Entire original programme, including its separate apron.
 * @param survey - Same retained road and land as the native owner.
 * @returns The same station with a single signed mouth, or unchanged
 * stock. This is proof for ordinary straight roads, not a policy about
 * what traffic may do on an embedded tram course. Do not erase a
 * facility or improvise a driveway through a neighboring reservation. */
export function fuelAccess(lot: Parcel, input: PageInput, site: Slot[], survey: FuelSurvey) {
  const { at, depth, width, roadWidth, yaw, id } = lot;
  const stock = site[0], offer = stock?.options[0];
  const apron = site.find(s => s.id === id + ":paving");
  const table = apron?.options[0]?.params;
  if (stock?.id !== id || offer?.classId !== "filling-station" ||
      // The legacy table length is an end-minus-start calculation.
      !apron || !table || table.rise !== 0.23 || Math.abs(apron.depth - 2.3) >= 1e-6 ||
      !modern(lot.context) || lot.exposed || lot.court || lot.bench || lot.bank ||
      lot.quayAccess || lot.village || lot.ribbon || lot.returns.length ||
      lot.terraceCourt || lot.parkWalk || lot.promenade || lot.recreation ||
      lot.ribbonPocket || lot.courtLink || lot.green || lot.urbanity < 0.32 ||
      lot.density <= 0.53 || depth < 22 || roadWidth < 8.8) return;
  const islands = offer.params?.islands;
  if ((islands !== 2 && islands !== 3) || offer.params?.pitch !== 6) return;
  const padWidth = (islands - 1) * 6 + 13;
  if (width < padWidth || apron.width < width || apron.width > 60) return;
  const front = depth / 2 + lot.verge + lot.kerbReach;
  const { plan, surface } = survey;
  const level = (p: XZ) => modern(input.contextAt(p)) &&
    Math.abs(surface.groundAt(p) - 5) < 0.0001 &&
    !(surface.urbanReliefAt?.(p) ?? 0) &&
    Math.abs(surface.urbanLiftAt?.(p) ?? 0) < 0.0001 && surface.waterAt(p) === undefined;
  if (!corners(at, yaw, padWidth, 22).every(level)) return;
  const page = owner(at);
  const sameOwner = (p: XZ) => {
    const b = owner(p);
    return b.x === page.x && b.z === page.z;
  };
  if (!sameOwner(apron.at)) return;

  // Each pin is the actual forward aisle datum in the current station
  // arrangement. Try the side away from the price pylon first.
  const hand = offer.params?.signRight ? -1 : 1;
  for (const x of islands === 2 ? [0] : [hand * 3, -hand * 3]) {
    const mouth = offset(at, yaw, x, front);
    const center = offset(at, yaw, x, front + roadWidth / 2);
    const road = servicedBy(plan.pieces, plan.heritage, center, yaw, roadWidth);
    if (!road || !sameOwner(road.at) || road.route.drives?.length ||
        road.route.turnHeads?.length) continue;
    const link = road.route.links[0];
    if (!link) continue;
    const a = road.route.nodes[link.from], b = road.route.nodes[link.to];
    const q = relative(road.at, road.yaw, mouth);
    if (!a || !b || Math.abs(Math.abs(q.x) - roadWidth / 2) > 0.0001 ||
        Math.abs(q.z) > 27 || Math.min(q.z - a.z, b.z - q.z) < 8) continue;
    const side: -1 | 1 = q.x < 0 ? -1 : 1;
    const contextAt = input.streetContextAt ?? input.contextAt;
    const street = contextAt(road.at);
    const section = allocate(link, street);
    const walk = side < 0 ? section.walkLeft : section.walkRight;
    if (!modern(street) || walk === undefined || walk < 1.4 ||
        planUtilities(road, input.map.seed, contextAt)?.posts.some(p =>
          Math.abs(p.x - q.x) < walk + 0.3 && Math.abs(p.z - q.z) < 3.55)) continue;
    // A projected apartment return may reserve a cut on the same owner.
    // Be conservative around its whole approach, not only its nominal hinge.
    if (survey.lots?.some(p => p.id !== id && p.driveFront?.id === road.id &&
        Math.abs(relative(road.at, road.yaw, p.at).z - q.z) < 16)) continue;
    const margin = corners(offset(at, yaw, x, (front + 10.6) / 2), yaw, 6.3, front - 10.6);
    if (![...margin, ...[-3.14, 0, 3.14].map(l => offset(mouth, yaw, l, walk * 0.55))].every(level))
      continue;
    const gate: CourtGate = { side, road: road.id, cut: { station: q.z - a.z, side } };
    return site.map(s => s !== apron ? s : {
      ...s, gate, depth: 2.3,
      options: [{ classId: "public-paving", params: { ...table, depth: 2.3, layout: "fuel-crossing", aisle: x } }],
    });
  }
  return undefined;
}
