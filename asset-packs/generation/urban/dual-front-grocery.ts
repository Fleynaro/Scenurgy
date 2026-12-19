import { panelApproachLead } from "@scenurgy/russia-pack/urban/parameters";
import type { Asset, Bounds, PageInput, ResolveRequest, XZ } from "../contracts";
import { boundsOf, dice } from "../core/geometry";
import { touches } from "../core/spatial";
import { panelDoors, regionalSkyline, walkUpRetail } from "../resolver/regional";
import { servicedBy } from "./court-access";
import type { FuelSurvey } from "./fuel-access";
import type { Parcel } from "./frontage";
import { collectorWidth } from "./interchange";
import { corners, occupies, offset, relative } from "./metric";
import { footingLayout } from "./parcel-ground";
import type { Kind, Slot } from "./pockets";
import { allocate } from "./projection";
import type { RoadPiece } from "./types";
import { planUtilities } from "./utilities";

/** Full walking width in metres through both entrances and around the end of the bar. */
const walk = 2.4;
/** A tiny overlap takes up native Mid paving bevel at a retained sidewalk.
 * It remains within the verified 1.4 m sidewalk, never the driving surface. */
const sidewalkLap = .01;
/** Keep the resident walk within the parcel, then bridge at most this unbuilt verge. */
export const dualFrontageReach = 12;
/** Suffix shared by the fit, fallback and native ownership checks. */
const key = ":dual-front:";
export const dualFrontagePart = (id: string, part: string) => id + key + part;

type Side = -1 | 1;
interface Exit {
  /** Measured trapezoid beyond the side of the occupied parcel. */
  readonly slot: Slot;
  /** True rear-walk axis in the lot's outward-front local frame. */
  readonly z: number;
  /** End towards the street, independent of the shop wing. */
  readonly side: Side;
  /** End of the cross-walk; touches this exit instead of double-paving it. */
  readonly joinX: number;
}

const modern = (c: Parcel["context"]) =>
  c.region === "russia" && (c.era === undefined || c.era === "modern") &&
  (c.urbanDetail ?? 1) > 0 && c.landUse !== "industrial" && c.landUse !== "service" &&
  (c.industry ?? 0) < .45 && c.density !== 0;

/** A later inward court may not replace an authored parcel or an existing
 * public garden, terrace, depot lease, or protected link programme. */
const ordinaryEntry = (lot: Parcel) =>
  !lot.village && !lot.green && !lot.court && !lot.ribbon && !lot.linkHouse &&
  !lot.exposed && !lot.bench && !lot.recreation && !lot.parkWalk && !lot.bank &&
  !lot.estateGarden && !lot.returns.length && modern(lot.context) && !!lot.kerbReach;

/** @param lot - An ordinary frontage partition, not a landmark's entrance.
 * @returns Whether a terminal collector lot can borrow a second separate approach.
 * A middle parcel may not cross its neighbours' gardens just because a side
 * road happens to be within the same page. */
export function mayHaveDualFrontage(lot: Parcel) {
  return ordinaryEntry(lot) && lot.roadWidth >= collectorWidth && lot.width >= 18 &&
    lot.depth >= 24 && (lot.station === 0 || lot.station + 1 === lot.count);
}

/** @param lot - Legal address from the same neighborhood and street plan.
 * @returns Whether a quiet slab plot can offer a useful rear shared space.
 * A central strip may keep its own gable return; it may not borrow its neighbors. */
export function mayHavePrivateRearCourt(lot: Parcel) {
  return ordinaryEntry(lot) && lot.roadWidth >= 8.8 && lot.roadWidth <= 13 &&
    lot.width >= 23 && lot.depth >= 27 && lot.density > .53 &&
    (lot.context.landUse === "residential" ||
      (lot.context.landUse === undefined && lot.districtBias !== "core" && lot.districtBias !== "work" &&
        (lot.context.centrality ?? lot.centerScore) < .77));
}

/** @param input - Authored rights and inherited masks. @param survey - Signed ground and streets.
 * @param loop - Actual occupied vertices. @returns Whether the complete course owns dry, level
 * modern land; a road-height proxy or a nearby dry pivot is not enough. */
