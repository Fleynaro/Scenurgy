import type { Asset, PageInput, XZ } from "../contracts";
import { boundsOf, dice, owner } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { corners, distance, offset, relative } from "./metric";
import { allocate } from "./projection";
import type { Slot } from "./pockets";
import { planUtilities } from "./utilities";

const industrial = ["industrial"] as const;
const rise = 0.23;
export const workyardApproach = ":workyard:approach";

/** @param a - Physical slot or road datum. @param b - Anchor of the whole lease.
 * @returns Whether both anchors belong to one native projection owner. */
function sameOwner(a: XZ, b: XZ) {
  const one = owner(a), two = owner(b);
  return one.x === two.x && one.z === two.z;
}

/** @param lot - Existing uncut town frontage; never an unowned vacancy.
 * @param input - Effective authored categorical zones and prior hard leases.
 * @param survey - Original grade, named road pieces and neighbouring lots.
 * @returns An atomic light-industrial courtyard or no proposal. Two different
 * halls share a working service apron. Do not add an industrial district or
 * change a public road; the receiver owns just one local driveway tablet. */
export function industrialCourt(lot: Parcel, input: PageInput, survey: FuelSurvey) {
  const covers = input.landUseCovers;
  const { at, width, depth, yaw, id, pavingWidth, roadWidth } = lot;
  const { plan, surface, lots } = survey;
  const c = input.contextAt(at);
  if (!covers || !lots || c.landUse !== "industrial" || c.region !== "russia" ||
      (c.era !== undefined && c.era !== "modern") || c.density === 0 || c.urbanDetail === 0 ||
      lot.village || lot.court || lot.exposed || lot.bench || lot.ribbon || lot.bank ||
      lot.quayAccess || lot.parkWalk || lot.promenade || lot.estateGarden || lot.ribbonPocket ||
      lot.green || lot.terraceCourt || lot.recreation || lot.courtLink || lot.returns.length ||
      !lot.kerbReach || width < 36 || depth < 32 || pavingWidth < width ||
      roadWidth < 8.8 || roadWidth > 11)
    return;
  const reach = lot.verge + lot.kerbReach, front = depth / 2 + reach;
  if (reach < 3.2 || reach > 6 || depth + reach > 45) return;
  const shape = corners(offset(at, yaw, 0, reach / 2), yaw, pavingWidth, depth + reach);
  // A narrow neighbour's backyard cannot be used as the machine-court
  // safety verge. Only dedicated ground supplies the rear/side separation;
  // the public boundary in front stays at the existing street edge.
  const guard = corners(offset(at, yaw, 0, -2.5), yaw, width + 10, depth + 5);
  if (!covers(shape, industrial) || !covers(guard, industrial) ||
      input.protectedLand?.(shape) || input.protectedLand?.(guard)) return;
  const setback = boundsOf(guard);
  if (input.reservations.some(r =>
    r.id.startsWith("pin:") && touches(r.bounds, setback))) return;
  const mouth = offset(at, yaw, 0, front);
  const road = servicedBy(plan.pieces, plan.heritage, offset(mouth, yaw, 0, roadWidth / 2), yaw, roadWidth);
  if (!road || !sameOwner(road.at, at) || road.route.drives?.length ||
      road.route.turnHeads?.length) return;
  const q = relative(road.at, road.yaw, mouth);
  const link = road.route.links[0];
  if (!link) return;
  const a = road.route.nodes[link.from], b = road.route.nodes[link.to];
  if (!a || !b || Math.abs(Math.abs(q.x) - roadWidth / 2) > .0001 ||
      Math.abs(q.z) > 27 || Math.min(q.z - a.z, b.z - q.z) < 8) return;
  const side = q.x < 0 ? -1 : 1;
  const context = input.streetContextAt ?? input.contextAt;
  const section = allocate(link, context(road.at));
  const walk = side < 0 ? section.walkLeft : section.walkRight;
  if (!walk || walk < 1.4 ||
      planUtilities(road, input.map.seed, context)?.posts.some(p => distance(p, q) < 3.8))
    return;
  // A pre-existing return may claim a second drop on this same bank.
  // Do not designate a new crossing beside a house's shifted wing.
  if (lots.some(next => next.id !== id && next.driveFront?.id === road.id && (() => {
    const p = relative(road.at, road.yaw, next.at);
    return p.x * side > 0 && Math.abs(p.z - q.z) < 12;
  })())) return;
  const level = (x: number, z: number) => {
    const p = offset(at, yaw, x, z);
    return Math.abs(surface.groundAt(p) - 5) <= .001 && surface.waterAt(p) === undefined &&
      surface.wetDistance(p) > 15 && (surface.seaDistance?.(p) ?? Infinity) > 30 &&
      !(surface.urbanReliefAt?.(p) ?? 0) && Math.abs(surface.urbanLiftAt?.(p) ?? 0) <= .001;
  };
  const bearing = surface.bearing?.(shape);
  if (!bearing || Math.abs(bearing.min - 5) > .001 || Math.abs(bearing.max - 5) > .001)
    return;
  for (let x = -pavingWidth / 2; x <= pavingWidth / 2; x += 2) {
    for (let z = -depth / 2; z <= front; z += 2) if (!level(x, z)) return;
    if (!level(x, front)) return;
  }
  if ([-1.88, 0, 1.88].some(x => !level(x, front + walk))) return;

  const basis = (tag: string) => dice(input.map.seed, id + ":industrial-court:" + tag);
  const hand = basis("warehouse-side") < .5 ? -1 : 1;
  const back = -depth / 2 + .58;
  const body = Math.min(18.5, Math.floor(width - 4.7) / 2);
  const length = Math.min(21, Math.floor((depth - 13.1) * 2) / 2);
  const workLength = Math.max(18, length - (basis("workshop-depth") < .5 ? 2 : 2.5));
  const bulkLength = length - (basis("warehouse-size") < .42 ? .5 : 0);
  const head = Math.min(depth / 2 - 2.25, back + bulkLength + 9.9);
  const padWidth = width - 1.12;
  if (body < 16.35 || workLength < 15.75 || head < 7.8 ||
      Math.min(head - (back + workLength + 2), head - (back + bulkLength + .6)) < 8.4)
    return;
  const bay = (tag: "warehouse" | "workshop", x: number, bodyDepth: number): Slot => ({
    id: id + ":workyard:" + tag, at: offset(at, yaw, x, back + bodyDepth / 2 + .31),
    width: body + 1.12, depth: bodyDepth + 2.04, step: rise, horizonMass: true,
    options: [{
      classId: "industrial", providerId: "buildings.industrial", params: {
        purpose: tag, width: body, depth: bodyDepth,
        profile: "rect", floors: 1, bodies: 1, interior: false, enclosure: "closed",
        gates: 1, docks: 0, gateSystem: "sectional", gateWidth: tag === "warehouse" ? 4.6 : 3.8,
        gateHeight: tag === "warehouse" ? 4.3 : 3.6, canopy: .1, bollards: true,
        overhang: .2, abandonment: 0, panelLoss: 0,
        wallThickness: .24, roof: tag === "workshop" ? (basis("workshop-roof") < .5 ? "sawtooth" : "monitor")
          : (basis("warehouse-roof") < .58 ? "gable" : "barrel"),
      },
    }],
  });
  const x = (padWidth - body - 1.12) / 2 - .25;
  if (2 * x < body + 1.35) return;
  const warehouse = bay("warehouse", x * hand, bulkLength);
  const workshop = bay("workshop", -x * hand, workLength);
  const apron: Slot = {
    id: id + workyardApproach, at: offset(at, yaw, 0, reach / 2),
    width: pavingWidth, depth: depth + reach,
    options: [{ classId: "public-paving", params: {
      layout: "garage-row-apron", rise, width: pavingWidth, depth: depth + reach, apron: reach,
      bankFront: head, padWidth, padDepth: head - back + .28, aisle: 6.4,
    } }],
    gate: { side, road: road.id, cut: { station: q.z - a.z, side } },
  };
  return [warehouse, workshop, apron].every(slot => sameOwner(slot.at, at))
    ? [warehouse, workshop, apron] : undefined;
}

