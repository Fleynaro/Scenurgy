import type { Asset, Context, PageInput, XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { regionalOffer } from "../resolver/regional";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { courtTrees } from "./garden";
import { villageWall } from "./garden-wall";
import { innerYardStockFits } from "./inner-yard";
import { collectorWidth } from "./interchange";
import { corners, distance, interpolate, occupies, offset, relative, sweep } from "./metric";
import type { Kind, Slot } from "./pockets";
import { withoutPosts } from "./private-boundary";
import { allocate } from "./projection";
import { attributedSite, localProgramme } from "./regional";

const gateHalf = 1.7;
const staffGate = 1.34;
const walkHalf = 1.3;

/** @param c - Full local requirements, including explicit zeroes.
 * @param lot - Existing civic frontage. No recategorisation of employment
 * land, sparse settlements, protected gardens or sloping terraces. */
function admitted(c: Context, lot: Parcel) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.density ?? lot.density) > .53 && (c.urbanDetail ?? 1) >= .55 &&
    (c.industry ?? 0) < .35 && c.centrality !== 0 && !(c.urbanRelief ?? 0);
}

/** @param lot - Already selected civic programme, not a new residential lease.
 * @param input - Read the address underneath each neighbouring frontage.
 * @param survey - The same signed set of occupied parcels as the owner.
 * @returns Estimated local demand and its direction, before dimensions or
 * randomisation. Count each nearby apartment address once, not each mesh.
 * A suitable rectangle without families remains its original civic use. */
function catchment(lot: Parcel, input: PageInput, survey: FuelSurvey) {
  if (lot.townGrain !== "estate" || !survey.lots || !admitted(lot.context, lot)) return;
  const addresses = new Set<string>();
  let west = 0, east = 0;
  for (const raw of survey.lots) {
    if (raw.id === lot.id || addresses.has(raw.id) || distance(raw.at, lot.at) > 80) continue;
    const site = attributedSite(raw, input);
    const c = site.context;
    if (site.village || site.green || site.recreation || site.parkWalk || site.estateGarden ||
        c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
        c.landUse === "service" || c.landUse === "industrial" || c.density === 0) continue;
    const home = localProgramme(site, input.map.seed)?.providerId;
    if (home !== "russia.khrushchyovka" && home !== "russia.brezhnevka" && home !== "russia.stalinka") continue;
    // A planted bank is local; a housing estate across the water is not.
    if ([.2, .4, .6, .8].some(t => survey.surface.waterAt(interpolate(lot.at, site.at, t)) !== undefined)) continue;
    addresses.add(site.id);
    if (relative(lot.at, lot.yaw, site.at).x < 0) west++;
    else east++;
  }
  // A single row of offices beside a few isolated houses is not an
  // estate catchment. Require residential frontages on both banks of the
  // projected gate axis, not merely a high density painted on one plot.
  return addresses.size >= 4 && west && east ? { west, east, blocks: addresses.size } : undefined;
}

/** @param lot - Surveyed civic footprint, positive Z towards its street.
 * @param input - Normal uncut drawing, not just near-camera obstacles.
 * @param survey - Signed approaches and elevation from the road owner.
 * @returns End of the pedestrian link. A road or a plot alone is insufficient:
 * require a walk on this bank, outside its junction and any competing leases. */
