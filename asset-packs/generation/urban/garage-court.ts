import type { Context, PageInput, Surface, XZ } from "../contracts";
import { owner } from "../core";
import { decodeGarage, garagePlan } from "@scenurgy/russia-pack/urban/parameters";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { streets } from "./network";
import type { Slot } from "./pockets";
import { allocate } from "./projection";
import { planUtilities } from "./utilities";

export type GarageSurvey = {
  plan: ReturnType<typeof streets>;
  surface: Surface;
  lots?: readonly Parcel[];
};

const modern = (c: Context) => c.region === "russia" &&
  (c.era === undefined || c.era === "modern") && (c.urbanDetail ?? 1) > 0 && c.density !== 0;

/** Re-fold only an already admitted collective. Keep the exact number of
 * individually hinged doors, the same signed outer walk and reservations.
 * @param yard - Ordinary cooperative, never a cottage-side garage.
 * @param survey - Retained street and site levels, not visible page objects.
 * @returns A short intact row or two inward banks with one crossing. Any
 * unresolved grade, neighbour or utility keeps the old programme intact. */
export function garageCourt(lot: Parcel, input: PageInput, yard: Slot[], survey: GarageSurvey) {
  const { at, yaw, id, depth, width, roadWidth, pavingWidth } = lot;
  const base = yard[0], offer = base?.options[0], slab = yard[1];
  if (!base || !slab || !offer?.params || offer.classId !== "garage-row" ||
      base.id !== id || slab.id !== id + ":paving" || base.step !== 0.23 ||
      !modern(lot.context) || lot.bench || lot.ribbon || lot.returns.length ||
      pavingWidth < width || pavingWidth > 60) return;
  const stock = decodeGarage(offer.params);
  if (stock.bays >= 3 && stock.bays <= 5) return shortCourt(lot, input, base, slab, stock, survey);
  if (depth < 26 || width < 25) return;
  // Three or four per side. Do not add a bay to make an odd row even.
  if (stock.bays < 6 || stock.bays > 8 || stock.bays % 2) return;
  const bays = stock.bays / 2;
  const row = garagePlan({ ...stock, bays });
  const leaf = row.clear * 0.5 + 0.14; // half leaf + hinge, handle and welded return
  const aisle = 4.5 + 2 * leaf;
  const centre = (aisle + stock.depth) / 2;
  const padWidth = 2 * centre + row.depth + 0.56;
  const padDepth = row.width + 3.4;
  const apron = lot.verge + lot.kerbReach;
  if (padWidth > width - 1 || padDepth > depth - 8 ||
      depth + apron > 45 || aisle > 8.5 || aisle < 7 || apron < 3.2 || apron > 6 || row.entries.some(e => e.pullout > aisle - leaf)) return;

  const front = depth / 2 + apron;
  const mouth = offset(at, yaw, 0, front);
  const origin = offset(at, yaw, 0, front + roadWidth / 2);
  const { plan, surface } = survey;
  const street = servicedBy(plan.pieces, plan.heritage, origin, yaw, roadWidth);
  if (!street || street.route.drives?.length || street.route.turnHeads?.length) return;
  const q = relative(street.at, street.yaw, mouth);
  const link = street.route.links[0];
  if (!link) return;
  const a = street.route.nodes[link.from], b = street.route.nodes[link.to];
  // The 3.8 m stock crossing and both 1.25 m cheeks fit within the
  // frontage. Stay away from junctions and signed pedestrian cuts.
  if (!a || !b || Math.abs(Math.abs(q.x) - roadWidth / 2) > 0.0001 ||
      Math.abs(q.z) > 27 || Math.min(q.z - a.z, b.z - q.z) < 8) return;
  const side: -1 | 1 = q.x > 0 ? 1 : -1;
  const contextAt = input.streetContextAt ?? input.contextAt;
  const section = allocate(link, contextAt(street.at));
  const walk = (side < 0 ? section.walkLeft : section.walkRight) ?? 0;
  if (walk < 1.4 || !modern(contextAt(street.at))) return;
  const wires = planUtilities(street, input.map.seed, contextAt);
  if (wires?.posts.some(p => Math.abs(p.x - q.x) < walk + 0.3 &&
      Math.abs(p.z - q.z) < 3.55)) return;

  const address = owner(at);
  const sameOwner = (p: XZ) => {
    const o = owner(p);
    return o.x === address.x && o.z === address.z;
  };
  // The page receiving the garage membership owns its road too. In
  // particular, a neighbouring window cannot omit half the crossing.
  if (!sameOwner(street.at) || !sameOwner(slab.at)) return;
  const level = (p: XZ) => modern(input.contextAt(p)) &&
    Math.abs(surface.groundAt(p) - 5) < 0.0001 && !(surface.urbanReliefAt?.(p) ?? 0) &&
    Math.abs(surface.urbanLiftAt?.(p) ?? 0) < 0.0001 && surface.waterAt(p) === undefined;
  if (![at, street.at, slab.at, mouth, origin,
      ...corners(slab.at, yaw, pavingWidth, depth + apron),
      ...corners(offset(mouth, yaw, 0, -apron / 2), yaw, 6.3, apron)].every(level)) return;
  const rows: Slot[] = [];
  for (const hand of [-1, 1] as const) {
    const point = offset(at, yaw, hand * centre, 0);
    if (!sameOwner(point) || ![point, ...corners(point, yaw, row.depth, row.width)].every(level)) return;
    const number = stock.number && hand > 0 ? stock.number + bays : stock.number;
    rows.push({
      id: id + (hand < 0 ? ":left-bank" : ":right-bank"), at: point,
      width: row.depth + 0.02, depth: row.width + 0.02, perpendicular: true,
      turn: -hand * Math.PI / 2, step: base.step,
      options: [{ ...offer, params: { ...stock, bays, number } }],
    });
  }
  const gate = { side, road: street.id, cut: { station: q.z - a.z, side } } as const;
  rows.push({ ...slab, gate, options: [{ classId: "public-paving", params: {
    width: pavingWidth, depth: depth + apron, rise: base.step, apron,
    layout: "garage-court", padWidth, padDepth, aisle,
  } }] });
  return rows;
}

