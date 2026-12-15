import type { Parcel } from "./frontage";
import { dice } from "../core";
import { offset } from "./metric";
import type { Slot } from "./pockets";

/** @param lot - Already cleared street, backs and both neighbours.
 * @param seed - World input, never the arriving page or camera.
 * @returns The deeds for one historic frontage, including its public approach.
 *
 * Opposite rows share a market block. A widened setback buys actual walking
 * space behind trading counters, not permission to place them in the lane.
 * The inn's side passage must remain open through to its yard. */
export function tradingRow(lot: Parcel, seed: number): Slot[] {
  const { id, at, yaw, width, depth, verge, centerScore, station, count } = lot;
  const roll = (key: string) => dice(seed, id + ":trade:" + key);
  const district = dice(seed, lot.corridor + ":fair:" + String(lot.block));
  const detail = lot.context.urbanDetail ?? 1;
  const end = station === 0 || station + 1 === count;
  // A booth needs the public standing strip too: the narrow lanes keep
  // their shop counters on the facade, never in the cart path.
  const fair =
    lot.roadWidth >= 6.4 &&
    centerScore > 0.33 &&
    depth >= 13 &&
    district < 0.15 + 0.72 * centerScore;
  const inn =
    end &&
    depth >= 13 &&
    width >= 10.4 &&
    roll("lodging") < (fair ? 0.13 : 0.06) + 0.04 * centerScore;
  const step = 0.12;
  const length = depth + verge;
  const slots: Slot[] = [
    {
      id: id + ":flags",
      at: offset(at, yaw, 0, verge * 0.5),
      width,
      depth: length,
      options: [{ classId: "public-paving", params: { width, depth: length, rise: step } }],
    },
  ];
  // Keep the front of each home on the same draft line. The house may be
  // shallower than the plot, but it must never migrate to its rear edge.
  const recess = inn ? 0 : fair ? 4.4 : 0;
  const front = depth * 0.5 - recess;
  const n = inn
    ? 1
    : Math.min(
        4,
        Math.floor(width / 6.9),
        Math.max(1, Math.round(width / (8.15 + 1.25 * roll("pitch")))),
      );
  const gap = 0.12;
  let left = -width / 2;
  for (let index = 0; index < n; index++) {
    const k = String(index);
    const remain = n - index;
    const spare = width / 2 - left - (remain - 1) * gap;
    const current =
      remain === 1
        ? spare
        : Math.max(
            6.62,
            Math.min(
              spare - (remain - 1) * 6.62,
              spare / remain + (roll("division:" + k) - 0.5) * 2.45,
            ),
          );
    const w = Math.min(current, inn ? 16.65 : 12.9);
    const span = Math.min(
      depth - recess,
      inn ? 16.75 + 3.6 * roll("court") : 10.1 + 5.2 * roll("back:" + k),
    );
    const x = left + current / 2;
    const use = inn ? "coaching-inn" : "merchant-house";
    const doorRight = roll("sill:" + k) < 0.5;
    slots.push({
      id: index === 0 ? id : id + ":lease:" + k,
      at: offset(at, yaw, x, front - span * 0.5),
      width: w,
      depth: span,
      step,
      options: [{ classId: use, params: { width: w, depth: span, doorRight } }],
    });
    left += current + gap;
    // The rear side of the booth leaves a transverse aisle of at least
    // 1.9 m before the house. Keeping it off the entry axis maintains a
    // direct route to the actual door, not the reservation centreline.
    if (!inn && fair && detail > 0 && roll("trade:" + k) < detail * 0.74) {
      const stallWidth = Math.min(w * 0.46, 2.8 + 1.3 * roll("cloth:" + k));
      const stallDepth = 2.25 + 0.33 * roll("shade:" + k);
      const pos = x + (doorRight ? -1 : 1) * (w * 0.5 - 0.28 - stallWidth * 0.5);
      slots.push({
        id: id + ":booth:" + k,
        at: offset(at, yaw, pos, front + 2.02 + stallDepth * 0.5),
        width: stallWidth,
        depth: stallDepth,
        step,
        options: [{ classId: "market-stall", params: { width: stallWidth, depth: stallDepth } }],
      });
    }
  }
  return slots;
}