function sidewalk(lot: Parcel, input: PageInput, survey: FuelSurvey) {
  const { at, yaw, width, depth, roadWidth } = lot;
  if (lot.townGrain !== "estate" || lot.village || lot.court || lot.exposed || lot.green ||
      lot.bench || lot.returns.length || lot.ribbon || lot.linkHouse || lot.recreation ||
      lot.courtLink || lot.promenade || lot.terraceCourt || lot.parkWalk || lot.quayAccess ||
      !lot.kerbReach || roadWidth < 8.8 || roadWidth >= collectorWidth || lot.urbanity < .77 ||
      width < 33 || depth < 32 || !admitted(lot.context, lot)) return;
  const setback = lot.verge + lot.kerbReach;
  const end = depth / 2 + setback;
  const mouth = offset(at, yaw, 0, end);
  const road = servicedBy(survey.plan.pieces, survey.plan.heritage,
    offset(mouth, yaw, 0, roadWidth / 2), yaw, roadWidth, collectorWidth);
  const link = road?.route.links[0];
  if (!road || !link) return;
  const street = input.streetContextAt ?? input.contextAt;
  const section = allocate(link, street(road.at));
  const walk = Math.sin(road.yaw - yaw) < 0 ? section.walkLeft : section.walkRight;
  const p = relative(road.at, road.yaw, mouth);
  const [a, b] = road.route.nodes;
  if ((walk ?? 0) < 1.4 || !a || !b || Math.abs(Math.abs(p.x) - roadWidth / 2) > .0001 ||
      Math.min(p.z - a.z, b.z - p.z) < 4 || !admitted(street(mouth), lot)) return;

  const polygon = corners(offset(at, yaw, 0, setback / 2), yaw, width, depth + setback);
  const bounds = boundsOf(polygon);
  const level = survey.surface.bearing?.(polygon);
  if (!level || Math.max(Math.abs(level.min - 5), Math.abs(level.max - 5)) > .001 ||
      input.landUseOverlap?.(polygon, ["service", "industrial"]) ||
      input.protectedLand?.(polygon) || input.reservations.some(r => touches(r.bounds, bounds))) return;
  const probes = [at, ...polygon, mouth, offset(mouth, yaw, -walkHalf, 0), offset(mouth, yaw, walkHalf, 0)];
  if (probes.some(q => !admitted(input.contextAt(q), lot) || survey.surface.waterAt(q) !== undefined)) return;
  // Crossing a narrow painted exclusion between probes also vetoes the
  // whole compound. Its fence must not cut an editor's retained passage.
  for (const f of input.map.features) {
    if (f.kind !== "area" || !f.context || admitted({ ...lot.context, ...f.context }, lot) ||
        !touches(bounds, boundsOf(f.points))) continue;
    if (polygon.some(q => pointInPolygon(q, f.points))) return;
    let prev = f.points.at(-1);
    for (const q of f.points) {
      if (prev && occupies(polygon, sweep(prev, q, 0))) return;
      prev = q;
    }
  }
  // Check both ends of the second arrival against the *same* measured
  // sidewalk. A junction or a corner that clips one gate leaves the other
  // bank eligible. This slot serves a trolley, never a new vehicle cut.
  const serves = (x: number) => [-1, 0, 1].every(dx => {
    const point = offset(mouth, yaw, x + dx, 0);
    const local = relative(road.at, road.yaw, point);
    return Math.abs(Math.abs(local.x) - roadWidth / 2) <= .0001 &&
      Math.min(local.z - a.z, b.z - local.z) >= 1.6 &&
      admitted(street(point), lot) && survey.surface.waterAt(point) === undefined;
  });
  return { end, serves };
}

/** @param lot - Uncut boundaries before projecting stock to a crop.
 * @param finish - One local supplier for the entire enclosure.
 * @param service - Signed offset of the staff entrance and side walk.
 * @returns The long boundary and a separate front rail between the two
 * openings. Each new course keeps its first pier after native validation. */
function enclosure(lot: Parcel, finish: number, service: number): Slot[] {
  const half = lot.width / 2 - .48, front = lot.depth / 2 - .65, back = -lot.depth / 2 + .55;
  const left = service < 0 ? service - staffGate : -gateHalf;
  const right = service > 0 ? service + staffGate : gateHalf;
  const metal = villageWall(3.2, false, finish);
  const slots: Slot[] = [];
  const course = (key: string, first: number, turns: XZ[]) => {
    let prev = { x: first, z: front };
    const feet = [prev];
    for (const point of turns) {
      const count = Math.ceil(distance(prev, point) / 3.2);
      for (let j = 1; j <= count; j++) feet.push(interpolate(prev, point, j / count));
      prev = point;
    }
    for (let i = 0; i < feet.length - 1; i += 5) {
      const run = feet.slice(i, i + 6);
      const { min, max } = boundsOf(run);
      const x = (min.x + max.x) / 2, z = (min.z + max.z) / 2;
      slots.push({
        id: lot.id + ":nursery:" + key + ":" + String(i / 5), at: offset(lot.at, lot.yaw, x, z),
        width: max.x - min.x + .44, depth: max.z - min.z + .44, step: 0, tightCrop: true,
        options: [{ ...metal, params: {
          ...metal.params, height: 1.57, fill: .18, pickets: 14, pointed: 0, arch: 0,
          survey: JSON.stringify(run.map(q => [q.x - x, 0, q.z - z])),
        } }],
      });
    }
  };
  course("fence", left, [
    { x: -half, z: front }, { x: -half, z: back }, { x: half, z: back },
    { x: half, z: front }, { x: right, z: front },
  ]);
  const hand = Math.sign(service);
  course("screen", hand * gateHalf, [{ x: service - hand * staffGate, z: front }]);
  return slots;
}

