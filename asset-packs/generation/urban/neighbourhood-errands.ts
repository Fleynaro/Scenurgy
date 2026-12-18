import type { Asset, Context, PageInput, ResolveRequest, Values, XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { corners, distance, interpolate, occupies, offset, relative, sweep } from "./metric";
import type { Kind, Slot } from "./pockets";
import { allocate } from "./projection";
import { attributedSite, localProgramme } from "./regional";

export const errandsTag = ":neighbourhood-errands:";
const rise = .23;
const eps = .00012;
const incompatible = ["industrial", "service"] as const;
const legacyChildren = new Set(["paving", "seat", "light", "bed", "tree", "bin", "billboard", "rack", "cycles"]);
type Request = (slot: Slot, kind: Kind, context: Context) => ResolveRequest;
type Plan = Readonly<{ slots: readonly Slot[]; stock: Map<string, Asset> }>;
type Patch = Readonly<{ x: number; z: number; width: number; depth: number }>;

/** @param c - Resolved authored axes. @returns Whether the ground may remain
 * public for everyday errands; this does not create development rights. */
function eligible(c: Context) {
  return c.region === "russia" && (!c.era || c.era === "modern") &&
    c.density !== 0 && c.centrality !== 0 && (c.urbanDetail ?? 1) >= .58 &&
    (c.landUse === undefined || c.landUse === "mixed" || c.landUse === "residential") &&
    (c.industry ?? 0) < .44 && !(c.urbanRelief ?? 0);
}

/** @param s - Occupancy envelope. @param asset - Actual native LOD geometry.
 * @returns A centred, grounded, bounded piece, never a nominal menu entry. */
function fits(s: Slot, asset: Asset, floor = false) {
  if (asset.anchor?.x || asset.anchor?.y || asset.anchor?.z || asset.frontYaw ||
      Math.abs(asset.min.y) > eps || !asset.meshes.some(m => m.indices.length > 0)) return false;
  const w = s.width / 2, d = s.depth / 2;
  const inside = Math.max(-asset.min.x, asset.max.x) <= w + eps &&
    Math.max(-asset.min.z, asset.max.z) <= d + eps;
  return inside && (!floor || (Math.abs(asset.max.y - rise) <= eps &&
    Math.abs(asset.min.x + w) <= eps && Math.abs(asset.max.x - w) <= eps &&
    Math.abs(asset.min.z + d) <= eps && Math.abs(asset.max.z - d) <= eps &&
    asset.meshes.some(m => m.material === "paving" && m.indices.length > 0)));
}

/** @param asset - Provider mesh. @param width - Promised actual opening.
 * @returns An indexed front jamb at floor level; an anonymous mass,
 * reverse-facing entrance or skin floating above the deck is not enough. */
function portal(asset: Asset, width: number) {
  const centre = Number(asset.params.depth) / 2;
  return asset.meshes.some(m => m.surfaces?.some(s => {
    if (!s.part.includes(".entry.frame") || !s.indexCount) return false;
    for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k++) {
      const n = Number(m.indices[k]) * 3;
      if (Math.abs(Number(m.positions[n])) < width && Math.abs(Number(m.positions[n + 1])) < .002 &&
          Number(m.positions[n + 2]) > centre - .17) return true;
    }
    return false;
  }));
}

/** @param lot - An established merchant address, not a vacant map pixel.
 * @param input - Signed immutable request. @param survey - Native street and site survey.
 * @param original - Its already planned ordinary retail entrance and broad deck.
 * @param request - Normal stock resolver entry. @returns A complete frontage,
 * or undefined to keep all former stock. A grocery provides a collection
 * and waiting side, while a hospitality front receives two seated tables.
 * Houses, playgrounds, civic venues, footway edges and all roads stay as they were. */
