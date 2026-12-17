import type { Asset, Context, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { innerYardPocket } from "./inner-yard";
import { corners, offset, relative } from "./metric";
import { ENTRY_PATH_LIGHT, entryPathStock } from "./panel-light";
import type { Slot } from "./pockets";

const mount = 0.235;
const edge = 0.5;
const clearHalfWalk = 1;
const blocked = ["industrial", "service"] as const;
export const innerYardLight = ":inward-block:evening:";

const eligible = (c: Context) => c.region === "russia" &&
  (c.era === undefined || c.era === "modern") && c.density !== 0 &&
  (c.urbanDetail ?? 1) >= 0.72;

/** A single quiet street-light family with two coordinated stations: the
 * illuminated edge of the approach, and the opposite seat shoulder. Both
 * are beyond the end of the vehicle lane. No socket earns a paved spur. */
export function innerYardLightSlots(
  lot: Parcel, input: PageInput, surface: Surface, slots: readonly Slot[], stock: ReadonlyMap<string, Asset>,
): Slot[] {
  if (input.lod === 2 || !eligible(lot.context)) return [];
  const root = lot.id + innerYardPocket;
  // This is the completed native recess, not merely a vacant green plot.
  const pad = slots.find(s => s.id === root + "play-surface");
  const walk = slots.find(s => s.id === root + "walk");
  const equipment = slots.find(s => s.id === root + "play-equipment");
  const seat = slots.find(s => s.id === root + "seat");
  if (!(pad && walk && equipment && seat) ||
      ![pad, walk, equipment, seat].every(s => stock.has(s.id))) return [];
  const slab = stock.get(pad.id);
  if (!slab || slab.providerId !== "base.public-paving" ||
      Math.abs(slab.max.y - Number(pad.options[0]?.params?.rise)) > 1e-4) return [];
  const y = surface.groundAt(pad.at) + slab.max.y;
  if (!Number.isFinite(y)) return [];

  const site = relative(lot.at, lot.yaw, pad.at);
  const outer = site.x > 0 ? 1 : -1;
  const x = pad.width / 2 - edge;
  if (x - mount <= clearHalfWalk + 0.25) return [];
  const page = owner(pad.at);
  const home = owner(lot.at);
  if (page.x !== home.x || page.z !== home.z) return [];
  const clear = (p: XZ, protectedSlot: Slot) => {
    const q = relative(protectedSlot.at, lot.yaw, p);
    return Math.abs(q.x) >= protectedSlot.width / 2 + mount + 0.27 ||
      Math.abs(q.z) >= protectedSlot.depth / 2 + mount + 0.27;
  };
  const phases = [
    { id: "approach", x: outer * x, z: pad.depth / 2 - 0.81 },
    { id: "seat", x: -outer * x, z: -pad.depth / 2 + 1.49 },
  ];
  const out: Slot[] = [];
  for (const s of phases) {
    const p = offset(pad.at, lot.yaw, s.x, s.z);
    const patch = corners(p, lot.yaw, 2 * mount, 2 * mount);
    const bound = boundsOf(patch);
    if (!eligible(input.contextAt(p)) ||
        patch.some(p => {
          const place = owner(p);
          return place.x !== page.x || place.z !== page.z || !eligible(input.contextAt(p)) ||
            surface.waterAt(p) !== undefined || Math.abs(surface.groundAt(p) + slab.max.y - y) > 1e-3;
        }) ||
        ![walk, equipment, seat].every(s => clear(p, s)) ||
        input.protectedLand?.(patch) || input.landUseOverlap?.(patch, blocked) ||
        input.reservations.some(r => touches(r.bounds, bound))) return [];
    out.push({
      id: lot.id + innerYardLight + s.id, at: p, width: 2 * mount, depth: 2 * mount, y,
      streetside: "square",
      options: [{ classId: ENTRY_PATH_LIGHT, providerId: "streetscape.street-light", params: entryPathStock }],
    });
  }
  return out;
}

/** Commit only the true emitting stock, resting on the finished slab. A
 * provider rejection does not replace the published court or other lamps. */
export function seatInnerYardLight(slot: Slot, asset: Asset): Slot | undefined {
  if (slot.y === undefined || asset.providerId !== "streetscape.street-light" ||
      Math.max(Math.abs(asset.min.x), Math.abs(asset.max.x), Math.abs(asset.min.z), Math.abs(asset.max.z)) > mount ||
      Math.abs(asset.anchor?.x ?? 0) > 1e-5 || Math.abs(asset.anchor?.z ?? 0) > 1e-5 ||
      Math.abs(asset.frontYaw ?? 0) > 1e-5 || !asset.meshes.some(m => (m.emission ?? 0) > 0)) return undefined;
  return { ...slot, y: slot.y + (asset.anchor?.y ?? 0) - asset.min.y };
}