/** @param lot - The signed lot of an existing flat, low-cost row.
 * @param stock - Authoritative native garage stock; never re-roll bays.
 * @param slab - Unsplit old pavement. @param survey - Road/lot bearing.
 * @returns One shared entrance, not a drop in front of each garage.
 * The 5.5 m door pullouts share the inside apron while the 1.9 m public
 * table stays level. An undecidable site keeps its existing pavement. */
function shortCourt(lot: Parcel, input: PageInput, base: Slot, slab: Slot,
  stock: ReturnType<typeof decodeGarage>, survey: GarageSurvey) {
  const {at, yaw, id, depth, width, pavingWidth, roadWidth} = lot;
  const {plan, surface, lots} = survey;
  if (!lots || (lot.context.cost ?? 0.4) > 0.58 || pavingWidth < width ||
      pavingWidth > 60 || depth < 20 || roadWidth < 8.8) return;
  const native = garagePlan(stock), entry = native.entries[0];
  if (!entry) return;
  const apron = lot.verge + lot.kerbReach;
  const padWidth = native.width + 0.56;
  const bankFront = entry.z + entry.pullout + 0.42;
  const padDepth = bankFront + native.depth / 2 + 0.28;
  if (depth + apron > 45 || padWidth > width - 1 ||
      apron < 3.2 || apron > 6 || bankFront > depth / 2 - 2.2 ||
      padDepth - bankFront > depth / 2 - 0.1) return;

  const front = depth / 2 + apron;
  const mouth = offset(at, yaw, 0, front);
  const origin = offset(mouth, yaw, 0, roadWidth / 2);
  const street = servicedBy(plan.pieces, plan.heritage, origin, yaw, roadWidth);
  if (!street || street.route.drives?.length || street.route.turnHeads?.length) return;
  const q = relative(street.at, street.yaw, mouth);
  const link = street.route.links[0];
  if (!link) return;
  const a = street.route.nodes[link.from], b = street.route.nodes[link.to];
  if (!a || !b || Math.abs(Math.abs(q.x) - roadWidth / 2) > 0.0001 ||
      Math.abs(q.z) > 27 || Math.min(q.z - a.z, b.z - q.z) < 8) return;
  const side: -1 | 1 = q.x < 0 ? -1 : 1;
  const contextAt = input.streetContextAt ?? input.contextAt;
  const crossSection = allocate(link, contextAt(street.at));
  const walk = side < 0 ? crossSection.walkLeft : crossSection.walkRight;
  if (!walk || walk < 1.4 || !modern(contextAt(street.at)) ||
      planUtilities(street, input.map.seed, contextAt)?.posts.some(p =>
        Math.abs(p.x - q.x) < walk + 0.3 && Math.abs(p.z - q.z) < 3.55)) return;
  // Other prospective driveway cuts are not yet registered by this pass.
  // Protect nearby same-bank frontages, including a shifted masonry return
  // or the off-centre pump aisle of a service station.
  if (lots.some(p => {
    if (p.id === id) return false;
    const t = relative(street.at, street.yaw, p.at);
    return t.x * side > 0 && Math.abs(t.x) < 40 && Math.abs(t.z - q.z) < 19;
  })) return;
  const address = owner(at);
  if (![street.at, slab.at].every(p => {
    const o = owner(p);
    return o.x === address.x && o.z === address.z;
  })) return;
  const level = (p: XZ) => modern(input.contextAt(p)) &&
    Math.abs(surface.groundAt(p) - 5) < 0.0001 &&
    !(surface.urbanReliefAt?.(p) ?? 0) &&
    Math.abs(surface.urbanLiftAt?.(p) ?? 0) < 0.0001 &&
    surface.waterAt(p) === undefined;
  // The retained carriageway and the cut receive the same grade as
  // the lot at every 3.15 m cheek; there is no bridge over soft ground.
  for (const x of [-3.15, 0, 3.15]) for (const z of [front, front + walk / 2, front + walk])
    if (!level(offset(at, yaw, x, z))) return;
  if (![at, slab.at, street.at, ...corners(slab.at, yaw, pavingWidth, depth + apron)].every(level))
    return;

  const gate = { side, road: street.id, cut: { station: q.z - a.z, side } };
  return [base, { ...slab, gate, options: [{ classId: "public-paving", params: {
    width: pavingWidth, depth: depth + apron, rise: 0.23, apron,
    layout: "garage-row-apron", padWidth, padDepth, bankFront, aisle: 6.4,
  } }] }];
}
