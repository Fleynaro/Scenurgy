import type { PageInput } from "../contracts";
import { boundsOf, dice } from "../core/geometry";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { corners, offset } from "./metric";
import { restBay } from "./panel";
import type { Slot } from "./pockets";
import { level, type Bench } from "./terrace";

/** @param lot - Full, unclipped residential address on one bank.
 * @param input - World seed and exclusions of the whole drawing.
 * @param bench - Signed grade of the retaining course, not seat height.
 * @param axes - Absolute offset of the outer stair.
 * @param ends - Existing left and right limits at the actual kerb.
 * @param walk - Continuous, reserved width against the public sidewalk.
 * @returns At most one rest stop per side of a block. Choose the middle
 * address before clipping, not the first address seen by the camera.
 * A failed station stays vacant, including on the other side of a page. */
export function landingRest(lot: Parcel, input: PageInput, bench: Bench, axes: number,
  ends: { walkLeft: number; walkRight: number }, walk: number) {
  const { seed } = input.map;
  const row = lot.corridor + ":" + String(lot.block) + ":rest";
  const station = Math.floor((lot.count - 1) / 2) +
    Number(lot.count % 2 === 0 && dice(seed, row) < 0.5);
  const grade = Math.abs(bench.right - bench.left) / bench.width;
  if (station !== lot.station || bench.street - bench.edge - walk < restBay.release ||
      grade > 0.008 || (lot.context.urbanDetail ?? 1) < 0.65) return;

  // A short turn from the landing serves the seat. The entire view out to
  // the public walk must be available. The tree lease ends behind the bay.
  const inner = axes + restBay.half;
  const outer = (side: number) => side > 0 ? ends.walkRight : ends.walkLeft;
  const hand = dice(seed, lot.id + ":rest-flank") < 0.5 ? -1 : 1;
  const side: -1 | 1 = outer(hand) >= inner + restBay.wing ? hand : hand === 1 ? -1 : 1;
  if (outer(side) < inner + restBay.wing) return;
  const reach = bench.street - bench.edge;
  const center = offset(lot.at, lot.yaw, side * (inner + restBay.width / 2), bench.edge + reach / 2);
  const box = corners(center, lot.yaw, restBay.width, reach);
  const bounds = boundsOf(box);
  if (input.protectedLand?.(box) || input.reservations.some(r => touches(r.bounds, bounds))) return;
  for (const p of [center, ...box]) {
    const c = input.contextAt(p);
    if (c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
        (c.urbanDetail ?? 1) < 0.65 || c.plantCover === 0 || c.parkPaths !== undefined ||
        (c.density ?? lot.density) <= 0.53 || (c.industry ?? 0) >= 0.45) return;
  }
  // The public fixture's native +Z looks out over a clear verge, not into
  // a ground-floor window. Leave the inner stair, knee space and the
  // street unoccupied. No substitute blue concourse seating on failure.
  const slots: Slot[] = [];
  const place = (tag: string, x: number, width: number, depth: number, option: Slot["options"][number]) => {
    const u = side * (inner + x), v = bench.edge + 0.74;
    slots.push({ id: lot.id + ":verge-" + tag, at: offset(lot.at, lot.yaw, u, v),
      width, depth, y: level(bench, u, v), streetside: "square", options: [option] });
  };
  const bin = dice(seed, lot.id + ":rest-service") < 0.64;
  const wood = dice(seed, row + ":timber") < 0.52 ? 0x88512c : 0x46614b;
  place("seat", bin ? 1.4 : 1.73, 2.18, 1.09, { classId: "bench",
    params: { shell: "wood", places: 3, gap: 0, width: 0.54, wood, armEnds: !bin, armStep: 0 } });
  if (bin) place("bin", 3, 0.75, 0.78, { classId: "litter-bin" });
  return { side, slots };
}
