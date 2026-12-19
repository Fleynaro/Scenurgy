import type { Asset, Context, PageInput, ResolveRequest, Surface } from "../contracts";
import { boundsOf, dice, owner } from "../core";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { innerYardStockFits } from "./inner-yard";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";
import { fitnessProviderId } from "./sports/fitness-stock";
import { courtFloor, gateWidth } from "./sports/stock";

type Section = { left: number; right: number; back: number; front: number };
type Build = (slot: Slot, kind: Kind, context: Context) => ResolveRequest;
const room = (x: number, z: number, w: number, d: number): Section =>
  ({ left: x - w / 2, right: x + w / 2, back: z - d / 2, front: z + d / 2 });
const intersects = (a: Section, b: Section, clearance = .08) =>
  a.left < b.right + clearance && a.right > b.left - clearance &&
  a.back < b.front + clearance && a.front > b.back - clearance;
const quantize = (v: number) => Math.floor(v * 20) / 20;

function parts(a: Asset) {
  const names = a.meshes.flatMap(m => m.surfaces ?? []).filter(s => s.indexCount > 0).map(s => s.part);
  return names.some(n => n.endsWith("access.walk.fitness")) &&
    names.some(n => n.endsWith("floor.training")) &&
    names.filter(n => n.includes("wearing.station.")).length === 2 &&
    (a.params.form === "strength" ? names.some(n => n.includes("pullup.secondary.crossbar")) :
      names.some(n => n.includes("assisted.balance.")));
}

/** A broader accepted education lease can choose an older-child activity
 * court rather than preschool equipment. Keep the building, family and
 * staff entrances, fences and planting. This never assigns another plot
 * or touches a road. Fit both providers and the complete layout first. */