/** @param lot - Automatic unpinned civic stock in a panel neighbourhood.
 * @param input - Immutable seed and regional requirements.
 * @param survey - Native street survey. @param rise - Existing sidewalk height.
 * @returns A two-storey nursery around a pedestrian spine. A low school
 * wing fronts the play yard, not the kerb. Play and the waiting trellis
 * can trade sides; neither activity ever occupies the entrance axis. */
export function nurseryCourt(lot: Parcel, input: PageInput, survey: FuelSurvey, rise: number) {
  if (rise !== .23) return;
  const demand = catchment(lot, input, survey);
  if (!demand) return;
  const access = sidewalk(lot, input, survey);
  if (!access) return;
  const { end, serves } = access;
  const prefix = lot.id + ":nursery:";
  const pick = (key: string) => dice(input.map.seed, prefix + key);
  const half = lot.depth / 2;
  // Keep the outer bay inside the rail and allow 1.4 m between the two
  // courts. First fit the staff path, then choose among valid bay modules.
  // Preserve the public approach nearer the family side of the block.
  const capacity = Math.min(3.5, (lot.width - 2.6) / 9);
  const choices = [3.25, 3.3, 3.35, 3.4, 3.45, 3.5].filter(w => w <= capacity);
  const left = choices.filter(w => serves(-4 * w)), right = choices.filter(w => serves(4 * w));
  if (!left.length && !right.length) return;
  const east = !right.length || (left.length > 0 && (demand.east > demand.west ||
    (demand.east === demand.west && pick("play-side") < .5)));
  const options = east ? left : right;
  const bayWidth = options[Math.floor(pick("bay") * options.length)];
  if (bayWidth === undefined) return;
  const side = east ? 1 : -1;
  const service = -side * 4 * bayWidth;
  const groups = demand.blocks >= 6 && lot.width >= 36;
  const wall = -half + 14;
  const make = (key: string, x: number, z: number, width: number, depth: number,
    option: Kind, turn = 0, step = rise): Slot => ({
    id: prefix + key, at: offset(lot.at, lot.yaw, x, z), width, depth, step, turn,
    options: [option], tightCrop: true,
  });
  const slots: Slot[] = [{
    ...make("wing", 0, wall - 5.5, 9 * bayWidth + 2.3, 16, {
      ...regionalOffer("civic"), params: {
        streetUse: "civic", upperUse: "civic", floors: 2, bays: 7, endBays: 3, bayWidth, depth: 11,
        groundHeight: 3.65, storeyHeight: 3.25, eastBays: east ? 0 : 1, westBays: east ? 1 : 0, forecourt: 0, yard: 0,
        entranceOffset: 0, entrancePeriod: 4, plinth: .4, landing: 1.31, tread: .33, step: .16,
        canopy: 1.75, canopyWidth: 1.45, postRadius: 0, screenWidth: 0, finEvery: 0, cooling: 0,
        liftBays: 0, finish: pick("wall") < .43 ? "brick" : "plaster",
      },
    }, 0, 0), horizonMass: true,
  }];
  // A flush, unsheared return has no second 12 mm bevel at a shared edge.
  // The street itself retains its own kerb. Do not move that public bank.
  const pave = (key: string, x: number, z: number, width: number, depth: number) =>
    make(key, x, z, width, depth, { classId: "public-paving", params: { width, depth, rise, side: 1, skew: 0 } }, 0, 0);
  // Put two flush transverse spurs against the edges, not layered over
  // the walk. The gate-to-porch line is continuous all the way to the bank.
  const station = wall + (half - wall) * (.45 + pick("offset") * .035);
  // On longer sites stagger the branches; the waiting room can be nearer
  // the gate or the school. Neither option uses the equipment's footprint.
  const shift = Math.min(1.9, .55 + (lot.depth - 32) * .34);
  const lounge = station + (pick("near-gate") < .54 ? shift : -shift);
  const front = half - .65;
  const playWidth = groups ? 9.6 : 8.4;
  const play = side * (5 + playWidth / 2), shade = -side * 8.2;
  const restored = pick("repair") < .25 + .59 * (lot.context.cost ?? .44);
  const enamel = { frame: "metal", metal: restored ? 0x32649b : 0x567480,
    trim: restored ? 0xe6b33e : 0xb5995d, wear: restored ? .09 : .47 };
  slots.push(
    pave("walk", 0, (end + wall) / 2, 2 * walkHalf, end - wall),
    pave("staff", service, (end + wall) / 2, 2, end - wall),
    pave("play-link", side * (walkHalf + 5) / 2, station, 5 - walkHalf, 2),
    pave("shade-link", -side * (walkHalf + 5) / 2, lounge, 5 - walkHalf, 2),
    pave("play", play, station, playWidth, 7.6),
    pave("waiting", shade, lounge, 6.4, 6.2),
    pave("arrival", -side * (walkHalf + 1.8), front - 2, 3.6, 3.4),
    make("cycles", -side * 4, front - 2, 1.55, 2.8, { classId: "cycle-rack",
      params: { hoops: 3, depth: .72, spacing: .71, stripe: 0, tie: 0 } }, side * Math.PI / 2),
    // Where more families share a broader yard, turn a double swing
    // crossways on the rear half and keep climbing on the front half.
    // On the short site keep the full swing arc on the outer edge.
    make("swing", play + side * (groups ? 1.05 : 2), station - (groups ? 1.77 : 0),
      groups ? 4.8 : 2.6, groups ? 3.5 : 4.8, { classId: "swing",
      params: { ...enamel, seats: groups ? 2 : 1, width: .53, gap: .52, height: 2.23, spread: .86,
        back: .24, swing: 0, seatStock: restored ? "pad" : "timber" } }, groups ? side * Math.PI / 2 : 0),
    make("dome", play - side * .86, station + (groups ? 1.64 : 1.12), 2.8, 2.8, { classId: "climbing-frame",
      params: { ...enamel, radius: 1.09, height: 1.49, sides: 8, tiers: 3, alternate: true } }),
    make("trellis", shade, lounge, 5.7, 5.6, { classId: "pergola", params: {
      span: 4.3, depth: 4.4, height: 2.32, bays: 2, screen: 12, eaves: .32, arch: .12,
      supports: "metal", roofing: "timber", metal: enamel.metal, wear: enamel.wear,
    } }, side * Math.PI / 2),
    make("seat", shade - side * 1.05, lounge, 1.4, 3, { classId: "bench",
      params: { shell: "wood", places: 3, armEnds: true, gap: 0 } }, side * Math.PI / 2),
    ...enclosure(lot, pick("rail"), service),
  );
  // A planted setback screens the play court from traffic. Reserve the
  // complete native crown, not just the trunk: the play area and arrival
  // apron must still be clear at every LOD. Nothing is planted in paving.
  for (const sign of [-1, 1]) {
    const gap = front - (sign === side ? station + 3.8 : lounge + 3.1);
    const middle = front - gap / 2;
    const tree = offset(lot.at, lot.yaw, sign * 8.15, middle);
    if (gap >= 4.55 && input.contextAt(tree).plantCover !== 0) {
      slots.push({ id: prefix + "green:tree:" + String(sign), at: tree, step: 0,
        width: 4.7, depth: 4.2, options: courtTrees(pick("crown-" + String(sign)) < .57, 1.3, true) });
    }
    // The staff walk occupies the outer planting bed on the waiting side.
    if (sign !== side) continue;
    for (const x of [3.77, 12.62]) {
      const bush = make("green:bush:" + String(sign * x), sign * x, middle + .83 * (pick("bed-" + String(sign * x)) - .5),
        3.3, 3.1, { classId: "shrub", params: {
          height: x < 5 ? .65 : .94, radius: .81, depth: .79, lean: .04, variation: .22,
        } }, 0, 0);
      if (input.contextAt(bush.at).plantCover !== 0) slots.push(bush);
    }
  }
  const page = owner(lot.at);
  return slots.every(slot => {
    const placed = owner(slot.at);
    return placed.x === page.x && placed.z === page.z && admitted(input.contextAt(slot.at), lot);
  }) ? slots : undefined;
}

/** @param slot - One mandatory part of the compound. @param asset - Its real
 * resolved stock. @returns Only certified stock, cropped after certification.
 * Adjacent fence batches share their corner pier and cannot double-book it. */
export function nurseryStock(slot: Slot, asset: Asset): Asset | undefined {
  if (!innerYardStockFits(slot, asset)) return;
  const kind = slot.options[0]?.classId;
  if (kind === "commercial" && (asset.providerId !== "russia.civic-commercial" ||
      asset.params.floors !== 2 || asset.params.upperUse !== "civic" ||
      new Set(asset.meshes.flatMap(m => (m.surfaces ?? [])
        .filter(s => s.part.includes(".portal.stoop")).map(s => s.part.split(".portal.stoop")[0]))).size !== 2)) return;
  if (kind !== "fence") return asset;
  if (asset.providerId !== "streetscape.fence") return;
  if (slot.id.endsWith(":fence:0") || slot.id.endsWith(":screen:0")) return asset;
  const meshes = asset.meshes.map(m => withoutPosts(m, [0])).filter(m => m !== undefined);
  return meshes.length ? { ...asset, meshes } : undefined;
}
