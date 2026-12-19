import { staffDoorX, type StaffEntry } from "@scenurgy/buildings-pack/industrial/parameters";
import type { Asset, XZ } from "../contracts";
import { relative } from "./metric";
import type { Slot } from "./pockets";

/** Half of a 1.72 m actual slab, slightly wider than the 1.6 m leaf. */
export const staffWalkHalf = 0.86;

/** @param stock - One native industrial front or raised walk.
 * @param part - Exact semantic suffix, or the part on a one-slot draw.
 * @returns Indexed geometry bounds, not the stock's requested dimensions. */
function limits(stock: Asset, part: string) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of stock.meshes) {
    const sections = mesh.surfaces?.length ? mesh.surfaces : [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ];
    for (const s of sections) {
      if (!s.part.endsWith(part)) continue;
      for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
        const i = 3 * Number(mesh.indices[j]);
        for (const axis of [0, 1, 2] as const) {
          const p = Number(mesh.positions[i + axis]);
          min[axis] = Math.min(min[axis] ?? Infinity, p);
          max[axis] = Math.max(max[axis] ?? -Infinity, p);
        }
      }
    }
  }
  return min.every(Number.isFinite) && max.every(Number.isFinite) ? { min, max } : undefined;
}

/** @param hall - Fitted ordinary workshop or road-fleet body; no tram stock.
 * @param pad - Existing owned apron, its grade and forecourt direction unchanged.
 * @param yaw - Shared street-facing parcel rotation, radians.
 * @param free - Certified that a small new shoulder crosses no protected or pinned land.
 * @param centred - Explicit side of a one-door, centred compact hall. Every
 * ordinary multi-bay call still uses its hall's separate outer flank.
 * @returns A staff door and complementary narrow strip as one optional pair.
 * Neither is a right to widen a loading apron or redesign a public street. */
export function staffApproach(
  hall: Slot, pad: Slot, yaw: number,
  free: (point: XZ, width: number, length: number) => boolean,
  centred?:StaffEntry,
): readonly [Slot, Slot] {
  const shell = hall.options[0], table = pad.options[0];
  const a = shell?.params, b = table?.params;
  const w = Number(a?.width), d = Number(a?.depth),
    skin = Number(a?.wallThickness), count = Number(a?.gates),
    gate = Number(a?.gateWidth), padWidth = Number(b?.padWidth),
    reach = Number(b?.apron), length = Number(b?.depth), head = Number(b?.bankFront) - reach / 2;
  const keep: readonly [Slot, Slot] = [hall, pad];
  if (!shell || !a || !table || !b ||
      !Number.isFinite(w + d + skin + count + gate + padWidth + length + reach + head) ||
      ![1, 2, 3].includes(count) || a.gateSystem === "folding" ||
      a.enclosure !== "closed" || a.profile !== "rect" || a.floors !== 1 || a.bodies !== 1)
    return keep;
  const local = relative(pad.at, yaw, hall.at);
  const side: StaffEntry|undefined = Math.abs(local.x)<.5 ? (count===1?centred:undefined)
    : local.x<0?"left":"right";
  if(!side)return keep;
  const wing = staffDoorX(w, side);
  const x = local.x + wing;
  // Up to three portals: the outermost secondary interval is approximately
  // gate + one post + the two 200 mm reveals from the main axis. 1.12 m
  // bounds that frame even at the broadest permitted builder post (0.66 m).
  // Keep another 0.65 m beyond the actual door mouth for the turn and guard.
  const freight = gate / 2 + (count > 1 ? gate + 1.12 : 0) + 0.65;
  const origin = local.z + d / 2 + skin - 0.015; // Meet the wall finish, not the outer jamb face.
  const join = length / 2 - reach;
  if (Math.abs(wing) - staffWalkHalf < freight ||
      Math.abs(x) + staffWalkHalf > padWidth / 2 - 0.22 ||
      Math.abs(x) - staffWalkHalf < 4.3 || // Stay 1.1 m outside the widest 6.4 m centre feed.
      head - origin < 2 || join - head < 1 || join - head > 7 ||
      !free({ x, z: (origin + length / 2) / 2 }, 2 * staffWalkHalf, length / 2 - origin))
    return keep;
  return [
    { ...hall, options: [{ ...shell, params: { ...a, staffEntry: side } }, ...hall.options.slice(1)] },
    { ...pad, options: [{ ...table, params: { ...b, staffX: x, staffStart: origin } }, ...pad.options.slice(1)] },
  ];
}

/** @param stock - Measured native projections for one apron and its hall.
 * @param hall - Site occurrence carrying the optional staff-side control.
 * @param apron - Site occurrence with the controlled adjacent walk.
 * @param yaw - Shared street-facing parcel frame, radians.
 * @returns Whether both finished, independently resolved pieces actually meet. */
export function occupiedStaffJoint(
  stock: ReadonlyMap<string, Asset>, hall: Slot, apron: Slot, yaw: number,
): boolean {
  const building = stock.get(hall.id), paving = stock.get(apron.id);
  if (!building || !paving ||
      [building, paving].some(a => Math.abs(a.frontYaw ?? 0) > 0.0001 ||
        Math.abs(a.anchor?.x ?? 0) > 0.0001 || Math.abs(a.anchor?.y ?? 0) > 0.0001 ||
        Math.abs(a.anchor?.z ?? 0) > 0.0001))
    return false;
  const l = limits(building, ".staff.entry.jambA"), r = limits(building, ".staff.entry.jambB");
  const walk = limits(paving, "staff-walk");
  if (!l || !r || !walk) return false;
  const local = relative(apron.at, yaw, hall.at);
  const x = local.x + ((l.max[0] ?? Infinity) + (r.min[0] ?? Infinity)) / 2;
  const horizontal = (r.min[0] ?? -Infinity) - (l.max[0] ?? Infinity);
  const p = apron.options[0]?.params;
  return horizontal > 1.5 && horizontal < 1.7 &&
    Math.abs(l.min[1] ?? Infinity) < .001 && Math.abs(r.min[1] ?? Infinity) < .001 &&
    (l.max[1] ?? 0) > 2.35 && (r.max[1] ?? 0) > 2.35 &&
    Math.abs(x - Number(p?.staffX)) < .001 &&
    Math.abs(Number(walk.min[2]) - Number(p?.staffStart)) < .001 &&
    Math.abs(Number(walk.max[2]) - Number(p?.depth) / 2) < .001 &&
    Math.abs(Number(walk.min[0]) - (x - staffWalkHalf)) < .001 &&
    Math.abs(Number(walk.max[0]) - (x + staffWalkHalf)) < .001 &&
    Math.abs(Number(walk.max[1]) - Number(p?.rise)) < .001 &&
    // The actual forward half of the threshold frame overlaps the first tile.
    Number(walk.min[2]) <= local.z + Number(l.min[2]) + .015;
}