function dry(input: PageInput, survey: FuelSurvey, loop: readonly XZ[]) {
  const b = survey.surface.bearing?.(loop);
  return (!survey.surface.bearing || !!b && b.min >= 4.999 && b.max <= 5.001) &&
    !input.protectedLand?.(loop) && !input.landUseOverlap?.(loop, ["service", "industrial"]) &&
    loop.every(p => modern(input.contextAt(p)) && survey.surface.waterAt(p) === undefined &&
      !survey.surface.urbanReliefAt?.(p) && Math.abs(survey.surface.groundAt(p) - 5) <= .001);
}

/** @param road - Retained native street. @param input - Effective pavement and post context.
 * @param a - One actual tip of the pavement trapezoid. @param b - Other tip.
 * @returns Whether the entire mouth reaches the same unobstructed native sidewalk. */
function accepts(road: RoadPiece, input: PageInput, a: XZ, b: XZ) {
  const link = road.route.links[0];
  if (!link || road.route.turnHeads?.length) return false;
  const from = road.route.nodes[link.from], to = road.route.nodes[link.to];
  if (!from || !to) return false;
  const p = relative(road.at, road.yaw, a), q = relative(road.at, road.yaw, b);
  const low = Math.min(p.z, q.z), high = Math.max(p.z, q.z);
  const read = input.streetContextAt ?? input.contextAt;
  const walks = allocate(link, read(road.at));
  return Math.abs(Math.abs(p.x) - link.width / 2) <= 1e-5 && Math.abs(p.x - q.x) <= 1e-5 &&
    low >= from.z + .7 && high <= to.z - .7 &&
    ((p.x < 0 ? walks.walkLeft : walks.walkRight) ?? 0) >= 1.4 &&
    !planUtilities(road, input.map.seed, read)?.posts.some(post =>
      post.x * p.x > 0 && post.z >= low - .55 && post.z <= high + .55);
}

/** @param a - Convex path loop. @param b - Convex neighboring land.
 * @returns Whether their interiors overlap. A native shared paving edge is allowed;
 * AABBs of oblique parcels are unsuitable as the narrow-phase veto. */
function overlaps(a: readonly XZ[], b: readonly XZ[]) {
  return [a, b].every(poly => poly.every((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const dx = q.z - p.z, dz = p.x - q.x;
    const project = (v: XZ) => v.x * dx + v.z * dz;
    const one = a.map(project), two = b.map(project);
    return Math.min(Math.max(...one), Math.max(...two)) -
      Math.max(Math.min(...one), Math.min(...two)) > .0001 * Math.hypot(dx, dz);
  }));
}

/** @param lot - Corner host. @param input - Inherited street/use controls.
 * @param survey - Complete neighbouring streets and their occupied land.
 * @param step - Common native paving rise in metres. @returns A real quiet-side
 * connection at the rear of the lot. Different headings produce skewed caps. */
function courtExit(lot: Parcel, input: PageInput, survey: FuelSurvey, step: number): Exit | undefined {
  const z = -lot.depth / 2 + walk / 2 + .12;
  const { at, yaw, pavingWidth } = lot;
  for (const side of [1, -1] as const) {
    // Terminal station numbers increase toward negative local X.
    if (side === 1 ? lot.station !== 0 : lot.station + 1 !== lot.count) continue;
    const base = (u: number) => offset(at, yaw, side * pavingWidth / 2, z + u);
    const a = base(-walk / 2), b = base(walk / 2);
    const routes = survey.plan.pieces.filter(road => {
      const link = road.route.links[0];
      if (!link || link.width >= collectorWidth || Math.abs(Math.cos(road.yaw - yaw)) > .45) return false;
      const center = relative(road.at, road.yaw, base(0));
      if (Math.abs(center.x) - link.width / 2 > dualFrontageReach + walk / 2) return false;
      return !!servicedBy([road], survey.plan.heritage,
        offset(road.at, road.yaw, 0, center.z), road.yaw + Math.PI / 2, link.width);
    });
    for (const road of routes) {
      const link = road.route.links[0]!;
      const local = relative(road.at, road.yaw, base(0));
      const bank = Math.sign(local.x) * link.width / 2;
      const rate = relative(road.at, road.yaw, offset(base(0), yaw, side, 0)).x - local.x;
      if (Math.abs(rate) <= .85) continue;
      const gap = (p: XZ) => (bank - relative(road.at, road.yaw, p).x) / rate;
      const ga = gap(a), gb = gap(b), width = Math.max(ga, gb), skew = gb - ga;
      if (Math.min(ga, gb) < 1 || width > dualFrontageReach ||
          Math.abs(skew) > Math.min(walk, width - .8)) continue;
      const ap = offset(a, yaw, side * ga, 0), bp = offset(b, yaw, side * gb, 0);
      const ring = [a, ap, bp, b], bounds = boundsOf(ring);
      if (!accepts(road, input, ap, bp) || !dry(input, survey, ring) ||
          input.reservations.some(r => touches(r.bounds, bounds)) ||
          survey.plan.paved.some(({ id, run }) => id !== road.id && touches(run.bounds, bounds) && occupies(ring, run)) ||
          survey.lots?.some(other => other.id !== lot.id && touches(other.bounds, bounds) &&
            (other.parkWalk || other.promenade || other.bank ||
              overlaps(ring, corners(offset(other.at, other.yaw, 0, (other.verge + other.kerbReach) / 2),
                other.yaw, other.pavingWidth, other.depth + other.verge + other.kerbReach))))) continue;
      return { side, z, joinX: side * pavingWidth / 2, slot: {
        id: dualFrontagePart(lot.id, "side-return"), at: offset(base(0), yaw, side * width / 2, 0),
        width, depth: walk, tightCrop: true, options: [{
          classId: "public-paving", params: { width, depth: walk, rise: step, side, skew },
        }],
      } };
    }
  }
  return undefined;
}

