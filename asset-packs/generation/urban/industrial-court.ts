import { LAND_USES, type Asset, type PageInput, type Resolved, type XZ } from "../contracts";
import { boundsOf, dice, owner } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { corners, distance, offset, relative } from "./metric";
import { allocate } from "./projection";
import type { Slot } from "./pockets";
import { planUtilities } from "./utilities";
import { occupiedStaffJoint, staffApproach } from "./industrial-staff";
import { productionApproachId, productionBuilt, productionCourt, productionHallId, productionJoint, productionPerimeterId } from "./industrial-production";
import { productionStockBuilt, productionStockId } from "./industrial-production-stock";
import { compactEquipment, compactOutfitId, compactPerimeterId, compactWorkyard, fitCompactOutfit } from "./compact-workyard";

import { logisticsApproachId, logisticsCargoId, logisticsCargoJoint, logisticsRoofBuilt, logisticsRoofId, logisticsStaffJoint, logisticsYard } from "./industrial-logistics";

const industrial = ["industrial"] as const, municipal = ["service"] as const;
const rise = 0.23;
const workyardApproach = ":workyard:approach", municipalApproach = ":fleet-service:approach";
const compactApproach = ":compact-workyard:approach";
// A complete staff-side compound and the original staffed-or-bare
// frontage are separate offers. No native veto loses existing stock.
const compactStaffFallback = new WeakMap<Slot,readonly Slot[]>();

/** Both private approaches use the same certified public kerb drop. */
export const workyardApproachId = (id: string) =>
  id.endsWith(workyardApproach) || id.endsWith(municipalApproach) || id.endsWith(compactApproach) || productionApproachId(id) || logisticsApproachId(id);

/** @param a - Physical slot or road datum. @param b - Anchor of the whole lease.
 * @returns Whether both anchors belong to one native projection owner. */
function sameOwner(a: XZ, b: XZ) {
  const one = owner(a), two = owner(b);
  return one.x === two.x && one.z === two.z;
}

/** @param lot - Existing uncut town frontage; never an unowned vacancy.
 * @param input - Effective authored categorical zones and prior hard leases.
 * @param survey - Original grade, named road pieces and neighbouring lots.
 * @param programme - Full loading court, local fleet base, or compact light industry.
 * Compact fallback sites reuse a frontage only after a prior proposal was excluded.
 * @param allowProduction - Permit the optional whole production plan. Native rejection retries the ordinary workyard once.
 * @returns An atomic complex with its public access fitted to existing roads.
 * The receiver owns one local driveway tablet, not a district or a through street. */