export async function educationActivity(lot: Parcel, input: PageInput, surface: Surface,
    slots: readonly Slot[], base: ReadonlyMap<string, Asset>, request: Build) {
  if (lot.width < 34 || lot.depth < 34.75 || lot.context.region !== "russia" ||
      (lot.context.era && lot.context.era !== "modern") ||
      (lot.context.urbanDetail ?? 1) < .62 || (lot.context.density ?? lot.density) < .58 ||
      (lot.context.urbanRelief ?? 0) !== 0 || input.signal?.aborted) return;
  const prefix = lot.id + ":nursery:";
  const oldPlay = slots.find(s => s.id === prefix + "play");
  const oldLink = slots.find(s => s.id === prefix + "play-link");
  const main = slots.find(s => s.id === prefix + "walk");
  const staff = slots.find(s => s.id === prefix + "staff");
  const wing = base.get(prefix + "wing");
  if (!oldPlay || !oldLink || !main || !staff || wing?.providerId !== "russia.civic-commercial" ||
      !base.has(oldLink.id) || !base.has(main.id) || !base.has(staff.id) ||
      !base.has(prefix + "dome") || !base.has(prefix + "swing")) return;
  const { at, yaw } = lot;
  const toWorld = (x: number, z: number) => offset(at, yaw, x, z);
  const chosen = relative(at, yaw, oldPlay.at);
  const spoke = relative(at, yaw, oldLink.at);
  const side = chosen.x < 0 ? -1 : 1;
  const pick = (k: string) => dice(input.map.seed, lot.id + ":older-activity:" + k);
  const port = Math.abs(spoke.x) + oldLink.width / 2;
  const target = owner(at);
  const unchanged = [":play", ":play-link", ":swing", ":dome"].map(k => prefix.slice(0, -1) + k);
  // The outer steel courses already follow the measured lease boundary.
  // Their rectangular crop boxes include empty corners. The conservative
  // .84 m inner limit below is the real distance to their nearest node.
  const busy = slots.filter(s => !unchanged.includes(s.id) &&
    !s.id.startsWith(prefix + "fence:") && !s.id.startsWith(prefix + "screen:") &&
    s.id !== main.id).map(s => {
      const p = relative(at, yaw, s.at);
      return room(p.x, p.z, s.width, s.depth);
    });
  const bed = surface.groundAt(at);
  const clean = (b: Section) => {
    const centre = toWorld((b.left + b.right) / 2, (b.back + b.front) / 2);
    const poly = corners(centre, yaw, b.right - b.left, b.front - b.back);
    const supported = surface.bearing?.(poly);
    const p = owner(centre);
    return p.x === target.x && p.z === target.z &&
      b.left >= -lot.width / 2 + .84 && b.right <= lot.width / 2 - .84 &&
      b.back >= -lot.depth / 2 + .92 && b.front <= lot.depth / 2 - .92 &&
      !!supported && Math.max(Math.abs(supported.min - bed), Math.abs(supported.max - bed)) < .001 &&
      !input.protectedLand?.(poly) && !input.landUseOverlap?.(poly, ["industrial", "service"]) &&
      !input.reservations.some(x => x.id.startsWith("pin:") && touches(x.bounds, boundsOf(poly))) &&
      poly.every(q => input.contextAt(q).region === "russia" && surface.waterAt(q) === undefined && surface.wetDistance(q) > 1.5);
  };
  const broad = lot.width >= 37 && lot.depth >= 36;
  const depth = quantize(Math.min(lot.width / 2 - port - 1.14, broad ? 10.8 + .4 * pick("depth") : 10.15));
  const width = quantize(broad ? 11.3 + .55 * pick("width") : 10.45 + .2 * pick("width"));
  if (depth < 9.8 || width < 10.2) return;
  // Leave the real curb, entrance spine and any optional trees where they
  // were. A short relocation of the inner branch is cheaper than changing
  // the parcel geometry or pushing the play area into the waiting bay.
  for (const shift of [0, -.46, -.88, -.28]) {
    const z = spoke.z + shift, x = side * (port + depth / 2);
    const field = room(x, z, depth, width), arm = room(spoke.x, z, oldLink.width, gateWidth);
    if (![field, arm].every(b => clean(b) && !busy.some(o => intersects(o, b)))) continue;
    const kind = {
      classId: "fitness-ground", providerId: fitnessProviderId,
      params: { width, depth, form: broad ? "strength" : "balance", mirror: side < 0, trim: pick("rubber") < .48 },
    } satisfies Kind;
    const activity: Slot = { id: prefix + "school-activity", at: toWorld(x, z),
      width: depth, depth: width, turn: -side * Math.PI / 2, step: 0,
      tightCrop: true, options: [kind] };
    const bridge = { classId: "public-paving", providerId: "base.public-paving",
      params: { width: oldLink.width, depth: gateWidth, rise: courtFloor, skew: 0, side: 1 } } satisfies Kind;
    const access: Slot = { ...oldLink, at: toWorld(spoke.x, z), depth: gateWidth, options: [bridge] };
    const candidates = await Promise.all(([0, 1, 2] as const).map(async lod => {
      const [sports, way] = await Promise.all([activity, access].map(s =>
        input.resolve({ ...request(s, s.options[0]!, input.contextAt(s.at)), lod })));
      if (!sports || !way || sports.issue || way.issue || sports.asset.providerId !== fitnessProviderId ||
          !innerYardStockFits(activity, sports.asset) || !parts(sports.asset) ||
          !innerYardStockFits(access, way.asset) || Math.abs(sports.asset.min.y) > .002) return;
      return [sports.asset, way.asset] as const;
    }));
    if (candidates.some(p => !p)) continue;
    const [sports, way] = candidates[input.lod]!;
    const stock = new Map(base);
    for (const id of unchanged) stock.delete(id);
    stock.set(activity.id, sports); stock.set(access.id, way);
    return { slots: [...slots.filter(s => !unchanged.includes(s.id)), access, activity], stock };
  }
  return;
}