/** @param lot - Owning parcel, not an adjoining frontage station.
 * @param input - Real longitudinal street projection. @param survey - Existing retained lanes.
 * @param x - Signed sidewalk mouth centre. @param z - Fixed outreach to the actual edge.
 * @returns Whether this entire mouth, not merely its centre, has continuous walking support. */
function reachesCollector(lot: Parcel, input: PageInput, survey: FuelSurvey, x: number, z: number) {
  const mouth = offset(lot.at, lot.yaw, x, z);
  const road = servicedBy(survey.plan.pieces, survey.plan.heritage,
    offset(mouth, lot.yaw, 0, lot.roadWidth / 2), lot.yaw, lot.roadWidth, 30);
  return !!road && accepts(road, input, offset(mouth, lot.yaw, -walk / 2, 0), offset(mouth, lot.yaw, walk / 2, 0));
}

/** @param lot - Whole legal plot including the inner soil and both road edges.
 * @param input - Receiver context and physical exclusions. @param survey - Road and support checks.
 * @param shopAxis - Storefront door to keep independent, if one already owns the street face.
 * @param step - Paving height from soil.
 * @param fittedWidth - Width reserved for the building before selecting its core and wings.
 * @param dock - Native collector edge. @returns A narrow gable passage and its separate mouth,
 * or undefined. No public shop path is privatized by the fallback. */
function gableExit(
  lot: Parcel, input: PageInput, survey: FuelSurvey, shopAxis: number | undefined,
  step: number, fittedWidth: number, dock: number,
): Exit | undefined {
  const z = -lot.depth / 2 + walk / 2 + .12;
  const start = z - walk / 2;
  const preferLeft = shopAxis === undefined
    ? dice(input.map.seed, lot.id + ":resident-gable") > .5
    : shopAxis > 0;
  for (const side of (preferLeft ? [-1, 1] : [1, -1]) as readonly Side[]) {
    const x = side * (lot.pavingWidth / 2 - walk / 2 - .12);
    const inner = x - side * walk / 2;
    // The foundation/roof trim can extend outside nominal wall bounds.
    // Keep an extra 70 cm to its nearest walking edge across all LOD.
    if (Math.abs(inner) < fittedWidth / 2 + .7 ||
        (shopAxis !== undefined && Math.abs(x - shopAxis) < walk + .3) ||
        !reachesCollector(lot, input, survey, x, dock)) continue;
    const end = dock + sidewalkLap;
    const at = offset(lot.at, lot.yaw, x, (end + start) / 2), length = end - start;
    if (!dry(input, survey, corners(at, lot.yaw, walk, length))) continue;
    return { side, z, joinX: inner, slot: {
      id: dualFrontagePart(lot.id, "side-return"), at, width: walk, depth: length, tightCrop: true,
      options: [{ classId: "public-paving", params: { width: walk, depth: length, rise: step } }],
    } };
  }
  return undefined;
}