/** @param slot - One fitted LOD-agnostic reservation. @param stock - Native
 * resolved geometry for the same door, grade and orientation.
 * @returns Whether the gate/paving is real and stays inside its owned slot.
 * No driveway cut may survive a rejected hall or surface. */
export function workyardStockFits(slot: Slot, stock: Asset) {
  const paving = slot.id.endsWith(workyardApproach);
  if (stock.providerId !== (paving ? "base.public-paving" : "buildings.industrial") ||
      !stock.meshes.some(m => m.indices.length > 0)) return false;
  const yaw = (slot.turn ?? 0) - (stock.frontYaw ?? 0);
  const at = offset({x:0,z:0}, yaw, -(stock.anchor?.x ?? 0), -(stock.anchor?.z ?? 0));
  for (const x of [stock.min.x, stock.max.x]) for (const z of [stock.min.z, stock.max.z]) {
    const p = offset(at, yaw, x, z);
    if (Math.abs(p.x) > slot.width * .5 + .0001 || Math.abs(p.z) > slot.depth * .5 + .0001)
      return false;
  }
  if (paving) return ["service-lane", "service-bay", "service-table"].every(
    material => stock.meshes.some(m => m.material === material && m.indices.length > 0));
  return ["jambA", "jambB"].every(name =>
    stock.meshes.some(mesh => mesh.surfaces?.some(s => s.part.endsWith("." + name) && s.indexCount > 0)));
}
