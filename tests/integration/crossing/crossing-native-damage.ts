import type { IndexedContact } from "../physics/native-contact-chamber";

/** A contact range narrows a surgical fault to one named solid; its label is NOT positive evidence
 * for native traversal. Only the negative mutation reads this array; the oracle casts on geometry. */
interface SolidPartition extends IndexedContact {
  readonly solids: readonly {
    readonly id: string;
    readonly firstIndex: number;
    readonly indexCount: number;
  }[];
}

/** @param contact - Original cold bridge, with real closed, independent solid partitions.
 * @returns Same abutments, rails and posts, but the one deck prism is replaced by two closed pieces
 * separated by a one-metre physical gap over the channel (X15.5..16.5). The production render
 * buffer, the planner's route and both banks remain untouched, so none can hide this defect. */
export function splitContactDeck(contact: SolidPartition): IndexedContact {
  const deck = contact.solids.find((p) => p.id === "deck");
  if (!deck) throw Error("Cannot inject deck break: missing original part");
  const end = deck.firstIndex + deck.indexCount;
  const part = contact.indices.slice(deck.firstIndex, end);
  const positions = Array.from(contact.positions);
  const indices = [...contact.indices.slice(0, deck.firstIndex), ...contact.indices.slice(end)];
  // Preserve every original face and its winding, including real caps. Unlike dropping two top
  // triangles this removes a local piece only and does not leave a phantom underside under it.
  for (const [west, east] of [
    [2, 15.5],
    [16.5, 30],
  ] as const) {
    const remap = new Map<number, number>();
    for (const index of part) {
      let next = remap.get(index);
      if (next === undefined) {
        const x = contact.positions[3 * index],
          y = contact.positions[3 * index + 1],
          z = contact.positions[3 * index + 2];
        if ((x !== 2 && x !== 30) || y === undefined || z === undefined)
          throw Error("Original contact is not the expected closed 28 m deck");
        next = positions.length / 3;
        remap.set(index, next);
        positions.push(x === 2 ? west : east, y, z);
      }
      indices.push(next);
    }
  }
  if (positions.length / 3 > 65536) throw Error("Damaged contact exceeds native test budget");
  return { positions: Float32Array.from(positions), indices: Uint16Array.from(indices) };
}

/** @param pavement - Unaltered west approach in physical site metres; this is a COPY for a fault.
 * @returns An independent wall blocking the east joint. Rotate its thin closed section by -90°
 * around Z: its 1.5 m road length now stands upright, its original width seals the lane, and its
 * original 125 mm thickness becomes wall depth. No production bodies are replaced or relabeled. */
export function capEastPortal(pavement: IndexedContact): IndexedContact {
  const positions = pavement.positions.slice();
  let floor = -Infinity;
  for (let i = 1; i < positions.length; i += 3) floor = Math.max(floor, positions[i] ?? -Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1];
    if (x === undefined || y === undefined || !Number.isFinite(floor))
      throw Error("Malformed contact paving");
    positions[i] = 30 + (y - floor);
    positions[i + 1] = floor + 0.1 + (2 - x);
  }
  return { positions, indices: pavement.indices };
}