/** @param lot - Ordinary terminal residential property. @param input - Canonical map and vetoes.
 * @param survey - Actual street shape, independent of the requested observer tier.
 * @param request - Fitted apartment's original render/footprint recipe.
 * @param shop - Existing collector-facing conversion; we never create a second rental programme.
 * @param step - Native sidewalk rise from the same world datum.
 * @returns Opposite-facing residential doors and two independent walks, or no upgrade. */
export function dualFrontGrocery(
  lot: Parcel, input: PageInput, survey: FuelSurvey, request: ResolveRequest, shop: Kind, step: number,
) {
  return mayHaveDualFrontage(lot) ? rearLease(lot, input, survey, request, shop, step, true) : undefined;
}

/** @param lot - Quiet ordinary housing address; never a public retail premise.
 * @param input - Authored context and protected reservations. @param survey - Retained dry streets.
 * @param request - Existing native apartment profile. @param home - Exact baseline supplier.
 * @param step - Connected sidewalk and stair datum. @returns A distinct courtyard with its
 * own rear gathering space and the same dwelling's entrance count. */
export function privateRearCourt(
  lot: Parcel, input: PageInput, survey: FuelSurvey, request: ResolveRequest, home: Kind, step: number,
) {
  return mayHavePrivateRearCourt(lot) && request.frontage === "private" &&
    request.providerId === "russia.khrushchyovka" && request.classId === "apartment"
    ? rearLease(lot, input, survey, request, home, step, false) : undefined;
}

/** @param lot - Physical backing parcel. @param input - Effective land ownership.
 * @param survey - Streets and terrain as actually fitted. @param request - Original building stock.
 * @param offer - Ordinary home or previously allocated ground-floor shop, without door changes.
 * @param step - Paving height in metres. @param retail - Whether a front shop MUST remain supported.
 * @returns The primary building lease and all mandatory native paths; a private lease also earns a real use in the rear. */
