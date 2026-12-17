import type { Asset, Context, PageInput, Surface, XZ } from "../contracts";
import { dice, owner } from "../core";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";

/** Final part of a residential compound: the original signed return/drive
 * survives, and the new play pocket borrows no public or neighbour land. */
export const innerYardPocket = ":inward-block:pocket:";
const passWidth = 2;
const excluded = ["industrial", "service"] as const;
type Box = { x: number; z: number; width: number; depth: number };

const overlap = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 1e-5 &&
  Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - 1e-5;

/** Native street edition belongs to stock, never to the partition or its
 * safety envelope; the same lease can use a different country's suppliers. */
export function innerPlayStock(context: Context, seed: number, key: string, width: number, depth: number): Kind {
  const maintained = dice(seed, key + ":upkeep") < 0.28 + 0.58 * (context.cost ?? 0.44);
  const local = context.region === "russia" ? {
    frame: "metal", metal: maintained ? 0x32649b : 0x567480,
    trim: maintained ? 0xe6b33e : 0xb5995d, wear: maintained ? 0.09 : 0.47,
  } : {};
  // Families with small children can use a quiet boarded pit on a tight
  // pad. A slide also needs a usable approach AND exit, so only consider it
  // where the actual measured play recess leaves two free landing zones.
  // Independent seeded draws change the physical programme, not just paint.
  if (context.region === "russia" && context.era === "modern" && (context.urbanDetail ?? 1) >= .65) {
    const draw = dice(seed, key + ":family-programme");
    const small = width < 5.2, extent = depth >= 9.18;
    const quiet = (small ? .36 : .23) + .08 * (1 - (context.cost ?? .44));
    const slide = width >= 4.85 && extent ? .28 + .10 * (context.cost ?? .44) : 0;
    if (draw < quiet) return { classId: "sandpit", params: {
      width: small ? 1.74 : 2.16, depth: extent ? 2.08 : 1.64,
      rim: small ? .24 : .29, planks: maintained ? 2 : 3, paired: !small, ledge: .20,
      fill: maintained ? .74 : .58, wear: maintained ? .10 : .42,
    }};
    if (draw < quiet + slide) return { classId: "play-slide", params: {
      width: small ? .48 : .56, deck: small ? .70 : .94, run: small ? 1.54 : 1.89,
      ladder: small ? .37 : .49, rungs: small ? 3 : 4, rail: small ? .46 : .54,
      timberDeck: !maintained, paint: maintained ? 0x426e69 : 0x687a72,
      wear: maintained ? .09 : .41,
    }};
  }
  if (dice(seed, key + ":activity") < 0.58) return {
    classId: "climbing-frame", params: { ...local, radius: 1.05, height: 1.46, sides: 8, tiers: 3, alternate: true },
  };
  return {
    classId: "swing", params: { ...local, seats: 1, width: 0.53, gap: 0.52, height: 2.19,
      spread: 0.84, back: 0.24, swing: 0, seatStock: maintained ? "pad" : "timber" },
  };
}

interface YardParts {
  readonly slots: Slot[];
  readonly replacedShade: string;
}

/**
 * @param lot - The EXISTING admitted residential parcel, never a second grid.
 * @param input - Authored land-use and protected-geometry queries.
 * @param surface - Actual bearing, including grade overrides and water.
 * @param slots - The complete inward housing programme before optional stock.
 * @param rise - Existing shared foot-course height.
 * @param permit - The calling district's compatible context, not a new street class.
 * @returns A two metre branch and one modest protected play recess, or no
 * change. The crossed rear footway is beyond the dead end of the vehicle
 * lane; its play pocket is deliberately NOT an access to a garage.
 */