export async function neighbourhoodErrands(
  lot: Parcel, input: PageInput, survey: FuelSurvey, original: readonly Slot[], request: Request,
): Promise<Plan | undefined> {
  const { at, yaw, id, context } = lot, main = original[0], offer = main?.options[0];
  if (input.signal?.aborted || !main || main.id !== id || offer?.classId !== "commercial" || offer.params?.purpose !== "shop" ||
      offer.providerId && offer.providerId !== "buildings.commercial" || !eligible(context) ||
      !lot.kerbReach || lot.density < .58 || lot.urbanity < .73 || lot.roadWidth < 8.8 || lot.roadWidth > 13 ||
      lot.village || lot.court || lot.exposed || lot.ribbon || lot.green || lot.parkWalk || lot.bank ||
      lot.promenade || lot.quayAccess || lot.ribbonPocket || lot.estateGarden || lot.recreation ||
      lot.industrialCorner || lot.terraceCourt || lot.bench || lot.courtLink || lot.returns.length ||
      original.slice(1).some(s => s.gate || !legacyChildren.has(s.id.slice(id.length + 1)))) return;
  const slab = original.find(s => s.id === id + ":paving"), paving = slab?.options[0]?.params;
  if (!slab || paving?.rise !== rise || paving.layout !== undefined || slab.width < 23 ||
      Math.abs((main.step ?? 0) - rise) > eps) return;
  const position = relative(at, yaw, slab.at), end = position.z + slab.depth / 2;
  if (Math.abs(position.x) > eps || Math.abs(end - lot.depth / 2 - lot.verge - lot.kerbReach) > eps) return;
  const mouth = offset(at, yaw, 0, end);
  const road = servicedBy(survey.plan.pieces, survey.plan.heritage,
    offset(mouth, yaw, 0, lot.roadWidth / 2), yaw, lot.roadWidth, 24);
  const link = road?.route.links[0];
  if (!road || !link || road.route.tram?.length) return;
  const grid = relative(road.at, road.yaw, mouth);
  const section = allocate(link, (input.streetContextAt ?? input.contextAt)(road.at));
  const [a, b] = [road.route.nodes[link.from], road.route.nodes[link.to]];
  const level = survey.surface.groundAt(at);
  if (!a || !b || section.lanes !== 2 ||
      (grid.x < 0 ? section.walkLeft : section.walkRight) < 1.4 - eps ||
      Math.abs(Math.abs(grid.x) - link.width / 2) > eps ||
      Math.abs(road.at.y + a.y + .15 - level - rise) > eps || Math.abs(a.y - b.y) > eps ||
      Math.min(grid.z - a.z, b.z - grid.z) < 3.6) return;
  const boundary = corners(slab.at, yaw, slab.width, slab.depth);
  const base = survey.surface.bearing?.(boundary);
  if (!base || Math.max(Math.abs(base.min - level), Math.abs(base.max - level)) > .002 ||
      input.protectedLand?.(boundary) || input.landUseOverlap?.(boundary, incompatible) ||
      [at, mouth, ...boundary].some(p => !eligible(input.contextAt(p)) ||
        survey.surface.waterAt(p) !== undefined || Math.abs(survey.surface.urbanReliefAt?.(p) ?? 0) > eps)) return;
  // A thin explicit zero/detail/region strip can cut the site without
  // touching the building or any corner. Compare its real polygon, not AABB.
  const extent = boundsOf(boundary);
  for (const f of input.map.features) {
    if (f.kind !== "area" || !f.context || eligible({ ...context, ...f.context }) ||
        !touches(extent, boundsOf(f.points))) continue;
    if (boundary.some(p => pointInPolygon(p, f.points))) return;
    let prev = f.points.at(-1);
    for (const p of f.points) {
      if (prev && occupies(boundary, sweep(prev, p, 0))) return;
      prev = p;
    }
  }
  // Estimate demand only from nearby signed family parcels. Never count a
  // workshop, a projected house behind water, or a reserved green destination.
  const homes = new Set<string>();
  for (const raw of survey.lots ?? []) {
    if (raw.id === id || raw.source !== lot.source || distance(raw.at, at) > 116 || !raw.kerbReach ||
        raw.court || raw.parkWalk || raw.green || raw.estateGarden || raw.recreation || raw.industrialCorner ||
        raw.bench || raw.quayAccess || raw.bank || raw.promenade) continue;
    const site = attributedSite(raw, input);
    if (!eligible(site.context) || localProgramme(site, input.map.seed)?.classId !== "apartment" ||
        [.20, .4, .6, .8].some(t => survey.surface.waterAt(interpolate(at, site.at, t)) !== undefined)) continue;
    homes.add(raw.id);
    if (homes.size >= 7) break;
  }
  if (homes.size < 3) return;

  // Preserve the actual merchant shell and sign, including its body height
  // and skyline recipe. Semantic programme follows the existing front;
  // a cafe must not be outvoted by the relief style or another seed's shop.
  const requestBody = request(main, offer, context);
  const stock = new Map<string, Asset>();
  let role: "retail" | "hospitality" | undefined, maxDoor = 0, front = -Infinity;
  for (const lod of [0, 1, 2] as const) {
    const hit = await input.resolve({ ...requestBody, lod });
    if (hit.issue || hit.asset.providerId !== "buildings.commercial" || hit.asset.params.purpose !== "shop" ||
        hit.asset.frontYaw || hit.asset.anchor?.x || hit.asset.anchor?.y || hit.asset.anchor?.z) return;
    const v = hit.asset, door = Number(v.params.doorWidth), current = v.params.groundUse;
    if ((current !== "retail" && current !== "hospitality") || role && current !== role ||
        !Number.isFinite(door) || door < 1.4 || !portal(v, door) ||
        Math.max(-v.min.x, v.max.x) > main.width / 2 + eps ||
        Math.max(-v.min.z, v.max.z) > main.depth / 2 + eps) return;
    maxDoor = Math.max(maxDoor, door);
    front = Math.max(front, v.max.z);
    role = current;
    if (lod === input.lod) stock.set(id, v);
  }

  const pick = (tag: string) => dice(input.map.seed, id + errandsTag + tag);
  const cafe = role === "hospitality";
  const seam = Math.ceil((front + .10) * 1000) / 1000;
  const outside = Math.round((end - 1.45) * 1000) / 1000;
  const depth = outside - seam;
  const h = Math.max(cafe ? 1.8 : 1.65, (maxDoor + .8) / 2);
  if (depth < (cafe ? 2.66 : 2.16) || seam > lot.depth / 2 + .75) return;
  const z = (seam + outside) / 2;
  const w = Math.min(slab.width / 2 - h - .72, cafe ? 6.1 : 7.0);
  if (w < 5.86) return;
  const hand = pick("organisation") < .50 ? -1 : 1;
  const prefix = id + errandsTag, nearest = position.z - slab.depth / 2;
  const offerAt = (name: string, p: Patch, option: Kind, floor = false): Slot => ({
    id: prefix + name, at: offset(at, yaw, p.x, p.z), width: p.width, depth: p.depth, tightCrop: true,
    ...(floor ? {} : { step: rise }), options: [option],
  });
  const result: Slot[] = [main];
  const laid: Patch[] = [], placed: Patch[] = [];
  function deck(name: string, x: number, a: number, b: number, width: number) {
    const d = b - a;
    const patch = { x, z: (a + b) / 2, width, depth: d };
    laid.push(patch);
    result.push(offerAt(name, patch,
      { classId: "public-paving", providerId: "base.public-paving", params: { width, depth: d, rise, side: 1, skew: 0 } }, true));
  }
  function fixture(name: string, kind: string, providerId: string, x: number, u: number, width: number, d: number,
    params: Values) {
    const patch = { x, z: u, width, depth: d };
    placed.push(patch);
    result.push(offerAt(name, patch, { classId: kind, providerId, params }));
  }
  function bench(name: string, x: number, u: number, places: number) {
    fixture(name, "bench", "streetscape.waiting-seats", x, u, 2.22, .76,
      { places, width: .49, gap: 0, depth: .43, rake: 9, shell: "wood", armStep: 0, armEnds: false, back: .35 });
  }
  function bin(name: string, x: number, u: number) {
    fixture(name, "litter-bin", "streetscape.litter-bin", x, u, .70, .70,
      { units: 1, radius: .21, height: .72, hood: false, overhang: 1.08, wallStock: "metal" });
  }
  function planter(name: string, x: number, u: number) {
    fixture(name, "planter", "streetscape.planter", x, u, 1.25, .92,
      { width: .98, depth: .68, height: .38, round: false, wall: "stone", ribs: 0, bands: 0,
        stone: 0x8c8981, clumps: 6, blades: 4, flowering: .14, leaf: 0x647354 });
  }
  // Four walkable areas at a common datum. The outer strip keeps its prior
  // full frontage width and the door has a clear path through the middle.
  deck("bearing", 0, nearest, seam, slab.width);
  deck("public-edge", 0, outside, end, slab.width);
  deck("door-walk", 0, seam, outside, 2 * h);
  for (const side of [-1, 1]) {
    const serving = side === hand;
    const room = cafe && !serving ? w - .70 : w;
    const x = side * (h + room / 2);
    deck(cafe ? (serving ? "seating-terrace" : "quiet-terrace") : (serving ? "collection" : "short-wait"),
      x, seam, outside, room);
    if (cafe) {
      fixture(serving ? "table-arrival" : "table-quiet", "park-table", "streetscape.park-table",
        side * (h + 2.05), z, 2.62, Math.min(2.56, depth - .10), {
          seats: serving ? 4 : 3, radius: .44, seatGap: .36, back: true,
          shade: false, spread: 1.20, height: 2.14,
        });
      planter(serving ? "entrance-leaves" : "quiet-leaves", side * (h + room - .69), z + .59);
      bin(serving ? "table-bin" : "quiet-bin", side * (h + room - .58), z - .47);
    } else if (serving) {
      // Two real independently usable rack positions with the entire
      // turning/queue strip left in front, not paint across the door.
      for (const n of [0, 1])
        fixture("rack-" + n, "cycle-rack", "streetscape.cycle-rack", side * (h + 1.23 + n * 2.15),
          seam + .73, 1.95, 1.31, { hoops: 3, depth: .74, spacing: .66, tie: .36, reflective: false });
      planter("queue-leaves", side * (h + room - .69), z);
    } else {
      bench("short-seat-1", side * (h + 1.42), seam + .66, 3);
      bench("short-seat-2", side * (h + 3.67), seam + .66, 2);
      planter("wait-leaves", side * (h + room - .70), z + .48);
      bin("wait-bin", side * (h + room - .64), z - .54);
    }
  }

  // The actual stock must fit an independently supported, unoccupied patch.
  // An envelope may not silently borrow space in the through-walk or happen
  // to touch the correct surface at just one point.
  if (placed.some((p,i) => !laid.some(b => Math.abs(b.x-p.x)+p.width/2 <= b.width/2-eps &&
      Math.abs(b.z-p.z)+p.depth/2 <= b.depth/2-eps) || placed.slice(i+1).some(q =>
      Math.abs(q.x-p.x) < (q.width+p.width)/2+eps && Math.abs(q.z-p.z) < (q.depth+p.depth)/2+eps))) return;
  const parcel = owner(at);
  if (result.some(s => {
    const p = owner(s.at);
    return p.x !== parcel.x || p.z !== parcel.z;
  })) return;
  for (const s of result.slice(1)) {
    const o = s.options[0]!;
    const asked = request(s, o, input.contextAt(s.at));
    for (const lod of [0, 1, 2] as const) {
      const verified = await input.resolve({ ...asked, lod });
      if (verified.issue || verified.asset.providerId !== o.providerId ||
          !fits(s, verified.asset, o.classId === "public-paving")) return;
      if (lod === input.lod) stock.set(s.id, verified.asset);
    }
  }
  return { slots: result, stock };
}