function rearLease(
  lot: Parcel, input: PageInput, survey: FuelSurvey, request: ResolveRequest, offer: Kind, step: number, retail: boolean,
): { offer: Kind; slots: Slot[]; buildingWidth: number } | undefined {
  const params = { ...offer.params, entranceSide: "rear" };
  const draft = { ...request, params };
  const dock = lot.depth / 2 + lot.verge + lot.kerbReach;
  const original = regionalSkyline(request);
  const previousDoors = panelDoors(request);
  if (!original || !previousDoors?.length) return;
  const fitted = (recipe: ResolveRequest) => {
    const shape = regionalSkyline(recipe);
    const grocery = walkUpRetail(recipe);
    const doors = panelDoors(recipe);
    const width = Number(shape?.width);
    if (!shape || !doors?.length ||
        doors.some(d => d.normal[0] !== 0 || d.normal[1] !== -1)) return;
    if (retail ? !grocery || !reachesCollector(lot, input, survey, grocery.door, dock)
      : !!grocery || doors.length !== previousDoors.length || shape.floors !== original.floors) return;
    return { width, depth: Number(shape.depth), grocery, doors };
  };
  let buildingWidth = lot.width;
  let found = fitted(draft);
  // A blind rear door never buys a lease. Prefer an actual side street,
  // then test a separate gable route wholly inside the original parcel.
  let gate = found && (courtExit(lot, input, survey, step) ??
    gableExit(lot, input, survey, found.grocery?.door, step, found.width, dock));
  if (!gate) {
    // A dense row need not put every remaining square metre into the
    // façade. Reserve the entire 2.4 m gable walk and a wall clearance
    // before sampling a narrower lawful plan, on both possible hands.
    const inset = Math.min(lot.width, lot.pavingWidth - 2 * (walk + .82));
    // Do not turn a generously inhabited building into mostly pavement.
    if (inset < 21 || inset >= lot.width || inset < lot.width * .72) return;
    const trial = fitted({ ...draft, maxWidth: inset });
    if (!trial || trial.width < Number(original.width) * .75) return;
    const connection = gableExit(lot, input, survey, trial.grocery?.door, step, trial.width, dock);
    if (!connection) return;
    gate = connection;
    buildingWidth = inset;
    found = trial;
  }
  if (!found) return;
  const { grocery, doors } = found;

  const r = (part: string, x: number, z: number, width: number, depth: number): Slot => ({
    id: dualFrontagePart(lot.id, part), at: offset(lot.at, lot.yaw, x, z),
    width, depth, tightCrop: true, options: [{ classId: "public-paving", params: { width, depth, rise: step } }],
  });
  // This native block still sits at the common sidewalk datum. Its soil
  // is lower by the full rise, so a walk-only layout needs its own bearing
  // under the entire base (the old full-plot paving used to provide this).
  // Expose an 8 cm sealed splash strip outside the real concrete footing.
  const span = found.width + .05, run = found.depth + .05;
  const width = span + .16, depth = run + .16;
  const footing: Slot = {
    id: dualFrontagePart(lot.id, "footing"), at: lot.at, width, depth, tightCrop: true,
    options: [{ classId: "public-paving", params: {
      layout: footingLayout, width, depth, rise: step, span, run, wing: 0, leg: 0, facing: 0,
    } }],
  };
  // Both exterior stairs have solid stock down to the raised datum.
  // Continue the respective approach under the whole flight, not merely
  // to the lowest riser, and meet the footing edge without overlapping it.
  const lip = depth / 2;
  const end = dock + sidewalkLap;
  const service = grocery && r("shop-spur", grocery.door, (end + lip) / 2, walk, end - lip);
  const x = doors.map(d => d.approach[0]);
  const ends = [...x.map(u => u - walk / 2), ...x.map(u => u + walk / 2), gate.joinX];
  const a = Math.min(...ends), b = Math.max(...ends);
  const shared = r("court-walk", (b + a) / 2, gate.z, b - a, walk);
  const landing = gate.z + walk / 2;
  const flights = doors.map((d, i) => {
    const tip = d.approach[1] - d.normal[1] * (panelApproachLead + .045);
    // Keep at least one corridor-width beside the step before the turn.
    // The signed pose and actual housing face must both fit the same bed.
    if (!(tip - landing >= 1 && -lip > tip)) return;
    return r("stair-" + i, d.approach[0], (-lip + landing) / 2, walk, -lip - landing);
  });
  if (flights.some(s => s === undefined)) return;
  const steps = flights.filter((s): s is Slot => s !== undefined);
  const strips = [footing, ...(service ? [service] : []), shared, ...steps];
  if (strips.some(p => p.width < 1 || p.depth < 1 || !dry(input, survey,
      corners(p.at, lot.yaw, p.width, p.depth))) ||
      (grocery && Math.abs(grocery.door) + walk / 2 > lot.pavingWidth / 2) ||
      x.some(u => Math.abs(u) + walk / 2 > lot.pavingWidth / 2)) return;


  if (!retail) {
    // A purely residential rear doorway must earn a useful courtyard, not a
    // long blind strip of paving. Leave the full stair bank and gable lane
    // clear, then place a green rest nook or small sand court in real free space.
    let edge = a + .16;
    const candidates: Array<readonly [number, number]> = [];
    for (const axis of [...x].sort((l, r) => l - r)) {
      const next = axis - walk / 2 - .24;
      if (next > edge) candidates.push([edge, next]);
      edge = Math.max(edge, axis + walk / 2 + .24);
    }
    if (b - .16 > edge) candidates.push([edge, b - .16]);
    candidates.sort((v, w) => (w[1] - w[0]) - (v[1] - v[0]));
    const gap = candidates.find(([l, r]) => r - l >= 4.45);
    if (!gap || -lip - landing < 4.15) return;
    const [left, right] = gap, span = Math.min(7.4, right - left);
    const u = (left + right) / 2;
    const family = span >= 6.25 && -lip - landing >= 5.05 &&
      (lot.context.cost ?? .42) * .32 + dice(input.map.seed, lot.id + ":inner-yard-programme") > .43;
    const rest = r("private-rest", u, landing + .96, span, 1.92);
    const place = (id: string, x: number, z: number, width: number, depth: number, kind: Kind, rise = step): Slot => ({
      id: dualFrontagePart(lot.id, id), at: offset(lot.at, lot.yaw, x, z),
      width, depth, step: rise, options: [kind], tightCrop: true,
    });
    const seats = span >= 5.65 ? [-1, 1].map(h => u + h * span * .245) : [u];
    const elements = seats.map((x, i) => place("private-seat-" + i, x, landing + 1.04, 2.54, 1.26,
      { classId: "bench", params: { shell: "wood", places: 2, armEnds: true, gap: 0 } }));
    const focus = family
      ? [r("private-sand-pad", u, landing + 3.12, 2.6, 2.4),
        place("private-sand", u, landing + 3.15, 2.1, 1.92, { classId: "sandpit", params: {
          width: 1.70, depth: 1.50, rim: .24, planks: 2, paired: false, ledge: .16, fill: .62, wear: .36,
        } })]
      : [-.24, .24].map((h, i) => place("private-green-" + i, u + span * h, landing + 2.76, 1.55, 1.26, {
        classId: "planter", providerId: "streetscape.planter",
        params: { width: 1.22, depth: .72, height: .32, round: false, wall: "wood", ribs: 0, bands: 1,
          density: .54, clumps: 5, spread: .08, growth: .28, flowering: .15, drop: .17 },
      }, 0));
    const yard = [rest, ...elements, ...focus];
    if (yard.some(p => !dry(input, survey, corners(p.at, lot.yaw, p.width, p.depth)))) return;
    return { offer: { ...offer, params }, buildingWidth, slots: [...strips, gate.slot, ...yard] };
  }

  // Small seating groups share a rear garden, not the live landing. Their
  // pitch, end and number depend on free space between the actual stairs.
  const sorted = [a, ...x].sort((m, n) => m - n).concat(b);
  const furniture: Slot[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const m = sorted[i - 1]!, n = sorted[i]!;
    if (n - m < 5.1 || furniture.length >= 3 || steps.some(f => f.depth < 2)) continue;
    // Independent seeded offsets stop wide rear paths looking like one kit.
    const u = (m + n) / 2 + .32 * (dice(input.map.seed, lot.id + ":rear-seat:" + i) - .5);
    const p = offset(lot.at, lot.yaw, u, landing + .88);
    if (!dry(input, survey, corners(p, lot.yaw, 2.6, 1.3))) continue;
    furniture.push({
      id: dualFrontagePart(lot.id, "seat-" + i), at: p, width: 2.6, depth: 1.3,
      turn: gate.side > 0 ? Math.PI : 0, options: [{ classId: "bench" }],
    });
  }
  return {
    offer: { ...offer, params }, buildingWidth,
    slots: [...strips, gate.slot, ...furniture],
  };
}

