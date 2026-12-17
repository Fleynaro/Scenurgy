import type { Context, PageInput, Surface, XZ } from "../contracts";
import { dice, owner } from "../core";
import { decodeGarage, garagePlan } from "@scenurgy/russia-pack/urban/parameters";
import { servicedBy } from "./court-access";
import { opposedGarageMotorLease } from "./garage-apron";
import type { Parcel } from "./frontage";
import { berryBush, orchardTree } from "./grove";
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

  // This is a residential cooperative even though its catalogue class
  // is not a dwelling. A work reservation under either bank or its motor
  // route vetoes the whole lease before it can register a public road cut.
  if (input.landUseOverlap?.(opposedGarageMotorLease(depth + apron, apron, padWidth, padDepth, aisle)
      .map(({ x, z }) => offset(slab.at, yaw, x, z)), ["industrial", "service"])) return;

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

/** Automatic frontage candidates may only become a signed inward-facing
 * cooperative. Short banks that still face the public street do not acquire
 * the plot by falling back to the old broad paved rectangle. The regular
 * programme can retain the site, and an authored garage remains independent. */
export function opposedGarageCourt(lot: Parcel, input: PageInput, yard: Slot[], survey: GarageSurvey) {
  const bays = yard[0]?.options[0]?.params?.bays;
  if (bays !== 6 && bays !== 8) return;
  return garageCourt(lot, input, yard, survey);
}

/** Reuse a previously verified dry frontage, not just a nominal rectangle.
 * A five-door row here presented directly to the public road. Keep only the
 * public walk and a person's branch to a bench, never its former vehicle cut.
 * More central blocks get a short planted recess; quieter blocks can afford
 * a deeper shade seat. In both, untouched soil occupies most of the plot. */
export function formerGarageGarden(lot: Parcel, input: PageInput, yard: Slot[], survey: GarageSurvey): Slot[] | undefined {
  const count = yard[0]?.options[0]?.params?.bays;
  const step = yard[0]?.step;
  if (step !== 0.23 || typeof count !== "number" || count < 3 || count > 5 ||
      lot.context.density === 0 || lot.exposed || lot.court ||
      lot.depth < 21 || lot.width < 17 || lot.density < 0.57 ||
      (lot.context.industry ?? 0) >= 0.42 ||
      !garageCourt(lot, input, yard, survey)?.[1]?.gate) return;
  const { id, at, yaw, depth, width, context } = lot;
  const roll = (tag: string) => dice(input.map.seed, id + ":retired-row:" + tag);
  const side = roll("hand") < 0.5 ? -1 : 1;
  const deep = lot.centerScore < 0.397 + 0.014 * roll("reach");
  const warm = (context.warmth ?? 0.5) >= 0.55;
  const half = depth / 2;
  const apron = lot.verge + lot.kerbReach;
  const reach = deep ? Math.min(depth - 6, 17 + 1.4 * roll("length")) : 7.9 + 1.1 * roll("length");
  const entranceX = (deep ? -2.05 : 1.48) * side;
  const branchWidth = 2.15;
  const turnout = deep ? 4.25 : 3.75;
  const turnoutDepth = 3.15;
  const stop = half - reach, restX = entranceX + side * (turnout - branchWidth) / 2;
  const slots: Slot[] = [];
  function place(tag: string, x: number, z: number, w: number, d: number, options: Slot["options"], rise = 0) {
    slots.push({ id: id + ":garden:" + tag, at: offset(at, yaw, x, z),
      width: w, depth: d, options, step: rise, streetside: "square" });
  }
  const paving = (tag: string, x: number, z: number, w: number, d: number) => {
    place(tag, x, z, w, d, [{ classId: "public-paving", params: { width: w, depth: d, rise: step, side: 1, skew: 0 } }]);
  };
  paving("walk", 0, half + apron / 2, lot.pavingWidth, apron);
  paving("branch", entranceX, half - reach / 2, branchWidth, reach);
  paving("landing", restX, stop - turnoutDepth / 2, turnout, turnoutDepth);
  // Leave the entire near side of the landing free for approaching and
  // passing a seated person. The wider shoulder is all native soil.
  place("seat", restX + side * 0.35, stop - 2.34, 2.55, 1.13,
    [{ classId: "bench", params: { shell: "wood", places: 3, armEnds: true, gap: 0 } }], step);
  if (deep) {
    const treeX = restX + side * 4.35;
    place("canopy", treeX, stop - 0.8, 4.5, 4.5,
      [orchardTree(warm, 1.6), berryBush(warm)]);
  } else {
    place("street-bed", entranceX - side * 3.43, half - 3.8, 2.3, 2.25, [berryBush(warm)]);
  }
  place("deep-bed", Math.min(width / 2 - 1.7, 6.6) * -side, -half + 3.8,
    2.3, 2.25, [berryBush(warm)]);
  // The old kerb survey certified the boundary; certify these smaller
  // actual slots also, including their soil and step seams. Refuse a pocket
  // if a newly authored mask, water pocket or terrace now crosses it.
  return slots.every(s => [s.at, ...corners(s.at, yaw, s.width, s.depth)].every(p =>
    modern(input.contextAt(p)) && Math.abs(survey.surface.groundAt(p) - 5) < 0.0001 &&
    !(survey.surface.urbanReliefAt?.(p) ?? 0) &&
    Math.abs(survey.surface.urbanLiftAt?.(p) ?? 0) < 0.0001 &&
    survey.surface.waterAt(p) === undefined,
  )) ? slots : undefined;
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
