import type { Bus } from "../mesh";
import type { Deck } from "../layout";
import { cockpit } from "./driver";
import { slab, stairs, standing, wheelBox } from "./deck";
import { banks, driven, wall, free, apertures, obstructions, stairwell } from "./plan";
import type { Bank, Span } from "./plan";
import { lights, overhead } from "./equipment";
import { chair } from "./seats";
import { camp } from "./camper";

/** @param b - Current section.
 * @param id - Stable bank prefix.
 * @param deck - Storey containing the seats.
 * @param bank - Admitted transverse capacity.
 * @param spans - Disjoint usable intervals in order from nose to rear.
 * @returns Nothing. Pack only complete cells into each remaining interval.
 * Distribute unused length evenly at both ends to avoid a fractional row. */
function passengers(b: Bus, id: string, deck: Deck, bank: Bank, spans: readonly Span[]): void {
  const { p } = b,
    { side } = bank;
  if (p.seating === "standing") return;
  if (p.seating === "camper") {
    // Prefer an uninterrupted sleeping length, then a shorter galley.
    // Either module can be absent when the entrances consume its footprint.
    for (const bay of [...spans].sort((a, c) => c.hi - c.lo - (a.hi - a.lo)))
      if (camp(b, id + "camp", deck, bank, bay, side < 0)) return;
    return;
  }
  if (!bank.count) return;
  let row = 0;
  for (const [i, bay] of spans.entries()) {
    const sideways =
      p.seating === "inward" || (p.seating === "mixed" && bay.hi > (b.d.front + b.d.back) / 2);
    const length = bay.hi - bay.lo - 0.04;
    const columns = sideways ? 1 : bank.count;
    const cell = sideways
      ? p.seatWidth + 0.012
      : Math.min(p.seatWidth + 0.012, (bank.width - 0.052) / columns);
    const pitch = sideways ? cell : p.seatPitch;
    // The inward-facing chair is rotated through 90 degrees. Its depth
    // now consumes bank width, while its shoulders consume row pitch.
    const run = sideways ? Math.min(bank.width - 0.052, p.seatDepth + 0.21) : pitch - 0.04;
    if (run < 0.42) continue;
    const count = Math.floor(length / pitch);
    const start = bay.hi - (bay.hi - bay.lo - count * pitch) / 2;
    for (let j = 0; j < count; j++) {
      if (p.rowLimit && row >= p.rowLimit) return;
      const z = start - (j + 0.5) * pitch;
      const rear = p.seating === "rearward" || (p.seating === "facing" && j % 2 === 0);
      for (let column = 0; column < columns; column++) {
        const x = side * (wall(b) - (sideways ? run / 2 : (column + 0.5) * cell));
        chair(b, {
          id: id + "b" + String(i) + "r" + String(j) + "s" + String(column),
          at: [x, deck.floor, z],
          width: cell - (p.seatStyle === "bench" ? 0.002 : 0.012),
          run,
          row,
          facing: sideways ? [-side, 0] : [0, rear ? -1 : 1],
        });
      }
      row++;
    }
  }
}

/** @param b - Unscaled rigid section. The caller applies the same pose and
 * uniform scale to every drawn surface, box and connection point.
 * @returns Nothing. Populate the worker-local semantic inventory. All levels
 * derive from one set of cuts and station decisions, never a regenerated
 * layout after deleting seats or small fittings at a coarser level. */
export function interior(b: Bus): void {
  const { d, p } = b;
  const [lower, upper] = d.decks;
  if (!lower) throw Error("A passenger section needs a floor");
  const { wheels, doors } = apertures(b, lower);
  const opening = stairwell(b, lower, wheels);
  const layout = banks(b);
  for (const deck of d.decks) {
    const id = "saloon" + String(deck.index);
    b.add(id, "PassengerDeck", [0, deck.floor, d.front], [], () => {}, -1);
    slab(
      b,
      id,
      deck,
      deck.index ? (opening ? [opening] : []) : [...wheels, ...doors],
      layout,
      deck.index ? undefined : opening,
    );
    if (!deck.index) {
      if (driven(b)) cockpit(b, id + ".cab", deck);
      for (const [i, cut] of wheels.entries()) wheelBox(b, id + ".well" + String(i), deck, cut);
      if (opening && upper) stairs(b, id + ".stairs", opening, lower.floor, upper.floor);
    }
    for (const [i, bay] of free(d, !deck.index && opening ? [opening] : []).entries())
      lights(b, id + ".bay" + String(i), deck, bay);
    for (const bank of layout) {
      const key = id + (bank.side < 0 ? ".left" : ".right");
      const blocked = obstructions(b, bank.side, deck, wheels);
      if (opening && opening.side === bank.side)
        blocked.push({ lo: opening.lo - 0.06, hi: opening.hi + 0.06 });
      const spans = free(d, blocked);
      for (const [i, bay] of spans.entries()) overhead(b, key + String(i), deck, bank, bay);
      if (p.seating === "standing") {
        for (const [i, span] of spans.entries())
          standing(b, key + "stand" + String(i), deck, bank, span);
      } else if (p.accessibleBay !== "none" && !deck.index) {
        // Reserve 1.2 m adjacent to a free front or rear entrance on its
        // own bank. If both adjacent runs are short, leave both clear.
        const entries = d.doors.filter((door) => door.side === bank.side);
        const door = p.accessibleBay === "front" ? entries[0] : entries.at(-1);
        if (door) {
          const lo = door.z - door.width / 2,
            hi = door.z + door.width / 2;
          const behind = spans.some((item) => item.hi === lo && item.hi - item.lo >= 1.2);
          const bay = { lo: lo - 1.2, hi: behind ? hi : hi + 1.2 };
          blocked.push(bay);
          for (const [i, span] of spans.entries())
            standing(b, key + "stand" + String(i), deck, bank, {
              lo: Math.max(bay.lo, span.lo),
              hi: Math.min(bay.hi, span.hi),
            });
        }
      }
      passengers(b, key, deck, bank, free(d, blocked));
    }
  }
}