export function innerYard(
  lot: Parcel, input: PageInput, surface: Surface, slots: readonly Slot[], rise: number,
  permit: (context: Context) => boolean,
): YardParts | undefined {
  if (lot.width < 37 || lot.depth < 30 || (lot.context.urbanDetail ?? 1) < 0.56 ||
      Math.abs(rise - 0.23) > 1e-6) return;
  const key = lot.id + ":inward-block:";
  const cross = slots.find(s => s.id === key + "cross");
  const rear = slots.find(s => s.id === key + "bar0");
  const lane = slots.find(s => s.id === key + "drive");
  if (!cross || !rear || !lane?.gate) return;

  const frame = (slot: Slot): Box => ({ ...relative(lot.at, lot.yaw, slot.at), width: slot.width, depth: slot.depth });
  const c = frame(cross), b = frame(rear), v = frame(lane);
  const page = owner(lot.at);
  const sameOwner = (p: XZ) => { const q = owner(p); return q.x === page.x && q.z === page.z; };
  if (!sameOwner(cross.at) || c.depth < 1.89 || v.z - v.depth / 2 < c.z + c.depth / 2 - 1e-5) return;
  const branchZ = c.z;
  const top = branchZ - passWidth / 2;
  const soil = surface.groundAt(cross.at);
  if (!Number.isFinite(soil)) return;

  // Sample the whole real compound in its lot frame, not an AABB or
  // only the paint beneath the centre. The branch and destination are
  // one admission: never orphan a stub or link onto a different grade.
  function check(box: Box, occupied: readonly Box[]) {
    if (box.width <= 0 || box.depth <= 0 || Math.abs(box.x) + box.width / 2 > lot.width / 2 - 0.22 ||
        Math.abs(box.z) + box.depth / 2 > lot.depth / 2 - 0.22 || occupied.some(p => overlap(p, box))) return false;
    const at = offset(lot.at, lot.yaw, box.x, box.z);
    const ring = corners(at, lot.yaw, box.width, box.depth);
    if (input.protectedLand?.(ring) || input.landUseOverlap?.(ring, excluded) ||
        ![at, ...ring].every(sameOwner)) return false;
    const nx = Math.ceil(box.width / 1.5), nz = Math.ceil(box.depth / 1.5);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const p = offset(at, lot.yaw, box.width * (i / nx - 0.5), box.depth * (j / nz - 0.5));
      if (!permit(input.contextAt(p)) || surface.waterAt(p) !== undefined || surface.wetDistance(p) < 2 ||
          Math.abs(surface.groundAt(p) - soil) > 1e-3 ||
          Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 1e-3 ||
          (surface.urbanReliefAt?.(p) ?? 0) > 1e-4) return false;
    }
    return true;
  }

  const pick = (tag: string) => dice(input.map.seed, lot.id + ":shared-play:" + tag);
  const hand = pick("bank") < 0.5 ? -1 : 1;
  for (const side of [hand, -hand]) {
    const shade = key + "shade" + String(side);
    const occupied = slots.filter(s => s.id !== shade).map(frame);
    const toCross = side * c.x + c.width / 2;
    // The play recess is beside the full rear building, not behind a
    // side stair, under its resident windows, or inside the reversing bay.
    const inside = Math.max(toCross + 0.85, side * b.x + b.width / 2 + 0.62);
    const width = Math.min(lot.width / 2 - 0.65 - inside, 5.5 + pick("width") * 1.1);
    const depth = 8.95 + pick("depth") * 0.65;
    if (width < 4.45 || top - depth < -lot.depth / 2 + 0.60) continue;
    const middle = side * (inside + width / 2);
    const branch: Box = { x: side * (toCross + inside + width) / 2, z: branchZ,
      width: inside + width - toCross, depth: passWidth };
    const play: Box = { x: middle, z: top - depth / 2, width, depth };
    if (!check(branch, occupied) || !check(play, occupied) || overlap(branch, play)) continue;

    const make = (id: string, box: Box, option: Kind, step?: number): Slot => ({
      id: lot.id + innerYardPocket + id,
      at: offset(lot.at, lot.yaw, box.x, box.z), width: box.width, depth: box.depth,
      options: [option], ...(step === undefined ? {} : { step }),
    });
    const paving = (box: Box): Kind => ({ classId: "public-paving",
      params: { width: box.width, depth: box.depth, rise, side: 1, skew: 0 } });
    const playAt = offset(lot.at, lot.yaw, middle, play.z);
    // 1.4 m free at the pedestrian entrance; 4.8 m includes the swing
    // travel. The bench sits further back, never in either reservation.
    const equipment: Box = { x: middle, z: top - 4.17, width: 2.92, depth: 4.8 };
    const seat: Box = { x: middle, z: top - depth + 0.83, width: 2.34, depth: 1.13 };
    if (overlap(seat, equipment)) continue;
    return { replacedShade: shade, slots: [
      make("walk", branch, paving(branch)),
      make("play-surface", play, paving(play)),
      make("play-equipment", equipment, innerPlayStock(input.contextAt(playAt), input.map.seed, lot.id, width, depth), rise),
      make("seat", seat, { classId: "bench", params: { shell: "wood", places: 3, armEnds: true, gap: 0 } }, rise),
    ] };
  }
  return undefined;
}

/** Complete compound admission checks the supplier's real anchored envelope
 * before we keep the new path or replace the old tree. */
export function innerYardStockFits(slot: Slot, asset: Asset) {
  const { min, max, frontYaw, anchor, meshes } = asset;
  if (!meshes.some(m => m.indices.length > 0)) return false;
  const turn = (slot.turn ?? 0) - (frontYaw ?? 0);
  const shift = offset({ x: 0, z: 0 }, turn, -(anchor?.x ?? 0), -(anchor?.z ?? 0));
  if ([min.x, max.x].some(x => [min.z, max.z].some(z => {
    const p = offset(shift, turn, x, z);
    return Math.abs(p.x) > slot.width / 2 + 1e-4 || Math.abs(p.z) > slot.depth / 2 + 1e-4;
  }))) return false;
  if (slot.options[0]?.classId === "public-paving") {
    // A stock or resolver override may succeed without supplying this
    // slab. Require the real bounding top at the shared foot-course rise.
    return asset.providerId === "base.public-paving" &&
      Math.abs(max.x - min.x - slot.width) < 0.013 && Math.abs(max.z - min.z - slot.depth) < 0.013 &&
      Math.abs(max.y - Number(slot.options[0].params?.rise)) < 0.013;
  }
  return true;
}