export function industrialCourt(lot: Parcel, input: PageInput, survey: FuelSurvey,
  programme: "industrial" | "service" | "compact" | "inferred" | "logistics" = "industrial",
  allowProduction = true,
) {
  const inferred = programme === "inferred", logistics = programme === "logistics";
  const compact = programme === "compact" || inferred;
  const use = programme === "service" ? "service" : "industrial";
  const covers = input.landUseCovers;
  const { at, width, depth, yaw, id, pavingWidth, roadWidth } = lot;
  const { plan, surface, lots } = survey;
  const c = input.contextAt(at);
  if (!lots || (inferred ? c.landUse !== undefined || c.industry === 0 : !covers || c.landUse !== use) ||
      c.region !== "russia" || (logistics && (c.industry ?? .5) < .46) ||
      (c.era !== undefined && c.era !== "modern") || c.density === 0 || c.urbanDetail === 0 ||
      lot.village || lot.court || lot.exposed || lot.bench || lot.ribbon || lot.bank ||
      lot.quayAccess || lot.parkWalk || lot.promenade || lot.estateGarden || lot.ribbonPocket ||
      lot.green || lot.terraceCourt || lot.recreation || lot.courtLink || lot.returns.length ||
      !lot.kerbReach || width < (logistics ? 24 : compact ? 23 : 36) || depth < (logistics ? 23.4 : compact ? 28 : 32) ||
      pavingWidth < width || roadWidth < 8.8 || roadWidth > 11)
    return;
  const reach = lot.verge + lot.kerbReach, front = depth / 2 + reach;
  if (reach < 3.2 || reach > 6 || depth + reach > 45) return;
  const shape = corners(offset(at, yaw, 0, reach / 2), yaw, pavingWidth, depth + reach);
  // A narrow neighbour's backyard cannot be used as the machine-court
  // safety verge. Only dedicated ground supplies the rear/side separation;
  // the public boundary in front stays at the existing street edge.
  const guard = corners(offset(at, yaw, 0, -2.5), yaw, width + 10, depth + 5);
  const permitted = use === "service" ? municipal : industrial;
  const admitted = inferred
    ? ![shape,guard].some(p=>input.landUseOverlap?.(p,LAND_USES))
    : covers?.(shape,permitted) && covers?.(guard,permitted);
  if (!admitted || input.protectedLand?.(shape) || input.protectedLand?.(guard)) return;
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
  const padWidth = width - 1.12;
  const approach = (head: number, suffix: string): Slot => ({
    id: id + suffix, at: offset(at, yaw, 0, reach / 2),
    width: pavingWidth, depth: depth + reach,
    options: [{ classId: "public-paving", params: {
      layout: "garage-row-apron", rise, width: pavingWidth, depth: depth + reach, apron: reach,
      bankFront: head, padWidth, padDepth: head - back + .28, aisle: 6.4,
    } }],
    gate: { side, road: road.id, cut: { station: q.z - a.z, side } },
  });
  if (compact) {
    // One modest hall and a straight van approach, not two tiny factories
    // pretending to have HGV manoeuvring space. Keep the pad ahead of the
    // threshold long enough for an entire light goods vehicle.
    const head = depth / 2 - 2.25;
    const hallWidth = Math.min(24, Math.floor((width - 7) * 2) / 2);
    const hallDepth = Math.min(21, Math.floor((depth - 10.1) * 2) / 2);
    if (hallWidth < 16 || hallDepth < 18 || head - (back + hallDepth + 1) < 6.2) return;
    const store = hallWidth >= 19 && basis("small-use") < .58;
    const older = basis("small-stock") > (c.cost ?? .48);
    const hall: Slot = {
      id: id + ":compact-workyard:" + (store ? "warehouse" : "workshop"),
      at: offset(at, yaw, 0, back + hallDepth / 2 + .31),
      width: hallWidth + 1.8, depth: hallDepth + 2.04, step: rise, horizonMass: true,
      options: [{ classId: "industrial", providerId: "buildings.industrial", params: {
        purpose: store ? "warehouse" : "workshop",
        width: hallWidth, depth: hallDepth, profile: "rect", floors: 1, bodies: 1,
        storeyHeight: store ? 5.6 : 4.8, interior: false, enclosure: "closed",
        gates: 1, docks: 0, gateWidth: store ? 4.2 : 3.65, gateHeight: store ? 3.85 : 3.4,
        gateSystem: older ? "roller" : "sectional", canopy: .1, bollards: true,
        overhang: .2, wallThickness: .24,
        roof: store ? (older ? "gable" : "barrel") : (older ? "monitor" : "sawtooth"),
        cladding: older ? "brick" : "metal", glazing: store ? .18 : .58,
        skylights: store ? .16 : .49, stacks: 0, pipes: 0, tanks: 0, silos: 0,
        tower: "none", abandonment: 0, panelLoss: 0,
      } }],
    };
    const offer = [hall, approach(head, compactApproach)];
    if (!offer.every(s => sameOwner(s.at, at))) return;
    const prior = inferred || c.industry===0 ? offer : [...offer,
      ...compactWorkyard(lot,head,padWidth,rise,store,older,basis,p=>sameOwner(p,at))];
    if(c.industry===0 || (c.urbanDetail??1)<.56 || (c.industry??.42)<.38 ||
       inferred&&lot.districtBias!=="work")return prior;
    // A completed staff entrance does not recreate the motor cut. Its
    // exclusive walk uses the approved apron and touches the original
    // sidewalk at the existing lip. Survey both sides in stable order.
    const free=(p:typeof at,w:number,d:number)=>{
      const ring=corners(offset(offer[1]!.at,yaw,p.x,p.z),yaw,w,d),bounds=boundsOf(ring);
      return !input.protectedLand?.(ring)&&
        !input.reservations.some(r=>r.id.startsWith("pin:")&&touches(bounds,r.bounds))&&
        (inferred?!input.landUseOverlap?.(ring,LAND_USES):!!covers?.(ring,permitted));
    };
    const hand=basis("staff-shoulder")<.5?"left":"right";
    for(const side of [hand,hand==="left"?"right":"left"] as const){
      const [body,pad]=staffApproach(hall,offer[1]!,yaw,free,side);
      const staff=pad.options[0]?.params?.staffX;
      if(typeof staff!=="number")continue;
      const full=compactWorkyard(lot,head,padWidth,rise,store,older,basis,p=>sameOwner(p,at),staff);
      if(full.filter(s=>compactEquipment(s.id)).length!==2||!full.some(s=>compactPerimeterId(s.id)))continue;
      compactStaffFallback.set(body,prior);
      return [body,pad,...full];
    }
    return prior;
  }
  /** Reuse the exact grade and ownership for separate staff access. */
  const fitStaff = (hall: Slot, pad: Slot) => staffApproach(hall, pad, yaw, (p, w, length) => {
    const strip = corners(offset(pad.at, yaw, p.x, p.z), yaw, w, length);
    const box = boundsOf(strip);
    return !!covers?.(strip, permitted) && !input.protectedLand?.(strip) &&
      !input.reservations.some(r => r.id.startsWith("pin:") && touches(r.bounds, box));
  });
  if (logistics) return logisticsYard(lot,c,basis,padWidth,rise,approach,(p,w,length)=>{
    const strip=corners(offset(at,yaw,p.x,p.z),yaw,w,length);
    return !!covers?.(strip,permitted)&&!input.protectedLand?.(strip);
  },point=>sameOwner(point,at));
  if (allowProduction && use === "industrial") {
    const candidate = productionCourt(lot, c, basis, back, padWidth, rise, approach, fitStaff);
    if (candidate?.every(slot => sameOwner(slot.at, at))) return [...candidate];
  }
  const body = Math.min(18.5, Math.floor(width - 4.7) / 2);
  const length = Math.min(21, Math.floor((depth - 13.1) * 2) / 2);
  const workLength = Math.max(18, length - (basis("workshop-depth") < .5 ? 2 : 2.5));
  const bulkLength = length - (basis("warehouse-size") < .42 ? .5 : 0);
  const head = Math.min(depth / 2 - 2.25, back + bulkLength + 9.9);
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

  const apron = approach(head, use === "service" ? municipalApproach : workyardApproach);
  if (use === "service") {
    // One multi-bay maintenance hall, never a railway depot or a factory. Reserve
    // a full-height vehicle staging lane by its flank rather than a second shed.
    const buildingWidth = Math.floor((padWidth - 8 - basis("fleet-staging") * 3) * 2) / 2;
    const flank = (padWidth - buildingWidth) / 2 - 1.2;
    const older = basis("fleet-fabric") > (c.cost ?? .5);
    const length = Math.max(18, bulkLength - 1);
    // Leave room inside this parcel for real eaves, not just the nominal clear span.
    const garage: Slot = {
      id: id + ":fleet-service:maintenance",
      at: offset(at, yaw, hand * flank, back + length / 2 + .31),
      width: buildingWidth + 1.8, depth: length + 2.04, step: rise, horizonMass: true,
      options: [{ classId: "industrial", providerId: "buildings.industrial", params: {
        purpose: "depot", width: buildingWidth, depth: length, floors: 1, bodies: 1,
        profile: "rect", interior: false, enclosure: "closed", gates: buildingWidth >= 28 ? 3 : 2,
        gateWidth: 3.8, gateHeight: 3.8, gateSystem: older ? "roller" : "sectional",
        canopy: .1, bollards: true, docks: 0, overhang: .2, wallThickness: .24,
        stacks: 0, pipes: 0, tanks: 0, silos: 0, tower: "none", abandonment: 0, panelLoss: 0,
        roof: older ? "gable" : "monitor", cladding: older ? "brick" : "metal",
      } }],
    };
    return [garage, apron].every(s => sameOwner(s.at, at))
      ? [...fitStaff(garage, apron)] : undefined;
  }
  // The occupied workshop receives the foot route. The adjacent freight-only
  // warehouse retains its independent truck apron, roof, and portal.
  const slots = [bay("warehouse", x * hand, bulkLength),
    ...fitStaff(bay("workshop", -x * hand, workLength), apron)];
  return slots.every(slot => sameOwner(slot.at, at)) ? slots : undefined;
}