/** @param lot - Original address. @param slots - The full installed optional programme.
 * @returns An extra signed owner envelope only when the lane actually won the lease. */
export function dualFrontageBounds(lot: Parcel, slots: readonly Slot[]): Bounds | undefined {
  const end = slots.find(s => s.id === dualFrontagePart(lot.id, "side-return"));
  return end && boundsOf([lot.bounds.min, lot.bounds.max, ...corners(end.at, lot.yaw, end.width, end.depth)]);
}

/** @param lot - Original building address. @param slot - One proposed native route part.
 * @param asset - Actual carrier returned by the registered supplier.
 * @returns Whether its full physical stock can bear the planned transaction.
 * Asset failure always leaves the conventional shop and ordinary street in place.
 * Furniture is intentionally resolved later; it cannot buy or cancel pedestrian access. */
export function dualFrontageStockFits(lot: Parcel, slot: Slot, asset: Asset) {
  const { anchor, frontYaw, min, max, meshes, providerId } = asset;
  if (frontYaw || anchor?.x || anchor?.y || anchor?.z ||
      Math.max(Math.abs(min.x), Math.abs(max.x)) > slot.width / 2 + .0001 ||
      Math.max(Math.abs(min.z), Math.abs(max.z)) > slot.depth / 2 + .0001) return false;
  if (slot.id === lot.id) {
    if (providerId !== "russia.khrushchyovka") return false;
    const faces = meshes.flatMap(m => m.surfaces ?? []);
    const entries = faces.filter(f => f.part.endsWith(".core.entrance.door") && f.indexCount > 0);
    const shop = slot.options[0]?.params?.groundShop;
    const wantsShop = shop === "left" || shop === "right";
    return entries.length > 0 && entries.every(f => f.part.startsWith("rear.")) &&
      wantsShop === faces.some(f => f.part.startsWith("front.") && f.part.endsWith(".grocery.door.pane") && f.indexCount > 0);
  }
  return providerId === "base.public-paving" && meshes.some(m => m.material === "paving" && m.indices.length > 0);
}



