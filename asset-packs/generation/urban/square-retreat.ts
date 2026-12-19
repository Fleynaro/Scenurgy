import type { Asset, Context, PageInput, Surface } from "../contracts";
import { owner, pointInPolygon } from "../core";
import { reachesSidewalk } from "./court-access";
import type { Parcel } from "./frontage";
import { corners, occupies, offset, relative, sweep } from "./metric";
import type { streets } from "./network";
import { clearWalk, type Slot } from "./pockets";

/** @param c - Effective context at a real path or structure point.
 * @returns Whether this is a modern public site for a passive garden shelter. */
function publicSite(c: Context) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    c.landUse !== "industrial" && c.landUse !== "service" &&
    c.density !== 0 && (c.urbanDetail ?? 1) >= .64 && (c.industry ?? 0) < .35 && !(c.urbanRelief ?? 0);
}

/** @param lot - An already reserved district square, not an available building lot.
 * @param input - Effective controls and full protected land survey.
 * @param surface - Native ground and water, underlying the existing paving.
 * @param plan - Real signed street pieces.
 * @param slots - Original square stock, including its sole focus and existing approach.
 * @returns A backed, open-through shade hall and its seats, deferred until every
 * piece and the original slab certify. A memorial, café terrace, playground,
 * park path, lane or plantation cannot be converted into a building site. */
export function squareRetreat(
  lot: Parcel, input: PageInput, surface: Surface,
  plan: ReturnType<typeof streets>, slots: readonly Slot[],
) {
  const c = lot.context;
  if (!publicSite(c) || !lot.court || lot.exposed || lot.village || lot.width < 28 ||
      lot.density < .58 || (c.centrality ?? lot.centerScore) < .48 || lot.urbanity < .74) return;
  const slab = slots.find(s => s.id === lot.id + ":paving" && s.options[0]?.params?.layout === "square");
  const focus = slots.find(s => s.id.startsWith(lot.id + ":garden:") && s.id.endsWith(":destination") &&
    s.options[0]?.classId === "fountain");
  const rise = slab?.options[0]?.params?.rise;
  if (!slab || !focus || rise !== .23 || focus.step !== rise || focus.width < 6.7 || focus.depth < 6.7) return;
  const reach = lot.depth / 2 + clearWalk / 2;
  const mouth = offset(lot.at, lot.yaw, 0, reach);
  const near = relative(lot.at, lot.yaw, focus.at).z;
  const arrival = corners(offset(lot.at, lot.yaw, 0, (near + reach) / 2), lot.yaw, 2.3, reach - near);
  const lanes = [arrival];
  // Use only the actual trimmed return of this court. A nearby straight
  // frontage, neighbouring lane or theoretical shortest path is not a
  // grant to reach another site. The sidewalk gate checks both return tips.
  for (const exit of lot.returns) {
    const x = relative(lot.at, lot.yaw, exit.at).x;
    const lane = corners(offset(mouth, lot.yaw, x / 2, 0), lot.yaw, Math.abs(x), clearWalk);
    if (!reachesSidewalk(lot, lot, exit, lane, input, surface, plan)) continue;
    lanes.push(lane, corners(exit.at, lot.yaw, exit.width, exit.depth));
    break;
  }
  if (lanes.length === 1) return;
  const retreat = corners(focus.at, lot.yaw, focus.width, focus.depth);
  for (const boundary of [...lanes, retreat]) {
    const bearing = surface.bearing?.(boundary);
    if (!bearing || bearing.max - bearing.min > .02 || input.protectedLand?.(boundary) ||
        input.landUseOverlap?.(boundary, ["service", "industrial"]) ||
        boundary.some(p => !publicSite(input.contextAt(p)) || surface.waterAt(p) !== undefined)) return;
    // Long thin exclusions can bisect the accessible corridor without
    // covering one of its corners or the shelter's centre.
    for (const f of input.map.features) {
      if (f.kind !== "area" || !f.context || publicSite({ ...c, ...f.context })) continue;
      if (boundary.some(p => pointInPolygon(p, f.points))) return;
      let prior = f.points.at(-1);
      for (const p of f.points) {
        if (prior && occupies(boundary, sweep(prior, p, 0))) return;
        prior = p;
      }
    }
  }
  const broad = lot.depth >= 30;
  const width = broad ? 6.4 : 5.85, depth = broad ? 5.88 : 5.1;
  const hand = (c.cost ?? .48) >= .42 ? 1 : -1;
  const id = lot.id + ":square-retreat:";
  const shelter: Slot = {
    id: id + "trellis", at: focus.at, width, depth, step: rise, tightCrop: true, streetside: "square",
    options: [{ classId: "pergola", providerId: "public-space.pergola", params: {
      span: broad ? 5.3 : 4.8, depth: broad ? 4.75 : 4.05, height: 2.52, post: .19,
      bays: broad ? 2 : 1, eaves: .39, arch: broad ? .31 : .12,
      rafters: broad ? 12 : 9, laths: broad ? 19 : 16, shade: .76, screen: 0,
      supports: broad ? "timber" : "metal", roofing: "timber", trimEnds: broad,
      timber: broad ? 0x806244 : 0x9a7850, metal: 0x475354, wear: Math.round(34 * (1 - (c.cost ?? .48))) / 100,
    }}],
  };
  const seating: Slot[] = (broad ? [-1, 1] : [hand]).map(side => ({
    id: id + (side < 0 ? "west-seat" : "east-seat"), at: offset(focus.at, lot.yaw, side * (broad ? 1.78 : 1.7), 0),
    width: 1.06, depth: 3.14, step: rise, turn: -side * Math.PI / 2, tightCrop: true, streetside: "square",
    options: [{ classId: "bench", providerId: "streetscape.waiting-seats", params: { shell: "wood", places: 3, armEnds: true, gap: 0 } }],
  }));
  const home = owner(slab.at), replacements = [shelter, ...seating];
  // The roof and seats draw on the same owner as the pavilion floor.
  // Keep the entire optional campaign out of a split lot rather than
  // creating a roof dependency for a bench on another page.
  if (!replacements.every(s => { const p = owner(s.at); return p.x === home.x && p.z === home.z; })) return;
  return { focus, slab, replacements };
}

/** @param slot - The surveyed envelope, before render crop and stock yaw.
 * @param asset - Actual native geometry, including the anchor and lower bound.
 * @returns Whether this stock is genuine, fits, and starts on the floor plane. */
export function retreatStock(slot: Slot, asset: Asset) {
  if (!asset.meshes.some(m => m.indices.length > 0) ||
      asset.providerId !== slot.options[0]?.providerId ||
      Math.abs(asset.min.y - (asset.anchor?.y ?? 0)) > .002) return false;
  const turn = (slot.turn ?? 0) - (asset.frontYaw ?? 0);
  const at = offset({ x: 0, z: 0 },turn,-(asset.anchor?.x ?? 0),-(asset.anchor?.z ?? 0));
  return [asset.min.x, asset.max.x].every(x => [asset.min.z, asset.max.z].every(z => {
    const p = offset(at, turn, x, z);
    return Math.abs(p.x) <= slot.width * .5 + .0001 && Math.abs(p.z) <= slot.depth * .5 + .0001;
  }));
}