/** @param slot - One fitted LOD-agnostic reservation. @param stock - Native
 * resolved geometry for the same door, grade and orientation.
 * @returns Whether the gate/paving is real and stays inside its owned slot.
 * No driveway cut may survive a rejected hall or surface. */
export function workyardStockFits(slot: Slot, stock: Asset) {
  const paving = workyardApproachId(slot.id);
  const roof = logisticsRoofId(slot.id);
  const perimeter = productionPerimeterId(slot.id) || compactPerimeterId(slot.id);
  const prepared = productionStockId(slot.id) || compactEquipment(slot.id) || logisticsCargoId(slot.id);
  if ((!roof && !perimeter && !prepared && stock.providerId !== (paving ? "base.public-paving" : "buildings.industrial")) ||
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
  if (roof) return logisticsRoofBuilt(stock);
  if (prepared) return productionStockBuilt(stock, slot.options[0]?.classId ?? "");
  if (perimeter || productionHallId(slot.id)) return productionBuilt(stock, !perimeter);
  if (slot.id.endsWith(":fleet-service:maintenance")) {
    // Match genuine opposing jambs at each entrance; two fragments of one
    // door do not make a multi-bay hall. All LODs must retain the openings.
    const all = new Set(stock.meshes.flatMap(m => m.surfaces?.filter(s => s.indexCount > 0).map(s => s.part) ?? []));
    return [...all].filter(s => s.endsWith(".entry.jambA") && all.has(s.slice(0, -1) + "B")).length >= 2;
  }
  return ["jambA", "jambB"].every(name =>
    stock.meshes.some(mesh => mesh.surfaces?.some(s => s.part.endsWith("." + name) && s.indexCount > 0)));
}


/** @param preferred - The survey's ordinary slots plus one optional staff pair.
 * @param yaw - Signed apron-to-building orientation, radians.
 * @param resolve - Unchanged slot resolver from the canonical infill entry.
 * @returns Both edited partners only if their actual native triangles fit,
 * otherwise the original full installation. A refused original never leaves
 * an orphan driveway, and only the proposed pair incurs extra realization. */
export async function resolveWorkyard(
  preferred: readonly Slot[], yaw: number,
  resolve: (slot: Slot, offer: Slot["options"][number]) => Promise<Resolved>,
) {
  const hall = preferred.find(s => s.options[0]?.params?.staffEntry !== undefined);
  const apron = preferred.find(s => s.options[0]?.params?.staffX !== undefined);
  const previous = preferred[0]&&compactStaffFallback.get(preferred[0]);
  if(previous&&hall&&apron){
    const whole=new Map<string,Asset>();
    const ordinary=[hall,apron],extra=preferred.filter(s=>compactOutfitId(s.id));
    for(const slot of preferred){
      const option=slot.options[0];if(!option)break;
      const found=await resolve(slot,option);
      if(found.issue||!workyardStockFits(slot,found.asset))break;
      whole.set(slot.id,found.asset);
    }
    if(whole.size===preferred.length&&occupiedStaffJoint(whole,hall,apron,yaw)&&
       fitCompactOutfit(apron,ordinary,extra,whole,yaw))return {slots:[...preferred],stock:whole};
    return resolveWorkyard(previous,yaw,resolve);
  }
  const logistics = preferred.find(s=>logisticsApproachId(s.id));
  if (logistics) {
    // A dispatch address is new; unlike an already installed workshop it
    // owes the complete staff, vehicle and operational pair before any cut.
    const roofs=preferred.filter(s=>logisticsRoofId(s.id));
    const crew=roofs.find(s=>s.id.endsWith(":crew")), cargo=roofs.find(s=>s!==crew);
    if (!crew || !cargo || roofs.length!==2 || apron !== logistics) return;
    const full = new Map<string,Asset>();
    for(const slot of preferred){
      const offer=slot.options[0];
      if(!offer)return;
      const found=await resolve(slot,offer);
      if(found.issue||!workyardStockFits(slot,found.asset))return;
      full.set(slot.id,found.asset);
    }
    const yard=preferred.filter(s=>compactOutfitId(s.id)),loads=preferred.filter(s=>logisticsCargoId(s.id));
    return logisticsStaffJoint(logistics,crew,full,yaw)&&logisticsCargoJoint(cargo,loads,full,yaw)&&
      fitCompactOutfit(logistics,[...roofs,logistics],yard,full,yaw)&&fitCompactOutfit(logistics,[logistics],loads,full,yaw)
      ? {slots:[...preferred],stock:full}:undefined;
  }
  const targets = new Set([hall?.id, apron?.id]);
  const extra = preferred.filter(s => compactOutfitId(s.id));
  const original = preferred.filter(s => !compactOutfitId(s.id)).map(s => {
    const offer = s.options[0];
    if (!offer?.params || !targets.has(s.id)) return s;
    const { staffEntry: _, staffX: __, staffStart: ___, ...params } = offer.params;
    return { ...s, options: [{ ...offer, params }, ...s.options.slice(1)] };
  });
  const baseline = new Map<string, Asset>();
  for (const slot of original) {
    const offer = slot.options[0];
    if (!offer) return;
    const item = await resolve(slot, offer);
    if (item.issue || !workyardStockFits(slot, item.asset)) return;
    baseline.set(slot.id, item.asset);
  }
  const production = original.some(s => productionApproachId(s.id));
  if (production && !productionJoint(preferred, baseline, yaw)) return;
  // The factory fence has a separate measured staff gap. A missing walking
  // partner cannot leave that gate stranded or cut a different street.
  const fallback = production ? undefined : { slots: original, stock: baseline };
  if (extra.length && fallback) {
    const complete = new Map(baseline);
    for (const slot of extra) {
      const offer = slot.options[0];
      if (!offer) return fallback;
      const item = await resolve(slot, offer);
      if (item.issue || !workyardStockFits(slot, item.asset)) return fallback;
      complete.set(slot.id,item.asset);
    }
    const landing = original.find(s => s.id.endsWith(compactApproach));
    return landing && fitCompactOutfit(landing,original,extra,complete,yaw)
      ? {slots:[...original,...extra],stock:complete} : fallback;
  }
  if (!hall || !apron) return fallback;
  const fresh = new Map(baseline);
  for (const slot of [hall, apron]) {
    const offer = slot.options[0];
    if (!offer) return fallback;
    const result = await resolve(slot, offer);
    if (result.issue || !workyardStockFits(slot, result.asset)) return fallback;
    fresh.set(slot.id, result.asset);
  }
  return occupiedStaffJoint(fresh, hall, apron, yaw)
    ? { slots: [...preferred], stock: fresh } : fallback;
}
